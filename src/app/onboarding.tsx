import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown, LinearTransition } from 'react-native-reanimated';

import { Field } from '@/components/field';
import { Icon } from '@/components/icons';
import { ReminderList } from '@/components/reminder-list';
import { Rise } from '@/components/rise';
import { Body, Button, Chip, Detail, Footer, Heading, Label, Logo, Option, Screen, SwitchCard, Title, TopBar } from '@/components/ui';
import { Colors, Fonts, Type } from '@/constants/theme';
import { SUPPORT_STYLES, type SupportStyle } from '@/lib/member-data';
import { reminderTimes } from '@/lib/reminders';
import { useStacks } from '@/lib/stack-data';
import { useMemberData } from '@/lib/store';

const HOW = [
  { title: 'one habit a month.', line: 'Each month we focus on one simple habit. Practise it for 25 days, then take 5 days to reflect, celebrate and reset.' },
  { title: 'the inner stack.', line: 'The habit you practise for yourself. It helps you care for and strengthen your mind, body or spirit.', words: ['mind', 'body', 'spirit'], color: Colors.ink, text: Colors.white },
  { title: 'the outer stack.', line: 'How you bring what you’re learning into the world. Each day, one intentional action that supports, encourages or connects with someone else.', words: ['support', 'encourage', 'connect'], color: Colors.gold, text: Colors.ink },
];

const IDEAS = ['To be more present with my family', 'To feel calmer every day', 'To be kinder to myself and others'];

export default function Onboarding() {
  const { data, update } = useMemberData();
  const { current: stack } = useStacks();
  // Someone editing earlier answers starts at their why.
  const [step, setStep] = useState(data.supportStyle ? 2 : 0);
  const [slide, setSlide] = useState(0);
  const [why, setWhy] = useState(data.why);
  const [style, setStyle] = useState<SupportStyle | null>(data.supportStyle);
  const [times, setTimes] = useState(() => reminderTimes(data.reminders));

  const next = () => setStep(step + 1);
  const back = () => setStep(step - 1);
  const finish = (reminders: Record<string, string>) =>
    update((d) => ({ ...d, onboarded: true, why: why.trim(), supportStyle: style, reminders }));

  if (step === 0) {
    const how = HOW[slide];
    return (
      <Screen key="how">
        <View style={styles.row}>
          <View style={styles.brand}>
            <Logo size={36} />
            <Text style={styles.brandText}>How it works</Text>
          </View>
          <Button label="Skip" variant="text" onPress={next} style={{ paddingHorizontal: 4 }} />
        </View>
        <Animated.View key={slide} entering={FadeInDown.duration(350)} style={styles.grow}>
          <View style={styles.how}>
            <Heading>{how.title}</Heading>
            <Body style={{ marginTop: 14 }}>{how.line}</Body>
          </View>
          <View style={styles.art}>
            {how.words ? (
              how.words.map((word, i) => (
                <Rise index={i + 1} key={word} style={[styles.word, { backgroundColor: how.color, alignSelf: (['flex-start', 'center', 'flex-end'] as const)[i] }]}>
                  <Text style={[Type.section, { color: how.text }]}>{word}</Text>
                </Rise>
              ))
            ) : (
              <>
                <View style={styles.month} accessibilityLabel="25 practice days followed by 5 reflect days">
                  {[0, 1, 2].map((row) => (
                    <View key={row} style={styles.monthRow}>
                      {Array.from({ length: 10 }, (_, i) => (
                        <View key={i} style={[styles.block, { backgroundColor: row * 10 + i < 25 ? Colors.ink : Colors.butter }]} />
                      ))}
                    </View>
                  ))}
                </View>
                <Text style={Type.small}>■ 25 days practise    <Text style={{ color: Colors.honey }}>■</Text> 5 days reflect</Text>
              </>
            )}
          </View>
        </Animated.View>
        <View style={[styles.row, { marginTop: 28 }]}>
          <View style={styles.dots} accessibilityLabel={`Page ${slide + 1} of 3`}>
            {HOW.map((_, i) => (
              <Animated.View key={i} layout={LinearTransition.duration(240)} style={[styles.dot, i === slide && styles.dotOn]} />
            ))}
          </View>
          <Button label={slide < 2 ? 'Next' : 'See my first stack'} onPress={() => (slide < 2 ? setSlide(slide + 1) : next())} />
        </View>
      </Screen>
    );
  }

  if (step === 1) {
    return (
      <Screen key="first">
        <TopBar onBack={back} />
        <Title over="Your first stack" title={stack?.topic ? `${stack.topic.toLowerCase()}.` : 'your stack.'} />
        {stack && stack.tasks.length > 0 ? (
          <>
            <Rise index={1} style={[styles.side, { marginTop: 18 }]}>
              <SideHead name="inner stack" theme={stack.innerHeading} />
              {stack.tasks.filter((t) => t.side === 'inner').map((t) => (
                <Step key={t.id} tag={t.when} text={t.detail} />
              ))}
            </Rise>
            <Rise index={2} style={[styles.side, { marginTop: 10, backgroundColor: Colors.gold }]}>
              <SideHead name="outer stack" theme={stack.outerHeading} />
              {stack.tasks.filter((t) => t.side === 'outer').map((t) => (
                <Step key={t.id} tag={t.when} text={t.detail} />
              ))}
            </Rise>
          </>
        ) : (
          <Body style={{ marginTop: 18 }}>This month’s stack isn’t ready yet. It will show on your Today screen as soon as it is.</Body>
        )}
        <Body style={styles.quote}>
          “Show up in a way that works for you. You don’t have to be perfect; the goal is to keep practising.” <Text style={Type.title}>Coach Cher</Text>
        </Body>
        <Footer>
          <Button label="Continue" onPress={next} />
        </Footer>
      </Screen>
    );
  }

  const count = <Label>Step {step - 1} of 3</Label>;

  if (step === 2) {
    return (
      <Screen key="why">
        <TopBar onBack={back} right={count} />
        <Title title="what’s your why?">In one sentence, why did you join? On days when it’s hard to show up, we’ll remind you.</Title>
        <View style={styles.block8}>
          <Field label="My why" value={why} onChangeText={setWhy} maxLength={200} multiline placeholder="I want to…" />
          <Label style={{ marginTop: 6 }}>Or start from one of these</Label>
          <View style={styles.chips}>
            {IDEAS.map((idea) => (
              <Chip key={idea} label={idea} selected={why === idea} onPress={() => setWhy(idea)} />
            ))}
          </View>
          <View style={styles.note}>
            <Icon name="lock" size={18} color={Colors.muted} />
            <Detail style={styles.flex}>Only you and Coach Cher can see this. You can change it any time on your profile.</Detail>
          </View>
        </View>
        <Footer>
          <Button label="Continue" onPress={next} disabled={!why.trim()} />
          <Button label="Skip for now" variant="text" onPress={next} />
        </Footer>
      </Screen>
    );
  }

  if (step === 3) {
    return (
      <Screen key="support">
        <TopBar onBack={back} right={count} />
        <Title title="how should we support you?">Pick what helps you most. It sets the tone of your reminders and check-ins.</Title>
        <View style={styles.list}>
          {SUPPORT_STYLES.map((s, i) => (
            <Rise index={i} key={s.id}>
              <Option title={s.title} detail={s.detail} selected={style === s.id} onPress={() => setStyle(s.id)} />
            </Rise>
          ))}
        </View>
        <View style={{ marginTop: 16 }}>
          <SwitchCard
            title="Let Coach Cher read my private reflections"
            detail="She reads it only to support you personally. It’s off unless you turn it on, and you can change it any time."
            value={data.coachCanReadJournal}
            onChange={(v) => update((d) => ({ ...d, coachCanReadJournal: v }))}
          />
        </View>
        <Footer>
          <Button label="Continue" onPress={next} disabled={!style} />
        </Footer>
      </Screen>
    );
  }

  return (
    <Screen key="reminders">
      <TopBar onBack={back} right={count} />
      <Title title="when should we remind you?">Pick times that fit your day. Tap a time to change it.</Title>
      <ReminderList times={times} onChange={setTimes} />
      <Detail style={styles.quote}>Your times are saved, but reminders aren’t being sent yet. When they are, we’ll skip a reminder once that part of your stack is done, and never send more than 3 a day.</Detail>
      <Footer>
        <Button label="Save my times" onPress={() => finish(times)} />
        <Button label="Maybe later" variant="text" onPress={() => finish({})} />
      </Footer>
    </Screen>
  );
}

