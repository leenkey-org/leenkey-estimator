import * as Linking from "expo-linking";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useCallback, useEffect, useRef, useState } from "react";
import { BackHandler, KeyboardAvoidingView, Platform, StyleSheet, View } from "react-native";
import { SafeAreaProvider, useSafeAreaInsets } from "react-native-safe-area-context";
import { WebView } from "react-native-webview";
import type {
  ShouldStartLoadRequest,
  WebViewMessageEvent,
  WebViewNavigation,
} from "react-native-webview/lib/WebViewTypes";
import {
  nativeInfoScript,
  parsePageMessage,
  shellMessageScript,
  type ShellMessage,
} from "./shared/bridge";
import { NATIVE_INFO, USER_AGENT_SUFFIX } from "./src/config";
import { downloadAndShare } from "./src/downloads";
import { layoutScript } from "./src/layout";
import { addressOf, pathOfLink, staysInWebView, targetOf } from "./src/navigation";
import { OfflineScreen } from "./src/OfflineScreen";
import {
  clearShownNotifications,
  expoPushToken,
  initialNotificationPath,
  onNotificationTapped,
} from "./src/push";

// The mobile application of Leenkey (APP-01, DECISIONS.md 2026-12-25): one
// screen, the site in a web view. The site is the only interface; this shell
// adds what a phone has (push notifications, the camera and the photos for
// the file inputs, the links of the emails) and keeps everything that is not
// a page of the site out (docs/APPLICATION-MOBILE.md).

// The launch screen stays until the first page is there (or cannot be).
void SplashScreen.preventAutoHideAsync().catch(() => {});

/** Longer than this, the launch screen goes whatever the page does. */
const SPLASH_TIMEOUT_MS = 8_000;

// The class is generic over extra props, « undefined » by default, which
// leaves no prop at all under TypeScript 6: named here without any.
const SiteWebView = WebView<object>;
type SiteWebView = WebView<object>;

const NATIVE_INFO_SCRIPT = nativeInfoScript(NATIVE_INFO);

function openOutside(url: string) {
  Linking.openURL(url).catch((error) => console.warn("[shell] not opened by the phone", error));
}

