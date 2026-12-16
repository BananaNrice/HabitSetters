// Join the stack (D-Payment) and Payment failed (D-PaymentFailed).
// No card details are ever typed into this app. Card payment will be handed to a payment provider
// (Stripe) once Cher has an account, so for now the Pay button says payments are coming soon.
import { useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Colors, Fonts, Type } from '@/constants/theme';

import { StatusScreen } from './status-screen';
import { Button, Heading, Logo, TopBar } from './ui';

export function JoinScreen({ onBack }: { onBack: () => void }) {
  const [failed, setFailed] = useState(false);
  if (failed) return <PaymentFailedScreen onTryAgain={() => setFailed(false)} onBack={onBack} />;
  return (
    <SafeAreaView style={styles.fill}>
      <View style={styles.page}>
        <TopBar onBack={onBack} right={<Logo />} />
        <View style={styles.title}>
          <Heading>Join HabitSetters.</Heading>
        </View>

        <View accessible accessibilityLabel="Founding member, November 2026 to December 2027, 120 dollars Canadian per year" style={styles.plan}>
          <View style={styles.flex}>
            <Text style={styles.tag}>Founding member</Text>
            <Text style={[Type.detail, { marginTop: 4 }]}>Nov 2026 to Dec 2027</Text>
          </View>
          <View style={styles.price}>
            <Text style={styles.amount}>$120</Text>
            <Text style={Type.label}>CAD per year</Text>
          </View>
        </View>

        <View style={styles.note}>
          <Text style={Type.title}>Card payment is coming soon</Text>
          <Text style={[Type.body, { marginTop: 4 }]}>Until it is ready, your coach adds new members by hand.</Text>
        </View>

        <View style={styles.footer}>
          <Button label="Pay $120 CAD" onPress={() => Alert.alert('Coming soon', 'Paying in the app will be added soon.')} />
          {__DEV__ ? <Button label="Preview: payment failed" variant="text" onPress={() => setFailed(true)} /> : <View style={{ height: 44 }} />}
        </View>
      </View>
    </SafeAreaView>
  );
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
  cardRow: { marginTop: 24, paddingVertical: 14, paddingHorizontal: 18, borderRadius: 20, backgroundColor: Colors.mist, flexDirection: 'row', alignItems: 'center', gap: 12 },
});
