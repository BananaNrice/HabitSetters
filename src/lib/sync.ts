// Pure logic for saving a member's data to Supabase and reading it back. No network here,
// so it can be tested without a phone. Task ids are the database's own ids.
import { emptyMemberData, type JournalEntry, type MemberData, type SupportStyle } from './member-data';
import { countStackedDays, type CheckIn, type MonthStack, type Side, type Task } from './stack';

export type ProfileFields = {
  display_name?: string;
  why?: string | null;
  support_style?: SupportStyle | null;
  onboarded?: boolean;
};

/** The choices a member can change on Privacy. Each change is one row in consent_events. */
export type ConsentKind = 'coach_journal' | 'birthday' | 'marketing';

/** One change to send to the database. */
export type Op =
  | { kind: 'profile'; fields: ProfileFields }
  | { kind: 'consent'; consent: ConsentKind; granted: boolean }
  | { kind: 'reminder'; slot: string; time: string }
  | { kind: 'check'; taskId: string; day: string; done: boolean }
  | { kind: 'journal'; taskId: string; day: string; text: string; shared: boolean }
  /** The full photo list for a reflection, and the files that are no longer used. */
  | { kind: 'photos'; taskId: string; day: string; paths: string[]; removed: string[] }
  /** Deleting a reflection also deletes its photo files. */
  | { kind: 'journalDelete'; taskId: string; day: string; files: string[] };

const entryKey = (e: { taskId: string; day: string }) => `${e.taskId}|${e.day}`;

/** What changed between two versions of a member's data, as database operations. */
export function diffMemberData(prev: MemberData, next: MemberData): Op[] {
  const ops: Op[] = [];

  const fields: ProfileFields = {};
  if (prev.onboarded !== next.onboarded) fields.onboarded = next.onboarded;
  if (prev.displayName !== next.displayName && next.displayName.trim()) {
    fields.display_name = next.displayName.trim();
  }
  if (prev.why !== next.why) fields.why = next.why.trim() || null;
  if (prev.supportStyle !== next.supportStyle) fields.support_style = next.supportStyle;
  if (Object.keys(fields).length > 0) ops.push({ kind: 'profile', fields });

  if (prev.coachCanReadJournal !== next.coachCanReadJournal) {
    ops.push({ kind: 'consent', consent: 'coach_journal', granted: next.coachCanReadJournal });
  }
  if (prev.birthdayGreeting !== next.birthdayGreeting) {
    ops.push({ kind: 'consent', consent: 'birthday', granted: next.birthdayGreeting });
  }
  if (prev.emailNews !== next.emailNews) {
    ops.push({ kind: 'consent', consent: 'marketing', granted: next.emailNews });
  }

  for (const [slot, time] of Object.entries(next.reminders)) {
    if (prev.reminders[slot] !== time) ops.push({ kind: 'reminder', slot, time });
  }

  const before = new Set(prev.checkIns.map((c) => entryKey(c)));
  const after = new Set(next.checkIns.map((c) => entryKey(c)));
  for (const c of next.checkIns) {
    if (!before.has(entryKey(c))) ops.push({ kind: 'check', taskId: c.taskId, day: c.day, done: true });
  }
  for (const c of prev.checkIns) {
    if (!after.has(entryKey(c))) ops.push({ kind: 'check', taskId: c.taskId, day: c.day, done: false });
  }

  const oldEntries = new Map(prev.journal.map((e) => [entryKey(e), e]));
  const newEntries = new Map(next.journal.map((e) => [entryKey(e), e]));
  for (const [key, e] of newEntries) {
    const old = oldEntries.get(key);
    if (!old || old.text !== e.text || old.shared !== e.shared) {
      ops.push({ kind: 'journal', taskId: e.taskId, day: e.day, text: e.text, shared: e.shared });
    }
    const oldPhotos = old?.photos ?? [];
    if (oldPhotos.join('|') !== e.photos.join('|')) {
      const removed = oldPhotos.filter((path) => !e.photos.includes(path));
      ops.push({ kind: 'photos', taskId: e.taskId, day: e.day, paths: e.photos, removed });
    }
  }
  for (const [key, e] of oldEntries) {
    if (!newEntries.has(key)) ops.push({ kind: 'journalDelete', taskId: e.taskId, day: e.day, files: e.photos });
  }

  return ops;
}

/** Rows as they come back from Supabase. */
export type RemoteRows = {
  profile: {
    display_name: string;
    why: string | null;
    support_style: SupportStyle | null;
    onboarded: boolean;
  };
  reminders: { slot: string; remind_at: string }[];
  coachJournal: boolean;
  birthday?: boolean;
  marketing?: boolean;
  checkIns: { task_id: string; day: string }[];
  journal: {
    task_id: string | null;
    day: string;
    body: string;
    shared_with_community: boolean;
    reflection_photos: { path: string; position: number }[];
  }[];
};

