import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { PressableScale } from '@/components/pressable-scale';
import { Detail, Heading, Logo, Screen, TopBar } from '@/components/ui';
import { SkeletonGroup, SkeletonRow } from '@/components/skeleton';
import { Colors, Fonts, Type } from '@/constants/theme';
import { loadBlocked, unblockMember, type BlockedMember } from '@/lib/blocks';
import { supabase } from '@/lib/supabase';

export default function Blocked() {
  const [people, setPeople] = useState<BlockedMember[] | null>(null);
  const [error, setError] = useState('');

  const refresh = useCallback(async () => {
    if (!supabase) return;
    try {
      setPeople(await loadBlocked(supabase));
      setError('');
    } catch {
      setError('Could not load your blocked members. Check your connection.');
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      refresh();
    }, [refresh]),
  );

  async function unblock(person: BlockedMember) {
    if (!supabase) return;
    try {
      await unblockMember(supabase, person.id);
      setPeople((all) => (all ?? []).filter((p) => p.id !== person.id));
    } catch {
      setError('Could not unblock. Try again.');
    }
  }

  return (
    <Screen>
      <TopBar onBack={() => router.back()} right={<Logo size={40} />} />
      <View style={styles.title}>
        <Heading>Blocked members.</Heading>
        <Text style={[Type.body, { marginTop: 8 }]}>You will not see their posts, and neither of you can message the other. Members are not notified when you block them.</Text>
      </View>
      {!!error && <Detail style={styles.error}>{error}</Detail>}
      {people === null && !error ? (
        <SkeletonGroup label="Loading blocked members" style={styles.list}>
          {[0, 1].map((i) => <SkeletonRow key={i} circle={40} />)}
        </SkeletonGroup>
      ) : null}
      {people && people.length === 0 ? <Text style={[Type.body, styles.empty]}>You have not blocked anyone.</Text> : null}
      <View style={styles.list}>
        {(people ?? []).map((p) => (
          <View key={p.id} style={styles.row}>
            <Text numberOfLines={1} style={[Type.title, styles.flex]}>{p.name}</Text>
            <PressableScale accessibilityRole="button" accessibilityLabel={`Unblock ${p.name}`} onPress={() => unblock(p)} style={styles.button}>
              <Text style={styles.buttonText}>Unblock</Text>
            </PressableScale>
          </View>
        ))}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  title: { paddingTop: 18, paddingHorizontal: 8 },
  empty: { marginTop: 24, paddingHorizontal: 8, color: Colors.muted },
  list: { marginTop: 18, gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60, paddingHorizontal: 18, borderRadius: 20, backgroundColor: Colors.mist },
  button: { minHeight: 44, paddingHorizontal: 18, borderRadius: 22, backgroundColor: Colors.white, borderWidth: 1.5, borderColor: Colors.ink, alignItems: 'center', justifyContent: 'center' },
  buttonText: { fontFamily: Fonts.strong, fontSize: 14, color: Colors.ink },
  error: { marginTop: 12, color: Colors.error, textAlign: 'center' },
});