function SideHead({ name, theme }: { name: string; theme: string }) {
  return (
    <View style={styles.row}>
      <Text style={Type.section}>{name}</Text>
      <Text style={Type.small}>{theme}</Text>
    </View>
  );
}

function Step({ tag, text }: { tag: string; text: string }) {
  return (
    <View style={styles.stepRow}>
      <Text style={styles.tag}>{tag}</Text>
      <Text style={[Type.body, styles.flex, { color: Colors.ink }]}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  grow: { flexGrow: 1 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  brandText: { fontFamily: Fonts.medium, fontSize: 16, color: Colors.ink },
  how: { paddingTop: 40, paddingHorizontal: 8 },
  art: { marginTop: 'auto', paddingTop: 24, paddingHorizontal: 8, gap: 10 },
  word: { paddingVertical: 14, paddingHorizontal: 22, borderRadius: 22 },
  month: { gap: 8 },
  monthRow: { flexDirection: 'row', gap: 8 },
  block: { flex: 1, height: 30, borderRadius: 10 },
  dots: { flexDirection: 'row', gap: 8, paddingLeft: 8 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: Colors.empty },
  dotOn: { width: 28, backgroundColor: Colors.ink },
  side: { backgroundColor: Colors.mist, borderRadius: 26, paddingVertical: 16, paddingHorizontal: 18, gap: 10 },
  stepRow: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  tag: { ...Type.label, color: Colors.white, backgroundColor: Colors.ink, paddingVertical: 4, paddingHorizontal: 10, borderRadius: 12, overflow: 'hidden', minWidth: 90, textAlign: 'center' },
  quote: { marginTop: 18, marginHorizontal: 8 },
  block8: { marginTop: 20, marginHorizontal: 8, gap: 10 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  note: { flexDirection: 'row', gap: 8, marginTop: 6 },
  list: { marginTop: 18, gap: 8 },
});
