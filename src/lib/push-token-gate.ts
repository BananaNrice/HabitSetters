// Keeps saving the push token from turning into a loop, without any Expo code so it can be tested.
//
// Asking Expo for the push token makes the phone announce its device token again, and that
// announcement is what the app listens to for a token that changed. Saving on every announcement
// therefore asks for the token again, which announces it again, and so on: hundreds of saves a
// second, which also held up every other request, such as opening a chat.
// So a save that is already running is shared, an announcement of the token we already have is
// ignored, and the server is only told again when the token changed or a while has passed.

/** Saving the same token again is skipped for this long, unless it is forced. */
export const RESAVE_AFTER_MS = 6 * 60 * 60 * 1000;

export class PushTokenGate {
  private running: Promise<void> | null = null;
  private deviceToken: string | null = null;
  private saved: { token: string; at: number } | null = null;

  /** Runs save once at a time: a call while one is running gets the running one. */
  run(save: () => Promise<void>): Promise<void> {
    if (this.running) return this.running;
    // Started on the next tick, so a call made while it starts already finds it running.
    this.running = Promise.resolve()
      .then(save)
      .finally(() => {
        this.running = null;
      });
    return this.running;
  }

  /** Remembers the device token the phone gave us. */
  rememberDevice(token: unknown) {
    this.deviceToken = JSON.stringify(token ?? null);
  }

  /** True when the phone announced a device token we don't already have, so it is worth saving. */
  isNewDevice(token: unknown): boolean {
    const key = JSON.stringify(token ?? null);
    if (key === this.deviceToken) return false;
    this.deviceToken = key;
    return true;
  }

  /** True when this push token should be sent to the server now. */
  needsSaving(token: string, now: number): boolean {
    return !this.saved || this.saved.token !== token || now - this.saved.at >= RESAVE_AFTER_MS;
  }

  markSaved(token: string, now: number) {
    this.saved = { token, at: now };
  }

  /** After logging out, the next person to sign in on this phone saves the token again. */
  forget() {
    this.saved = null;
  }
}
