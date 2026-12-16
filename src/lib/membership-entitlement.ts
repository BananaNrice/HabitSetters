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

type PackageLike = { identifier: string; packageType: string };

/** The plans to sell, in order: annual first, then monthly, then any other package in the offering. */
export function memberPackages<P extends PackageLike>(offering: { annual: P | null; monthly: P | null; availablePackages: P[] } | null | undefined): P[] {
  if (!offering) return [];
  const ordered = [offering.annual, offering.monthly, ...offering.availablePackages].filter((p): p is P => p != null);
  return ordered.filter((p, i) => ordered.findIndex((q) => q.identifier === p.identifier) === i);
}

/** The first plan to sell, or null when the offering has none. */
export function pickMemberPackage<P extends PackageLike>(offering: { annual: P | null; monthly: P | null; availablePackages: P[] } | null | undefined): P | null {
  return memberPackages(offering)[0] ?? null;
}

/** "Yearly" for P1Y, "Monthly" for P1M, and the store's own title for anything else. */
export function planName(iso: string | null | undefined, fallback: string): string {
  return { P1Y: 'Yearly', P1M: 'Monthly', P1W: 'Weekly' }[iso ?? ''] ?? fallback;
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
