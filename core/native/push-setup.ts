// The push notifications of the mobile application (APP-01), without React:
// the permission of the phone, then its token, for PushRegistration.
// Generic: the plugin and the callback that keeps the token are given.

type Listener = { remove: () => Promise<void> };
type Permission = { receive: string };

/** What PushRegistration uses of @capacitor/push-notifications. */
export type PushPlugin = {
  checkPermissions: () => Promise<Permission>;
  requestPermissions: () => Promise<Permission>;
  addListener(
    event: "registration",
    handler: (token: { value: string }) => void,
  ): Promise<Listener>;
  addListener(
    event: "registrationError",
    handler: (failure: { error: string }) => void,
  ): Promise<Listener>;
  register: () => Promise<void>;
};

/**
 * Which account the token was last given for, in this opening of the page.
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

/**
 * Asks the permission (the first time only: the phone remembers the answer),
 * listens to the token once per page, then asks for it: the plugin gives it
 * at each register(), to `onToken`.
 */
export async function setUpPush(
  plugin: PushPlugin,
  state: { listening: boolean },
  onToken: (token: string) => void,
  onError: (error: string) => void,
): Promise<boolean> {
  let permission = await plugin.checkPermissions();
  if (permission.receive === "prompt" || permission.receive === "prompt-with-rationale") {
    permission = await plugin.requestPermissions();
  }
  if (permission.receive !== "granted") return false;
  if (!state.listening) {
    state.listening = true;
    await plugin.addListener("registration", ({ value }) => onToken(value));
    await plugin.addListener("registrationError", ({ error }) => onError(error));
  }
  await plugin.register();
  return true;
}
