// Join the stack (D-Payment) and Payment failed (D-PaymentFailed).
// No card details are ever typed into this app. Membership is an Apple in-app subscription run
// through RevenueCat (src/lib/purchases.ts), sold from our own screen with the App Store price.
// Until a build switches payments on, the screen says the coach adds members, and never mentions
// paying by card (Apple only allows its own payments for a digital membership).
import { useCallback, useEffect, useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Colors, Fonts, Type } from '@/constants/theme';
import { useAuth } from '@/lib/auth';
import type { LegalDoc } from '@/lib/legal-text';
import {
  buyMembership,
  loadMemberPackages,
  paymentsEnabled,
  periodWords,
  planName,
  purchaseFailure,
  restoreMembership,
  useMemberEntitlement,
  type PurchasesPackage,
} from '@/lib/purchases';
import { useStacks } from '@/lib/stack-data';

import { LegalDocument } from './legal-page';
import { StatusScreen } from './status-screen';
import { Button, Heading, Logo, Option, TopBar } from './ui';

export function JoinScreen({ onBack }: { onBack: () => void }) {
  const [failed, setFailed] = useState(false);
  // Fixed for the whole build, so the hooks below always run in the same order.
  if (paymentsEnabled) return <AppleJoinScreen onBack={onBack} />;
  if (failed) return <PaymentFailedScreen onTryAgain={() => setFailed(false)} onBack={onBack} />;
  return (
    <SafeAreaView style={styles.fill}>
      <View style={styles.page}>
        <TopBar onBack={onBack} right={<Logo />} />
        <View style={styles.title}>
          <Heading>Join HabitSetters.</Heading>
        </View>

        <View style={styles.note}>
          <Text style={Type.title}>Your coach adds new members</Text>
          <Text style={[Type.body, { marginTop: 4 }]}>Joining in the app isn’t available in this version.</Text>
        </View>

        <View style={styles.footer}>
          <Button label="Back" onPress={onBack} />
          {__DEV__ ? <Button label="Preview: payment failed" variant="text" onPress={() => setFailed(true)} /> : <View style={{ height: 44 }} />}
        </View>
      </View>
    </SafeAreaView>
  );
}

// Shown only when the App Store prices haven't loaded. The real prices are the App Store Connect
// subscription prices; keep these in step with them.
const FALLBACK_YEARLY = '$249';
const FALLBACK_MONTHLY = 'or $25 CAD per month';

function PlanCard({ price = FALLBACK_YEARLY, per = 'CAD per year', also }: { price?: string; per?: string; also?: string }) {
  return (
    <View accessible accessibilityLabel={`Founding member, November 2026 to December 2027, ${price} ${per}${also ? `, ${also}` : ''}`} style={styles.plan}>
      <View style={styles.flex}>
        <Text style={styles.tag}>Founding member</Text>
        <Text style={[Type.detail, { marginTop: 4 }]}>Nov 2026 to Dec 2027</Text>
      </View>
      <View style={styles.price}>
        <Text style={styles.amount}>{price}</Text>
        <Text style={Type.label}>{per}</Text>
        {also ? <Text style={Type.label}>{also}</Text> : null}
      </View>
    </View>
  );
}