function Shell() {
  const insets = useSafeAreaInsets();
  const webView = useRef<SiteWebView>(null);
  // Where the web view starts: the page of the link or of the notification
  // that opened the application, the home page otherwise. Null until known.
  const [start, setStart] = useState<string | null>(null);
  // A new number mounts a new web view (« Réessayer », a web view the phone stopped).
  const [attempt, setAttempt] = useState(0);
  const [failed, setFailed] = useState(false);
  // The page of the site is there and listens (not while it loads, not after a failure).
  const loaded = useRef(false);
  const failedNow = useRef(false);
  const canGoBack = useRef(false);
  const lastAddress = useRef<string | null>(null);

  const hideSplash = useCallback(() => {
    void SplashScreen.hideAsync().catch(() => {});
  }, []);

  /** Gives a message of the contract to the page. */
  const tellPage = useCallback((message: ShellMessage) => {
    webView.current?.injectJavaScript(shellMessageScript(message));
  }, []);

  /** Shows a page of the site: by the page itself when it is there, by loading it otherwise. */
  const openPath = useCallback(
    (path: string) => {
      if (loaded.current && !failedNow.current && webView.current) {
        tellPage({ type: "open", path });
      } else {
        loaded.current = false;
        failedNow.current = false;
        lastAddress.current = null;
        setFailed(false);
        setStart(addressOf(path));
        setAttempt((value) => value + 1);
      }
    },
    [tellPage],
  );

  // The link or the notification that opened the application, then those
  // that come while it runs.
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const fromNotification = initialNotificationPath();
      const initialUrl = fromNotification ? null : await Linking.getInitialURL().catch(() => null);
      if (cancelled) return;
      setStart(
        (current) => current ?? addressOf(fromNotification ?? pathOfLink(initialUrl) ?? "/"),
      );
    })();
    const links = Linking.addEventListener("url", ({ url }) => {
      const path = pathOfLink(url);
      if (path) openPath(path);
    });
    const stopNotifications = onNotificationTapped(openPath);
    const splash = setTimeout(hideSplash, SPLASH_TIMEOUT_MS);
    return () => {
      cancelled = true;
      links.remove();
      stopNotifications();
      clearTimeout(splash);
    };
  }, [hideSplash, openPath]);

  // Android: the back button goes back in the pages of the site first.
  useEffect(() => {
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
      if (failed || !canGoBack.current || !webView.current) return false;
      webView.current.goBack();
      return true;
    });
    return () => subscription.remove();
  }, [failed]);

  const onNavigation = useCallback((state: WebViewNavigation) => {
    canGoBack.current = state.canGoBack;
    if (state.url && targetOf(state.url) === "inside") lastAddress.current = state.url;
  }, []);

  /** A navigation of the page: the site stays, everything else goes to the phone. */
  const onShouldStart = useCallback((request: ShouldStartLoadRequest) => {
    // What a frame of the page loads (a map, a video) is not a navigation of the page.
    if (request.isTopFrame === false) return true;
    if (staysInWebView(request.url)) return true;
    if (targetOf(request.url) === "outside") openOutside(request.url);
    return false;
  }, []);

  /** A link that asks for a new window (target="_blank"): same rule, in this web view. */
  const onOpenWindow = useCallback((targetUrl: string) => {
    const target = targetOf(targetUrl);
    if (target === "outside") {
      openOutside(targetUrl);
    } else if (target === "inside") {
      webView.current?.injectJavaScript(
        `window.location.assign(${JSON.stringify(targetUrl).replace(/</g, "\\u003c")});true;`,
      );
    }
  }, []);

  /** A message of the page (the contract of shared/bridge.ts), from a page of the site only. */
  const onMessage = useCallback(
    (event: WebViewMessageEvent) => {
      if (targetOf(event.nativeEvent.url) !== "inside") return;
      const message = parsePageMessage(event.nativeEvent.data);
      if (message?.type === "signed-in") {
        void expoPushToken().then((token) => {
          if (token) tellPage({ type: "push-token", token });
        });
      } else if (message?.type === "signed-out") {
        void clearShownNotifications();
      }
    },
    [tellPage],
  );

  const retry = useCallback(() => {
    loaded.current = false;
    failedNow.current = false;
    if (lastAddress.current) setStart(lastAddress.current);
    setFailed(false);
    setAttempt((value) => value + 1);
  }, []);

  /** The phone stopped the web view (memory): a new one, on the same page. */
  const restart = useCallback(() => {
    loaded.current = false;
    if (lastAddress.current) setStart(lastAddress.current);
    setAttempt((value) => value + 1);
  }, []);

  return (
    <View
      style={[
        styles.screen,
        {
          paddingTop: insets.top,
          // No padding at the bottom: the bars of the site reach the edge of
          // the screen and keep the space of the phone themselves (layoutScript).
          paddingLeft: insets.left,
          paddingRight: insets.right,
        },
      ]}
    >
      <StatusBar style="dark" />
      <KeyboardAvoidingView
        style={styles.fill}
        // iOS moves the page above the keyboard by itself.
        behavior={Platform.OS === "android" ? "padding" : undefined}
      >
        {start ? (
          <SiteWebView
            key={attempt}
            ref={webView}
            source={{ uri: start }}
            style={styles.fill}
            // « LeenkeyApp » (and « LeenkeyPush ») after the user agent of the phone.
            applicationNameForUserAgent={USER_AGENT_SUFFIX}
            // window.LeenkeyNative, before the scripts of the page; the same
            // object is also readable from the web view itself (Android).
            injectedJavaScriptBeforeContentLoaded={NATIVE_INFO_SCRIPT + layoutScript(insets.bottom)}
            // No rubber band (a page dragged past its edges), no side scroll.
            bounces={false}
            overScrollMode="never"
            directionalLockEnabled
            automaticallyAdjustContentInsets={false}
            contentInsetAdjustmentBehavior="never"
            injectedJavaScriptObject={NATIVE_INFO}
            onMessage={onMessage}
            onShouldStartLoadWithRequest={onShouldStart}
            onOpenWindow={(event) => onOpenWindow(event.nativeEvent.targetUrl)}
            onNavigationStateChange={onNavigation}
            onLoadEnd={() => {
              // Also called after a failure: the page is not there then.
              loaded.current = !failedNow.current;
              hideSplash();
            }}
            onError={() => {
              loaded.current = false;
              failedNow.current = true;
              setFailed(true);
              hideSplash();
            }}
            renderError={() => <View style={styles.fill} />}
            onContentProcessDidTerminate={restart}
            onRenderProcessGone={restart}
            // iOS: a file to download is fetched and handed to the phone.
            onFileDownload={(event) => void downloadAndShare(event.nativeEvent.downloadUrl)}
            // Android: the download manager of the phone, announced in French.
            downloadingMessage="Téléchargement en cours…"
            lackPermissionToDownloadMessage="Le téléchargement n'a pas pu démarrer : autorisez l'enregistrement de fichiers."
            // The session stays from one opening to the next.
            sharedCookiesEnabled
            domStorageEnabled
            allowsBackForwardNavigationGestures
            allowsInlineMediaPlayback
            pullToRefreshEnabled={false}
            setBuiltInZoomControls={false}
            decelerationRate="normal"
            webviewDebuggingEnabled={__DEV__}
          />
        ) : null}
      </KeyboardAvoidingView>
      {failed ? <OfflineScreen onRetry={retry} /> : null}
    </View>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <Shell />
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#FFFFFF" },
  fill: { flex: 1, backgroundColor: "#FFFFFF" },
});
