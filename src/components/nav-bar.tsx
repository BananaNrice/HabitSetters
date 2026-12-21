// Floating bottom bar, with the motion taken from the Option D mockup:
// the black pill slides from the old tab to the new one (420 ms), every tab glides to its
// new place with it, and the new tab's white icon and name fade in 140 ms after the start.
import type { Tabs } from 'expo-router';
import { useEffect, useState, type ComponentProps } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withSequence, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Duration, Ease, popIn } from '@/constants/motion';
import { Colors, Fonts } from '@/constants/theme';
import { useUnreadChats } from '@/lib/use-unread-chats';
import { useUnreadPosts } from '@/lib/use-unread-posts';
import { useViewMode } from '@/lib/view-mode';

import { Icon, type IconName } from './icons';
import { PressableScale } from './pressable-scale';

type Props = Parameters<NonNullable<ComponentProps<typeof Tabs>['tabBar']>>[0];

const TABS: Record<string, { label: string; icon: IconName }> = {
  index: { label: 'Today', icon: 'today' },
  sets: { label: 'Sets', icon: 'stack' },
  community: { label: 'Community', icon: 'community' },
  'admin-today': { label: 'Today', icon: 'today' },
  'admin-build': { label: 'Build', icon: 'build' },
  'admin-content': { label: 'Content', icon: 'document' },
  'admin-messages': { label: 'Messages', icon: 'community' },
  me: { label: 'Me', icon: 'me' },
};

// The tabs that hold chats: they get a dot while a chat has an unread message.
const CHAT_TABS = ['community', 'admin-messages'];

// Which tabs each view shows. Admins switch back to the member view from the header link.
const MEMBER_TABS = ['index', 'sets', 'community', 'me'];
const ADMIN_TABS = ['admin-today', 'admin-build', 'admin-content', 'admin-messages'];

const INSET = 8;
const ICON = 22;
const SPACE = 8;
const PADDING = 18;

const slide = { duration: Duration.nav, easing: Ease.slide };

export function NavBar({ state, emitter, navigateToTab }: Props) {
  const insets = useSafeAreaInsets();
  const [barWidth, setBarWidth] = useState(0);
  const [labels, setLabels] = useState<Record<string, number>>({});

  const { adminView } = useViewMode();
  const unreadChats = useUnreadChats();
  const unreadPosts = useUnreadPosts();
  const shown = adminView ? ADMIN_TABS : MEMBER_TABS;
  const routes = state.routes.filter((route) => shown.includes(route.name));
  const open = state.routes[state.index];
  // A member's page sits under the admin Today tab, so that tab stays lit.
  const current = open.name === 'admin-member' ? (state.routes.find((r) => r.name === 'admin-today') ?? open) : open;
  const ready = barWidth > 0 && routes.every((route) => labels[route.name]);

  // Work out every tab's place up front so they can all move together.
  // Narrower phones get slightly tighter idle tabs so nothing collides.
  const idle = barWidth < 340 ? 52 : 56;
  const widths = routes.map((route) => (route.key === current.key ? PADDING * 2 + ICON + SPACE + (labels[route.name] ?? 0) : idle));
  const gap = (barWidth - INSET * 2 - widths.reduce((sum, w) => sum + w, 0)) / Math.max(routes.length - 1, 1);
  const lefts = widths.map((_, i) => INSET + widths.slice(0, i).reduce((sum, w) => sum + w + gap, 0));
  const active = Math.max(routes.findIndex((route) => route.key === current.key), 0);

  return (
    <View style={[styles.area, { paddingBottom: Math.max(insets.bottom, 16) }]}>
      <View style={styles.bar} accessibilityRole="tablist" onLayout={(e) => setBarWidth(e.nativeEvent.layout.width)}>
        {/* Invisible copies, only used to measure each label. */}
        <View style={styles.measure} pointerEvents="none" accessibilityElementsHidden>
          {routes.map((route) => (
            <Text
              key={route.key}
              maxFontSizeMultiplier={1.1}
              style={styles.label}
              onLayout={(e) => {
                // A little slack so rounding never cuts the last letter off.
                const width = Math.ceil(e.nativeEvent.layout.width) + 2;
                setLabels((all) => (all[route.name] === width ? all : { ...all, [route.name]: width }));
              }}>
              {TABS[route.name].label}
            </Text>
          ))}
        </View>
        {ready && <Pill left={lefts[active]} width={widths[active]} />}
        {ready &&
          routes.map((route, i) => (
            <Tab
              // By name, not route.key: the key can change on navigation, which would rebuild
              // the tab and make it jump into place instead of gliding.
              key={route.name}
              {...TABS[route.name]}
              left={lefts[i]}
              width={widths[i]}
              labelWidth={labels[route.name]}
              active={i === active}
              // No dot on the tab you are already on: the chat list shows which chats are unread.
              dot={i !== active && ((unreadChats && CHAT_TABS.includes(route.name)) || (unreadPosts && route.name === 'sets'))}
              dotLabel={route.name === 'sets' ? 'new resources' : 'new messages'}
              onPress={() => {
                const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
                if (i !== active && !event.defaultPrevented) navigateToTab(route.key);
              }}
            />
          ))}
      </View>
    </View>
  );
}