/** Join with an Apple subscription bought through RevenueCat. Only used when payments are switched on. */
function AppleJoinScreen({ onBack }: { onBack: () => void }) {
  const { user } = useAuth();
  const { reload } = useStacks();
  const userId = user?.id ?? null;
  const { isMember, loading, refresh } = useMemberEntitlement(userId);
  const { packages, state: packageState, retry } = useMemberPackages(userId);
  const [chosenId, setChosenId] = useState<string | null>(null);
  // Yearly is first, so it is chosen until the member picks another plan.
  const pkg = packages.find((p) => p.identifier === chosenId) ?? packages[0] ?? null;
  const [busy, setBusy] = useState<'pay' | 'restore' | null>(null);
  const [reading, setReading] = useState<LegalDoc | null>(null);

  // The server adds the membership row once RevenueCat tells it about the purchase, so reload after.
  async function unlock() {
    await refresh();
    await reload();
  }

  async function pay() {
    if (!userId || !pkg) return;
    setBusy('pay');
    try {
      await buyMembership(userId, pkg);
      await unlock();
    } catch (error) {
      const failure = purchaseFailure(error);
      if (failure === 'pending') {
        Alert.alert('Waiting for approval', 'Apple is waiting for this purchase to be approved. Your membership starts once it is.');
      } else if (failure === 'failed') {
        console.warn('Purchase failed', error);
        Alert.alert('Payment didn’t finish', 'You haven’t been charged. Try again in a moment, or tap Restore purchases if you already paid.');
      }
    } finally {
      setBusy(null);
    }
  }

  async function restore() {
    if (!userId) return;
    setBusy('restore');
    try {
      const found = await restoreMembership(userId);
      if (found) await unlock();
      else Alert.alert('No membership found', 'This Apple account has no HabitSetters membership to restore.');
    } catch (error) {
      console.warn('Restore failed', error);
      Alert.alert('Couldn’t restore', 'Try again in a moment.');
    } finally {
      setBusy(null);
    }
  }

  if (reading) return <LegalDocument doc={reading} onBack={() => setReading(null)} />;

  const period = periodWords(pkg?.product.subscriptionPeriod) ?? 'year';
  const price = pkg?.product.priceString;

  return (
    <SafeAreaView style={styles.fill}>
      <View style={styles.page}>
        <TopBar onBack={onBack} right={<Logo />} />
        <View style={styles.title}>
          <Heading>{isMember ? 'You’re in.' : 'Join HabitSetters.'}</Heading>
        </View>

        {packages.length > 1 && !isMember ? (
          <View accessibilityRole="radiogroup" style={styles.plans}>
            {packages.map((p) => (
              <Option
                key={p.identifier}
                title={planName(p.product.subscriptionPeriod, p.product.title)}
                detail={`${p.product.priceString} per ${periodWords(p.product.subscriptionPeriod) ?? 'period'}`}
                selected={p.identifier === pkg?.identifier}
                onPress={() => setChosenId(p.identifier)}
              />
            ))}
          </View>
        ) : (
          <PlanCard
            price={price ?? (packageState === 'loading' ? '…' : FALLBACK_YEARLY)}
            per={price ? `per ${period}` : 'CAD per year'}
            also={price ? undefined : FALLBACK_MONTHLY}
          />
        )}

        <View style={styles.note}>
          {isMember ? (
            <>
              <Text style={Type.title}>Your membership is active</Text>
              <Text style={[Type.body, { marginTop: 4 }]}>It can take a minute for everything to unlock. You can manage or cancel it in your Apple account settings.</Text>
            </>
          ) : packageState === 'missing' || packageState === 'error' ? (
            <>
              <Text style={Type.title}>Membership isn’t available right now</Text>
              <Text style={[Type.body, { marginTop: 4 }]}>We couldn’t load the price from the App Store. Check your connection and try again.</Text>
            </>
          ) : (
            <>
              <Text style={Type.title}>You pay through Apple</Text>
              <Text style={[Type.body, { marginTop: 4 }]}>We never see your card.</Text>
            </>
          )}
        </View>

        <View style={styles.footer}>
          {!isMember && price ? (
            <Text style={[Type.detail, styles.terms]}>
              {price} per {period}. Your membership renews automatically each {period} until you cancel. Apple charges your account when you confirm. Cancel any time in your Apple account settings, at least 24 hours before it renews.
            </Text>
          ) : null}
          {isMember ? (
            <Button label="Done" onPress={() => void unlock().finally(onBack)} />
          ) : packageState === 'missing' || packageState === 'error' ? (
            <Button label="Try again" onPress={retry} />
          ) : (
            <Button
              label={price ? `Join for ${price}` : 'Join'}
              loading={busy === 'pay' || packageState === 'loading'}
              disabled={loading || busy !== null || !pkg}
              onPress={() => void pay()}
            />
          )}
          <Button label="Restore purchases" variant="text" loading={busy === 'restore'} disabled={busy !== null || !userId} onPress={() => void restore()} />
          <View style={styles.links}>
            <Text accessibilityRole="link" style={Type.small} onPress={() => setReading('terms')}>Terms</Text>
            <Text style={Type.detail}>·</Text>
            <Text accessibilityRole="link" style={Type.small} onPress={() => setReading('privacy')}>Privacy policy</Text>
          </View>
        </View>
      </View>
    </SafeAreaView>
  );
}

