// What a member saves. Pure functions only, so they can be tested without a phone.
import type { CheckIn, Task } from './stack';

export type SupportStyle = 'gentle_nudges' | 'coach_check_ins' | 'community_cheer';

export const SUPPORT_STYLES: { id: SupportStyle; title: string; detail: string }[] = [
  { id: 'gentle_nudges', title: 'Gentle nudges', detail: 'Soft reminders at the times you choose. No pressure.' },
  { id: 'coach_check_ins', title: 'Coach check-ins', detail: 'Coach Cher reaches out personally if you miss a few days.' },
  { id: 'community_cheer', title: 'Community cheer', detail: 'Members see and celebrate the wins you choose to share.' },
];

/** A reflection on an Inner task: words, photos or both. Photos are paths in private storage. */
export type JournalEntry = { taskId: string; day: string; text: string; shared: boolean; photos: string[] };

export type MemberData = {
  onboarded: boolean;
  /** Chosen on Edit profile. Empty means the name used at sign-up. */
  displayName: string;
  why: string;
  supportStyle: SupportStyle | null;
  /** Task id to "HH:MM". Saved now, used once push notifications are built. */
  reminders: Record<string, string>;
  coachCanReadJournal: boolean;
  /** Share day and month of birth with the coach for a greeting. */
  birthdayGreeting: boolean;
  /** Email tips and news. */
  emailNews: boolean;
  checkIns: CheckIn[];
  journal: JournalEntry[];
};

export const emptyMemberData: MemberData = {
  onboarded: false,
  displayName: '',
  why: '',
  supportStyle: null,
  reminders: {},
  coachCanReadJournal: false,
  birthdayGreeting: false,
  emailNews: false,
  checkIns: [],
  journal: [],
};

export const shownName = (data: MemberData, signUpName: string) => data.displayName.trim() || signUpName;

export const initials = (name: string) =>
  name.trim().split(/\s+/).map((word) => word[0] ?? '').slice(0, 2).join('').toUpperCase();

/** Calendar day in the phone's time zone. toISOString() would give the UTC day. */
export function dayKey(date: Date): string {
  const two = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
}

export function parseMemberData(raw: string | null): MemberData {
  if (!raw) return emptyMemberData;
  try {
    const data = { ...emptyMemberData, ...JSON.parse(raw) } as MemberData;
    // Entries saved before photos existed have none.
    return { ...data, journal: data.journal.map((e) => ({ ...e, photos: e.photos ?? [] })) };
  } catch {
    return emptyMemberData;
  }
}

export const isDone = (data: MemberData, taskId: string, day: string) =>
  data.checkIns.some((c) => c.taskId === taskId && c.day === day);

export function setDone(data: MemberData, taskId: string, day: string, done: boolean): MemberData {
  const others = data.checkIns.filter((c) => !(c.taskId === taskId && c.day === day));
  return { ...data, checkIns: done ? [...others, { taskId, day }] : others };
}

export const findEntry = (data: MemberData, taskId: string, day: string) =>
  data.journal.find((e) => e.taskId === taskId && e.day === day);

/** Saving a reflection also checks the task off. One with no words and no photos is removed. */
export function saveEntry(data: MemberData, entry: JournalEntry): MemberData {
  const others = data.journal.filter((e) => !(e.taskId === entry.taskId && e.day === entry.day));
  if (!entry.text.trim() && entry.photos.length === 0) return { ...data, journal: others };
  return setDone({ ...data, journal: [...others, entry] }, entry.taskId, entry.day, true);
}

export type DayState = 'stacked' | 'partial' | 'empty';

export function dayState(data: MemberData, tasks: Task[], day: string): DayState {
  const done = tasks.filter((t) => isDone(data, t.id, day)).length;
  if (done === 0) return 'empty';
  return done === tasks.length ? 'stacked' : 'partial';
}
