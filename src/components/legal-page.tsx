import { router, useLocalSearchParams } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { Body, Detail, Heading, Screen, TopBar } from '@/components/ui';
import { Type } from '@/constants/theme';
import { LEGAL, TITLES, UPDATED, type LegalDoc } from '@/lib/legal-text';

// One page for both places it is opened from: the sign-up flow and Settings. Each has its own route file.
export function LegalPage() {
  const { doc } = useLocalSearchParams<{ doc?: string }>();
  const which: LegalDoc = doc === 'terms' || doc === 'guidelines' ? doc : 'privacy';
  return <LegalDocument doc={which} onBack={() => (router.canGoBack() ? router.back() : router.replace('/'))} />;
}

// Also opened straight from the Join screen, which can show before the app's navigator exists.
export function LegalDocument({ doc: which, onBack }: { doc: LegalDoc; onBack: () => void }) {
  return (
    <Screen>
      <TopBar onBack={onBack} />
      <Heading style={styles.title}>{TITLES[which]}</Heading>
      <Detail style={styles.updated}>Last updated {UPDATED}</Detail>
      {LEGAL[which].map((section) => (
        <View key={section.heading} style={styles.section}>
          <Text accessibilityRole="header" style={Type.title}>{section.heading}</Text>
          {section.paragraphs.map((p) => (
            <Body key={p} style={styles.paragraph}>{p}</Body>
          ))}
        </View>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: { marginTop: 18, marginHorizontal: 8 },
  updated: { marginHorizontal: 8, marginTop: 4 },
  section: { marginTop: 18, marginHorizontal: 8, gap: 6 },
  paragraph: { marginTop: 2 },
});
