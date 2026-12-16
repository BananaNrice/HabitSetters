// RevenueCat setup for Apple in-app subscriptions. Switched off unless
// EXPO_PUBLIC_PAYMENTS_ENABLED=1 and EXPO_PUBLIC_REVENUECAT_IOS_KEY are set (see .env.example),
// so nothing changes for v1. Needs a development build (`eas build --profile development`);
// Expo Go only runs RevenueCat in a preview mode with no real purchases.
//
// RevenueCat knows each member by their Supabase user id. The entitlement on the phone is for the
// screens only: access to members-only data still comes from public.memberships, which only the
// server writes after a verified purchase.
import { useCallback, useEffect, useState } from 'react';
import { Platform } from 'react-native';
import Purchases, { type CustomerInfo } from 'react-native-purchases';

import { hasMemberEntitlement, paymentsSwitchedOn } from './membership-entitlement';

export { MEMBER_ENTITLEMENT, hasMemberEntitlement } from './membership-entitlement';

// RevenueCat's public iOS SDK key (starts with appl_). Safe to ship in the app; never put the secret key here.
const iosKey = process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY;

export const paymentsEnabled = paymentsSwitchedOn({
  flag: process.env.EXPO_PUBLIC_PAYMENTS_ENABLED,
  iosKey,
  platform: Platform.OS,
});

let configuredFor: string | null = null;

/** Sets up RevenueCat for this member, or switches to them if someone else used the phone before. */
export async function ensurePurchases(userId: string): Promise<void> {
  if (!paymentsEnabled || !iosKey) throw new Error('Payments are switched off in this build.');
  if (configuredFor === userId) return;
  if (configuredFor === null) {
    if (__DEV__) await Purchases.setLogLevel(Purchases.LOG_LEVEL.DEBUG).catch(() => undefined);
    Purchases.configure({ apiKey: iosKey, appUserID: userId });
  } else {
    await Purchases.logIn(userId);
  }
  configuredFor = userId;
}

export async function restoreMembership(userId: string): Promise<boolean> {
  await ensurePurchases(userId);
  return hasMemberEntitlement(await Purchases.restorePurchases());
}

/**
 * Whether RevenueCat says this member has the member entitlement. Stays false, and never loads,
 * when payments are switched off or there is no signed-in member.
 */
export function useMemberEntitlement(userId: string | null) {
  const usable = paymentsEnabled && Boolean(userId) && userId !== 'demo';
  const [info, setInfo] = useState<CustomerInfo | null>(null);
  const [loading, setLoading] = useState(usable);

  const read = useCallback(async (id: string) => {
    await ensurePurchases(id);
    return Purchases.getCustomerInfo();
  }, []);

  const refresh = useCallback(async () => {
    if (!usable || !userId) return;
    try {
      setInfo(await read(userId));
    } catch (error) {
      console.warn('Could not read membership from RevenueCat', error);
    }
  }, [usable, userId, read]);

  useEffect(() => {
    if (!usable || !userId) return;
    let active = true;
    const listener = (next: CustomerInfo) => setInfo(next);
    read(userId)
      .then((first) => {
        if (!active) return;
        setInfo(first);
        Purchases.addCustomerInfoUpdateListener(listener);
      })
      .catch((error: unknown) => console.warn('Could not read membership from RevenueCat', error))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
      Purchases.removeCustomerInfoUpdateListener(listener);
    };
  }, [usable, userId, read]);

  return { isMember: hasMemberEntitlement(info), loading, refresh };
}