export function memberDataFromRemote(rows: RemoteRows): MemberData {
  const checkIns: CheckIn[] = rows.checkIns.map((r) => ({ taskId: r.task_id, day: r.day }));

  const journal: JournalEntry[] = [];
  for (const row of rows.journal) {
    if (!row.task_id) continue;
    const photos = [...row.reflection_photos].sort((a, b) => a.position - b.position).map((p) => p.path);
    journal.push({ taskId: row.task_id, day: row.day, text: row.body, shared: row.shared_with_community, photos });
  }

  const reminders: Record<string, string> = {};
  for (const r of rows.reminders) reminders[r.slot] = r.remind_at.slice(0, 5);

  return {
    ...emptyMemberData,
    onboarded: rows.profile.onboarded,
    displayName: rows.profile.display_name,
    why: rows.profile.why ?? '',
    supportStyle: rows.profile.support_style,
    reminders,
    coachCanReadJournal: rows.coachJournal,
    birthdayGreeting: rows.birthday ?? false,
    emailNews: rows.marketing ?? false,
    checkIns,
    journal,
  };
}

/** A month's stack as it comes back from Supabase. */
export type StackRow = {
  month: string;
  topic: string | null;
  inner_heading: string | null;
  outer_heading: string | null;
  stack_tasks: { id: string; side: Side; position: number; when_label: string; title: string; detail: string }[];
};

export function stackFromRow(row: StackRow): MonthStack {
  const order = (side: Side) => (side === 'inner' ? 0 : 1);
  const tasks = [...row.stack_tasks]
    .sort((a, b) => order(a.side) - order(b.side) || a.position - b.position)
    .map((t) => ({ id: t.id, side: t.side, when: t.when_label, title: t.title, detail: t.detail }));
  return {
    month: row.month.slice(0, 7),
    topic: row.topic?.trim() ?? '',
    innerHeading: row.inner_heading?.trim() ?? '',
    outerHeading: row.outer_heading?.trim() ?? '',
    tasks,
  };
}

export type MemberRow = { id: string; name: string; admin: boolean; active: boolean; status: string };

/** The members list an admin sees: who signed up and whether they can open the stacks today. */
export function memberRows(
  profiles: { id: string; display_name: string; role: string }[],
  memberships: { user_id: string; starts_on: string; ends_on: string }[],
  today: string,
): MemberRow[] {
  const byUser = new Map(memberships.map((m) => [m.user_id, m]));
  return profiles.map((p) => {
    const m = byUser.get(p.id);
    const active = m && m.starts_on <= today && today <= m.ends_on;
    const status = p.role === 'coach' ? 'Admin' : active ? `Active until ${m.ends_on}` : m ? 'Ended' : 'No access yet';
    return { id: p.id, name: p.display_name, admin: p.role === 'coach', active: Boolean(active), status };
  });
}

export type AdminDay = {
  /** Members with access, not counting admins. */
  total: number;
  checkedIn: number;
  innerDone: number;
  outerDone: number;
  members: { id: string; name: string; daysStacked: number; inner: boolean; outer: boolean }[];
};

/** What the admin Today screen shows: who has done what on one day, from this month's check-ins. */
export function adminDay(
  members: MemberRow[],
  checkIns: { user_id: string; task_id: string; day: string }[],
  tasks: Task[],
  day: string,
): AdminDay {
  const people = members.filter((m) => m.active && !m.admin).sort((a, b) => a.name.localeCompare(b.name));
  const rows = people.map((m) => {
    const mine = checkIns.filter((c) => c.user_id === m.id);
    const done = new Set(mine.filter((c) => c.day === day).map((c) => c.task_id));
    const sideDone = (side: Side) => {
      const ids = tasks.filter((t) => t.side === side).map((t) => t.id);
      return ids.length > 0 && ids.every((id) => done.has(id));
    };
    return {
      id: m.id,
      name: m.name,
      daysStacked: countStackedDays(tasks, mine.map((c) => ({ taskId: c.task_id, day: c.day }))),
      inner: sideDone('inner'),
      outer: sideDone('outer'),
      any: done.size > 0,
    };
  });
  return {
    total: rows.length,
    checkedIn: rows.filter((r) => r.any).length,
    innerDone: rows.filter((r) => r.inner).length,
    outerDone: rows.filter((r) => r.outer).length,
    members: rows.map(({ any: _any, ...r }) => r),
  };
}

export type MemberStats = { total: number; month: number; inner: number; outer: number };

/** Totals for one member, for the admin: days stacked ever, and this month's stacked, Inner and Outer days. Never a streak. */
export function memberStats(stacks: MonthStack[], checkIns: CheckIn[], month: string): MemberStats {
  const total = stacks.reduce((sum, st) => sum + countStackedDays(st.tasks, checkIns), 0);
  const current = stacks.find((st) => st.month === month);
  if (!current) return { total, month: 0, inner: 0, outer: 0 };
  const mine = checkIns.filter((c) => c.day.startsWith(month));
  const sideDays = (side: Side) => {
    const ids = current.tasks.filter((t) => t.side === side).map((t) => t.id);
    if (ids.length === 0) return 0;
    const days = new Set(mine.map((c) => c.day));
    return [...days].filter((day) => ids.every((id) => mine.some((c) => c.taskId === id && c.day === day))).length;
  };
  return { total, month: countStackedDays(current.tasks, mine), inner: sideDays('inner'), outer: sideDays('outer') };
}
