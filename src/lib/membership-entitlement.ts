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

type PackageLike = { packageType: string };

/** The package to sell: the offering's annual one, or its first package if no annual one is set up. */
export function pickMemberPackage<P extends PackageLike>(offering: { annual: P | null; availablePackages: P[] } | null | undefined): P | null {
  if (!offering) return null;
  return offering.annual ?? offering.availablePackages[0] ?? null;
}

/** "year" for P1Y, "3 months" for P3M, and so on. Null when the store gives no period. */
export function periodWords(iso: string | null | undefined): string | null {
  const match = /^P(\d+)([DWMY])$/.exec(iso ?? '');
  if (!match) return null;
  const count = Number(match[1]);
  const unit = { D: 'day', W: 'week', M: 'month', Y: 'year' }[match[2] as 'D' | 'W' | 'M' | 'Y'];
  return count === 1 ? unit : `${count} ${unit}s`;
}

/** Sorts a failed purchase. RevenueCat error codes: 1 is cancelled by the member, 20 is waiting on approval. */
export function purchaseFailure(error: unknown): 'cancelled' | 'pending' | 'failed' {
  const code = typeof error === 'object' && error !== null ? (error as { code?: unknown }).code : undefined;
  const cancelled = typeof error === 'object' && error !== null && (error as { userCancelled?: unknown }).userCancelled === true;
  if (code === '1' || cancelled) return 'cancelled';
  if (code === '20') return 'pending';
  return 'failed';
}
