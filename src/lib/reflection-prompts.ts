// The five reflection days at the end of every month. Coach Cher writes the prompts once
// (the template) and can reword any day for one month. The month's details are filled in.
import { REFLECT_DAYS, type MonthStack, type Side } from './stack';

export type ReflectionPrompt = {
  /** For example "Day 1 of Reflection". */
  title: string;
  /** The message that opens the day. */
  intro: string;
  /** The journal question. Day 5 has none: it is a celebration only. */
  prompt: string;
  /** Words after the question. */
  outro: string;
};

export const REFLECTION_DAY_NUMBERS = [1, 2, 3, 4, 5] as const;
export type ReflectionDayNumber = (typeof REFLECTION_DAY_NUMBERS)[number];

/** Day 5 is the celebration: a message only, no journal box. */
export const CELEBRATION_DAY = 5;
export const hasJournal = (day: number) => day >= 1 && day < CELEBRATION_DAY;

export const LIMITS = { title: 80, intro: 2000, prompt: 1000, outro: 2000 } as const;

/** Words Cher can put in a prompt. The app fills them in for each month. */
export const PLACEHOLDERS: { key: string; meaning: string }[] = [
  { key: '{topic}', meaning: 'The month’s habit, for example Gratitude' },
  { key: '{inner_set}', meaning: 'The Inner Set’s name' },
  { key: '{outer_set}', meaning: 'The Outer Set’s name' },
  { key: '{days}', meaning: 'How many practice days the month had' },
];

/** Starting wording, based on Coach Cher's November reflections. She can change all of it. */
export const DEFAULT_PROMPTS: Record<ReflectionDayNumber, ReflectionPrompt> = {
  1: {
    title: 'Day 1 of Reflection',
    intro: 'Good morning, team! Today, let’s pause and think back to who we were when we began this month’s {topic} sets.',
    prompt: 'How was I feeling back then about this practice? Has it changed? Has my perception changed? Have I? How and why?',
    outro: 'Take a few quiet minutes to think about it, or go deeper in your journal. However this month played out for you, give yourself the grace to be honest about what you notice.',
  },
  2: {
    title: 'Day 2 of Reflection',
    intro: 'Good morning, team! Today, take a moment to reflect and finish this sentence.',
    prompt: 'This month, I’m proud of me for…',
    outro: 'Maybe you kept a promise to yourself, showed up for someone, or began again after missing a few days. Give yourself a moment to notice what you did and why it mattered to you. Write it in your journal, or share it with the group. We’d love to celebrate with you!',
  },
  3: {
    title: 'Day 3 of Reflection',
    intro: 'Happy new day, team! Today, let’s look back on our Outer Set: {outer_set}. For {days} days, we had the chance to take this practice out into the world and share it with the people around us.',
    prompt: 'How did it feel to do this for someone else? Was I nervous at first? How did I feel afterwards? How did they respond?',
    outro: 'If you put it off or skipped it, give yourself a little time to go deeper. What was really behind my choice to hold back? What did I make time for instead? There’s no judgment here. We’re simply noticing. When we notice, we become more aware of our patterns, and when we’re aware, we have the chance to do things differently… if we want to.',
  },
  4: {
    title: 'Day 4 of Reflection',
    intro: 'Good morning, team! As we close our {topic} sets, let’s look at our Inner Set: {inner_set}. A month of small daily steps is something we can carry with us long after the month ends.',
    prompt: 'Will I keep this practice going? When life gets busy or stressful, what will help me come back to it?',
    outro: 'I’d love to hear how you’ll keep this practice going. Tomorrow I get to share what we’re setting next!',
  },
  5: {
    title: 'Day 5 of Reflection and Celebration!',
    intro: 'Good morning, team! We did it! For {days} days, we showed up for our {topic} sets, and I hope the reflection gave more meaning and purpose to your efforts. I’m so proud of you for showing up, for being honest with yourselves and for beginning again on the days you needed to.',
    prompt: '',
    outro: 'Today, I want you to do one thing just for you, to celebrate who you are and honour what it took for you to be here today. Take a refreshing walk, put on a song that makes you happy, or sit with your coffee a little longer. Whatever you choose, give yourself permission to really enjoy it.',
  },
};

