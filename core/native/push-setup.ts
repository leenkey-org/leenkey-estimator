import { NATIVE_EVENT, parseShellMessage, type ShellMessage } from "./bridge";

// The push notifications of the mobile application (APP-01), without React,
// for PushRegistration. Generic: the window and what is done with a token are
// given. The shell asks the permission of the phone and gets the token
// (mobile-app/src/push.ts); the page only says when an account is signed in
// and keeps the token the shell answers with.

/**
 * Which account the token was last asked for, in this opening of the page.
 * Set when a registration starts, cleared when the signed-in layout goes
 * (sign-out: the redirect leaves it, the module stays) or when it fails: the
 * next account, or the same one signed in again, registers anew.
 */
export function createRegistrationGate() {
  let current: string | null = null;
  return {
    begin(profileId: string): boolean {
      if (current === profileId) return false;
      current = profileId;
      return true;
    },
    end(profileId: string) {
      if (current === profileId) current = null;
    },
  };
}

type EventTargetLike = {
  addEventListener: (type: string, listener: (event: Event) => void) => void;
  removeEventListener: (type: string, listener: (event: Event) => void) => void;
};

/**
 * Listens to the messages of the shell (the `leenkey:native` events of the
 * contract, checked): each one is given to `onMessage`, which returns true
 * when it handled it (the shell then does nothing more). Returns what stops
 * the listening.
 */
export function listenToShell(
  target: EventTargetLike,
  onMessage: (message: ShellMessage) => boolean,
): () => void {
  const listener = (event: Event) => {
    const message = parseShellMessage((event as { detail?: unknown }).detail);
    if (message && onMessage(message)) event.preventDefault();
  };
  target.addEventListener(NATIVE_EVENT, listener);
  return () => target.removeEventListener(NATIVE_EVENT, listener);
}

/**
 * Tells the shell an account is signed in (`announce`), and gives each push
 * token it answers with to `onToken` (the same token twice in a row is given
 * once). Returns what stops the listening.
 */
export function setUpPush(
  target: EventTargetLike,
  announce: () => boolean,
  onToken: (token: string) => void,
): (() => void) | null {
  let last: string | null = null;
  const stop = listenToShell(target, (message) => {
    if (message.type !== "push-token") return false;
    if (message.token !== last) {
      last = message.token;
      onToken(message.token);
    }
    return true;
  });
  if (announce()) return stop;
  stop();
  return null;
}
