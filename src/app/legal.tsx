import { router, useLocalSearchParams } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { Body, Detail, Heading, Screen, TopBar } from '@/components/ui';
import { Type } from '@/constants/theme';
import { LEGAL, TITLES, UPDATED, type LegalDoc } from '@/lib/legal-text';

// Reachable before and after sign-in, so the sign-up screen can link to it.
export default function Legal() {
  const { doc } = useLocalSearchParams<{ doc?: string }>();
  const which: LegalDoc = doc === 'terms' || doc === 'guidelines' ? doc : 'privacy';
  return (
    <Screen>
      <TopBar onBack={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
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
