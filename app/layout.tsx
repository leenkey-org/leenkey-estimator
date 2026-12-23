import type { Metadata, Viewport } from "next";
import { ConsentManager } from "@/components/analytics/consent-manager";
import { VercelAnalytics } from "@/components/analytics/vercel-analytics";
import { EnvBanner } from "@/components/shared/env-banner";
import { GradientDefs } from "@/components/shared/gradient-defs";
import { NativeLinks } from "@/core/native/native-links";
import { RouteHistory } from "@/leenkey/navigation/components/route-history";
import { SpaceProvider } from "@/leenkey/navigation/components/space-context";
import { consentHeadScript } from "@/lib/consent";
import { isProduction } from "@/lib/env";
import { sora } from "@/lib/fonts";
import { APP_LINK_HOSTS, APP_WEB_ONLY_PATHS } from "@/lib/native-app";
import "./globals.css";

const GA_ID = "G-27N3E3WP2D";

export const metadata: Metadata = {
  metadataBase: new URL("https://leenkey.fr"),
  title: "Leenkey — Vendez votre bien immobilier, accompagné à chaque étape",
  description:
    "La plateforme qui accompagne les propriétaires dans la vente de leur bien, sans agence\u00A0: analyse de valeur, dossier, annonce, négociation, jusqu'à la signature. Forfait fixe et transparent.",
  alternates: { canonical: "/" },
  icons: {
    icon: [
      { url: "/favicon.png", sizes: "96x96", type: "image/png" },
      { url: "/leenkey-logo.svg", type: "image/svg+xml" },
    ],
    apple: "/apple-touch-icon.png",
  },
  openGraph: {
    title: "Leenkey — Vendez votre bien immobilier, accompagné à chaque étape",
    description:
      "La plateforme qui accompagne les propriétaires dans la vente de leur bien, sans agence\u00A0: de l'analyse de valeur à la signature. Forfait fixe et transparent.",
    type: "website",
    url: "https://leenkey.fr/",
    siteName: "Leenkey",
  },
  twitter: { card: "summary" },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  // GA4 only counts real visitors (off on the preprod and in local),
  // and only after they accept audience measurement (L1-37).
  const analytics = isProduction();
  return (
    // Sora, self-hosted by next/font (no request to Google before consent,
    // L1-37), for every page and the portals outside <FacadeRoot>.
    // data-consent is set by the script of the <head>, before React (P-06).
    <html lang="fr" className={sora.variable} suppressHydrationWarning>
      <head>
        {/* Before the first paint: the banner of the page hidden for a visitor who already chose. */}
        <script dangerouslySetInnerHTML={{ __html: consentHeadScript() }} />
        {/* Without JavaScript no tracker loads, and the buttons of the banner would do nothing. */}
        <noscript>
          <style>{"[data-consent-banner]{display:none}"}</style>
        </noscript>
      </head>
      <body>
        {/* The gradient of the icons of the charte, once for every page (L1-58). */}
        <GradientDefs />
        <EnvBanner />
        {/* Space of the navigation, kept across client navigations (L1-10). */}
        <SpaceProvider>{children}</SpaceProvider>
        {/* The page before, for « Retour aux annonces » (DECISIONS 2026-10-26). */}
        <RouteHistory />
        <VercelAnalytics />
        <ConsentManager analyticsEnabled={analytics} gaId={GA_ID} />
        {/* The mobile application (APP-01): links of emails and push notifications tapped. */}
        <NativeLinks hosts={APP_LINK_HOSTS} webOnly={APP_WEB_ONLY_PATHS} />
      </body>
    </html>
  );
}