export type PromptSource = 'default' | 'template' | 'month';

export type PromptRow = ReflectionPrompt & { day: number };

/** The prompt members see: this month's wording if Cher wrote one, else her template, else the default. */
export function resolvePrompt(day: number, templates: PromptRow[], overrides: PromptRow[]): { prompt: ReflectionPrompt; source: PromptSource } {
  const month = overrides.find((r) => r.day === day);
  if (month) return { prompt: pick(month, day), source: 'month' };
  const template = templates.find((r) => r.day === day);
  if (template) return { prompt: pick(template, day), source: 'template' };
  return { prompt: DEFAULT_PROMPTS[day as ReflectionDayNumber] ?? DEFAULT_PROMPTS[1], source: 'default' };
}

const pick = (r: ReflectionPrompt, day: number): ReflectionPrompt => ({
  title: r.title,
  intro: r.intro,
  prompt: hasJournal(day) ? r.prompt : '',
  outro: r.outro,
});

/** A set's name, or its task titles when Cher left the name blank. */
export function setName(stack: MonthStack | null, side: Side): string {
  if (!stack) return side === 'inner' ? 'our Inner Set' : 'our Outer Set';
  const heading = (side === 'inner' ? stack.innerHeading : stack.outerHeading).trim();
  if (heading) return heading;
  const titles = stack.tasks.filter((t) => t.side === side).map((t) => t.title.trim()).filter(Boolean);
  if (titles.length === 0) return 'this practice';
  return titles.length === 1 ? titles[0] : `${titles.slice(0, -1).join(', ')} and ${titles[titles.length - 1]}`;
}

/** Fills in the month's details. Unknown words in braces are left as written. */
export function fillText(text: string, stack: MonthStack | null, practiceDays: number): string {
  const values: Record<string, string> = {
    topic: stack?.topic.trim() ?? '',
    inner_set: setName(stack, 'inner'),
    outer_set: setName(stack, 'outer'),
    days: String(practiceDays),
  };
  return text
    .replace(/\{(topic|inner_set|outer_set|days)\}/g, (_, key: string) => values[key])
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/ ([.,!?…:])/g, '$1')
    .trim();
}

export function fillPrompt(prompt: ReflectionPrompt, stack: MonthStack | null, practiceDays: number): ReflectionPrompt {
  return {
    title: fillText(prompt.title, stack, practiceDays),
    intro: fillText(prompt.intro, stack, practiceDays),
    prompt: fillText(prompt.prompt, stack, practiceDays),
    outro: fillText(prompt.outro, stack, practiceDays),
  };
}

/** What is still missing before Cher can save a day, or '' when it is ready. */
export function checkPrompt(prompt: ReflectionPrompt, day: number): string {
  if (!prompt.title.trim()) return 'Add a title for this day.';
  if (!prompt.intro.trim()) return 'Add the message for this day.';
  if (hasJournal(day) && !prompt.prompt.trim()) return 'Add the journal question for this day.';
  for (const key of Object.keys(LIMITS) as (keyof typeof LIMITS)[]) {
    if (prompt[key].length > LIMITS[key]) return 'One of the fields is too long.';
  }
  return '';
}

/** The calendar date of a reflection day, as YYYY-MM-DD. */
export function reflectionDate(month: string, day: number): string {
  const year = Number(month.slice(0, 4));
  const monthIndex = Number(month.slice(5, 7)) - 1;
  const last = new Date(year, monthIndex + 1, 0).getDate();
  return `${month}-${String(last - REFLECT_DAYS + day).padStart(2, '0')}`;
}

/** The month after this one, as YYYY-MM. */
export function nextMonthKey(month: string): string {
  const d = new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

/** The feed post made from a reflection day points back to it with this task key. */
export const reflectionSourceKey = (day: number) => `reflection-day-${day}`;