type PackageState = 'loading' | 'ready' | 'missing' | 'error';

/** Loads the membership plans and their App Store prices from RevenueCat's current offering. */
function useMemberPackages(userId: string | null) {
  const [packages, setPackages] = useState<PurchasesPackage[]>([]);
  const [state, setState] = useState<PackageState>('loading');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!userId) return;
    let active = true;
    loadMemberPackages(userId)
      .then((found) => {
        if (!active) return;
        setPackages(found);
        setState(found.length > 0 ? 'ready' : 'missing');
      })
      .catch((error: unknown) => {
        console.warn('Could not load the membership from RevenueCat', error);
        if (active) setState('error');
      });
    return () => {
      active = false;
    };
  }, [userId, attempt]);

  const retry = useCallback(() => {
    setState('loading');
    setAttempt((n) => n + 1);
  }, []);

  return { packages, state, retry };
}

export function PaymentFailedScreen({ onTryAgain, onBack, card, amount }: { onTryAgain: () => void; onBack: () => void; card?: string; amount?: string }) {
  return (
    <StatusScreen
      label="Payment"
      badge="alert"
      pills={[
        { width: 160, left: -14, color: Colors.gold, dashed: true },
        { width: 190, left: 12, color: Colors.white, dashed: true },
        { width: 220, left: 0, color: Colors.gold },
      ]}
      title="Payment didn’t go through."
      body="Your card was declined, so you haven’t been charged. Your details are saved, so you can try again or use another card."
      extra={
        card ? (
          <View style={styles.cardRow} accessible>
            <View style={styles.flex}>
              <Text style={Type.title}>{card}</Text>
              <Text style={Type.detail}>Declined by your bank</Text>
            </View>
            {amount ? <Text style={Type.title}>{amount}</Text> : null}
          </View>
        ) : null
      }
      primary={{ label: 'Try again', onPress: onTryAgain }}
      secondary={{ label: 'Use another card', onPress: onTryAgain }}
    />
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: Colors.white },
  flex: { flex: 1 },
  page: { flex: 1, paddingHorizontal: 20, paddingTop: 12, paddingBottom: 16 },
  title: { paddingTop: 20, paddingHorizontal: 8 },
  plan: { marginTop: 16, paddingVertical: 16, paddingHorizontal: 18, borderRadius: 22, backgroundColor: Colors.mist, flexDirection: 'row', alignItems: 'center', gap: 12 },
  tag: { alignSelf: 'flex-start', overflow: 'hidden', backgroundColor: Colors.gold, color: Colors.ink, fontFamily: Fonts.strong, fontSize: 12, letterSpacing: 0.7, textTransform: 'uppercase', paddingVertical: 4, paddingHorizontal: 10, borderRadius: 999 },
  price: { alignItems: 'flex-end' },
  amount: { ...Type.heading },
  note: { marginTop: 20, paddingHorizontal: 8 },
  footer: { marginTop: 'auto', gap: 4, paddingTop: 20 },
  terms: { paddingHorizontal: 8, marginBottom: 8 },
  plans: { marginTop: 16, gap: 10 },
  links: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8, paddingTop: 4 },
  cardRow: { marginTop: 24, paddingVertical: 14, paddingHorizontal: 18, borderRadius: 20, backgroundColor: Colors.mist, flexDirection: 'row', alignItems: 'center', gap: 12 },
});
