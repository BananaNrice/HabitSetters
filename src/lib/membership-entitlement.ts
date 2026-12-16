// Plain rules for the RevenueCat membership, kept apart from the SDK so tests can run in Node.

/** The one entitlement in RevenueCat that a paid membership unlocks. */
export const MEMBER_ENTITLEMENT = 'member';

/** Payments stay off unless the build sets the flag and a key. v1 ships with them off. */
export function paymentsSwitchedOn(env: { flag?: string; iosKey?: string; platform: string }): boolean {
  return env.flag === '1' && env.platform === 'ios' && Boolean(env.iosKey?.trim());
}

/** True when RevenueCat says the member entitlement is active right now. */
export function hasMemberEntitlement(info: { entitlements: { active: Record<string, unknown> } } | null | undefined): boolean {
  return Boolean(info?.entitlements.active[MEMBER_ENTITLEMENT]);
}
