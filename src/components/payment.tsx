// Join HabitSetters (D-Payment).
// No card details are ever typed into this app. Membership is an Apple in-app subscription run
// through RevenueCat (src/lib/purchases.ts), sold from our own screen with the App Store price.
// A build without payments switched on (the TestFlight launch, where Coach Cher adds each member
// herself) says membership comes from Coach Cher, with no prices, links or purchase wording.
import { useCallback, useEffect, useRef, useState } from 'react';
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
import { Button, Heading, Logo, Option, TopBar } from './ui';

export function JoinScreen({ onBack }: { onBack: () => void }) {
  // Fixed for the whole build.
  if (paymentsEnabled) return <AppleJoinScreen onBack={onBack} />;
  return <CoachJoinScreen onBack={onBack} />;
}

/** Payments off: membership comes from Coach Cher, and opens here once she has added the member. */
function CoachJoinScreen({ onBack }: { onBack: () => void }) {
  const { reload, noMembership, membershipEnded, loading } = useStacks();
  const [checking, setChecking] = useState(false);
  const active = !loading && !noMembership && !membershipEnded;

  async function check() {
    setChecking(true);
    try {
      await reload();
    } finally {
      setChecking(false);
    }
  }

  return (
    <SafeAreaView style={styles.fill}>
      <View style={styles.page}>
        <TopBar onBack={onBack} right={<Logo />} />
        <View style={styles.title}>
          <Heading>{active ? 'Your membership.' : 'Join HabitSetters.'}</Heading>
        </View>

        <View style={styles.note}>
          {active ? (
            <>
              <Text style={Type.title}>Your membership is active</Text>
              <Text style={[Type.body, { marginTop: 4 }]}>Coach Cher manages your membership. For any questions about it, please reach out to her.</Text>
            </>
          ) : (
            <>
              <Text style={Type.title}>Membership is through Coach Cher</Text>
              <Text style={[Type.body, { marginTop: 4 }]}>Coach Cher adds each member herself. Once she has added you, everything opens here.</Text>
            </>
          )}
        </View>

        <View style={styles.footer}>
          {active ? null : <Button label="Check again" loading={checking} onPress={() => void check()} />}
          <Button label="Back" variant={active ? 'primary' : 'text'} onPress={onBack} />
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
    <View accessible accessibilityLabel={`Membership, ${price} ${per}${also ? `, ${also}` : ''}. Renews automatically. Cancel at any time.`} style={styles.plan}>
      <View style={styles.flex}>
        <Text style={styles.tag}>Membership</Text>
        <Text style={[Type.detail, { marginTop: 4 }]}>Renews automatically. Cancel at any time.</Text>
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
  const { reload, noMembership, membershipEnded, loading: stacksLoading } = useStacks();
  const userId = user?.id ?? null;
  const { isMember, loading, refresh } = useMemberEntitlement(userId);
  // Access that Coach Cher gave (paid on her website before Feb 1, 2027) counts too, so those
  // members are never asked to pay again in the app.
  const hasAccessHere = !stacksLoading && !noMembership && !membershipEnded;
  const { packages, state: packageState, retry } = useMemberPackages(userId);
  const [chosenId, setChosenId] = useState<string | null>(null);
  // Yearly is first, so it is chosen until the member picks another plan.
  const pkg = packages.find((p) => p.identifier === chosenId) ?? packages[0] ?? null;
  const [busy, setBusy] = useState<'pay' | 'restore' | null>(null);
  const paying = useRef(false);
  const [reading, setReading] = useState<LegalDoc | null>(null);

  // The server adds the membership row once RevenueCat tells it about the purchase, so reload after.
  async function unlock() {
    await refresh();
    await reload();
  }

  async function pay() {
    // A quick double tap can call this twice before the button turns grey, so a ref (which changes
    // at once, unlike state) makes sure only one purchase starts. Apple also refuses to sell an
    // active subscription twice, and the server saves one membership per person whatever it hears.
    if (!userId || !pkg || paying.current) return;
    paying.current = true;
    setBusy('pay');
    try {
      await buyMembership(userId, pkg);
      await unlock();
    } catch (error) {
      const failure = purchaseFailure(error);
      if (failure === 'pending') {
        // Apple holds some purchases until someone approves them, such as Ask to Buy in Family Sharing.
        Alert.alert(
          'Purchase pending approval',
          'This purchase needs to be approved before it can be completed, for example by a family organizer through Apple’s Ask to Buy. You have not been charged yet. Your membership will start automatically once the purchase is approved.',
        );
      } else if (failure === 'failed') {
        console.warn('Purchase failed', error);
        Alert.alert('Payment not completed', 'You have not been charged. Please try again, or tap Restore purchases if you have already paid.');
      }
    } finally {
      paying.current = false;
      setBusy(null);
    }
  }

  async function restore() {
    if (!userId) return;
    setBusy('restore');
    try {
      const found = await restoreMembership(userId);
      if (found) await unlock();
      else Alert.alert('No membership found', 'There is no HabitSetters membership linked to this Apple account.');
    } catch (error) {
      console.warn('Restore failed', error);
      Alert.alert('Unable to restore purchases', 'Please try again in a moment.');
    } finally {
      setBusy(null);
    }
  }

  if (reading) return <LegalDocument doc={reading} onBack={() => setReading(null)} />;
  if (hasAccessHere && !isMember) return <ActiveElsewhere onBack={onBack} />;

  const period = periodWords(pkg?.product.subscriptionPeriod) ?? 'year';
  const price = pkg?.product.priceString;

  return (
    <SafeAreaView style={styles.fill}>
      <View style={styles.page}>
        <TopBar onBack={onBack} right={<Logo />} />
        <View style={styles.title}>
          <Heading>{isMember ? 'Welcome to HabitSetters.' : 'Join HabitSetters.'}</Heading>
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
              <Text style={[Type.body, { marginTop: 4 }]}>It may take a moment for everything to unlock. You can manage or cancel your membership in your Apple account settings.</Text>
            </>
          ) : packageState === 'missing' || packageState === 'error' ? (
            <>
              <Text style={Type.title}>Membership is unavailable at the moment</Text>
              <Text style={[Type.body, { marginTop: 4 }]}>We could not load the price from the App Store. Please check your connection and try again.</Text>
            </>
          ) : (
            <>
              <Text style={Type.title}>Secure payment through Apple</Text>
              <Text style={[Type.body, { marginTop: 4 }]}>Your payment is processed by Apple. We never see your card details.</Text>
            </>
          )}
        </View>

        <View style={styles.footer}>
          {!isMember && price ? (
            <Text style={[Type.detail, styles.terms]}>
              {price} per {period}. Your membership renews automatically each {period} until you cancel. Payment is charged to your Apple account when you confirm. You can cancel at any time in your Apple account settings, at least 24 hours before the renewal date.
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

/** An active membership that wasn't bought with this Apple account (Coach Cher gave it). */
function ActiveElsewhere({ onBack }: { onBack: () => void }) {
  return (
    <SafeAreaView style={styles.fill}>
      <View style={styles.page}>
        <TopBar onBack={onBack} right={<Logo />} />
        <View style={styles.title}>
          <Heading>Your membership.</Heading>
        </View>
        <View style={styles.note}>
          <Text style={Type.title}>Your membership is active</Text>
          <Text style={[Type.body, { marginTop: 4 }]}>Coach Cher manages your membership, so there is nothing to do here. For any questions about it, please reach out to her.</Text>
        </View>
        <View style={styles.footer}>
          <Button label="Back" onPress={onBack} />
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
});