/** Position and width that glide to their new values whenever they change. */
function useGlide(left: number, width: number) {
  const x = useSharedValue(left);
  const w = useSharedValue(width);
  useEffect(() => {
    x.set(withTiming(left, slide));
    w.set(withTiming(width, slide));
  }, [left, width, x, w]);
  return useAnimatedStyle(() => ({ width: w.get(), transform: [{ translateX: x.get() }] }));
}

function Pill({ left, width }: { left: number; width: number }) {
  const move = useGlide(left, width);
  return <Animated.View style={[styles.pill, move]} />;
}

type TabProps = { label: string; icon: IconName; left: number; width: number; labelWidth: number; active: boolean; dot?: boolean; dotLabel: string; onPress: () => void };

function Tab({ label, icon, left, width, labelWidth, active, dot, dotLabel, onPress }: TabProps) {
  const place = useGlide(left, width);
  const lit = useSharedValue(active ? 1 : 0);
  useEffect(() => {
    lit.set(
      active
        ? withSequence(withTiming(0, { duration: 0 }), withDelay(140, withTiming(1, { duration: Duration.screen, easing: Easing.out(Easing.ease) })))
        : withTiming(0, { duration: 0 }),
    );
  }, [active, lit]);
  const chosen = useAnimatedStyle(() => ({ opacity: lit.get() }));

  return (
    <Animated.View style={[styles.slot, place]}>
      <PressableScale
        accessibilityRole="tab"
        accessibilityLabel={dot ? `${label}, ${dotLabel}` : label}
        accessibilityState={{ selected: active }}
        onPress={onPress}
        style={styles.item}>
        {active ? (
          <Animated.View style={[styles.content, chosen]}>
            <Icon name={icon} size={ICON} color={Colors.white} />
            <Text numberOfLines={1} maxFontSizeMultiplier={1.1} style={[styles.label, { width: labelWidth }]}>
              {label}
            </Text>
          </Animated.View>
        ) : (
          <View>
            <Icon name={icon} size={ICON} color={Colors.ink} />
            {dot ? <Animated.View entering={popIn()} style={styles.dot} /> : null}
          </View>
        )}
      </PressableScale>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  area: { backgroundColor: Colors.white, paddingHorizontal: 20, paddingTop: 8 },
  bar: { height: 64, borderRadius: 32, backgroundColor: Colors.pill },
  measure: { position: 'absolute', opacity: 0, alignItems: 'flex-start' },
  pill: { position: 'absolute', left: 0, top: 8, height: 48, borderRadius: 24, backgroundColor: Colors.ink },
  slot: { position: 'absolute', left: 0, top: 8, height: 48 },
  item: { flex: 1, alignItems: 'center', justifyContent: 'center', borderRadius: 24, overflow: 'hidden' },
  content: { flexDirection: 'row', alignItems: 'center', gap: SPACE },
  label: { fontFamily: Fonts.strong, fontSize: 14, color: Colors.white },
  // Sits on the icon's top right corner; gold with a black edge, like the unread dot in the chat list.
  dot: { position: 'absolute', top: -4, right: -5, width: 12, height: 12, borderRadius: 6, backgroundColor: Colors.gold, borderWidth: 1.5, borderColor: Colors.ink },
});
