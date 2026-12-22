// Plain rules for Member access (memberships Coach Cher gives to people who paid her directly).
// Kept apart from React Native so tests can run in Node.

/** The screen only exists in builds made with EXPO_PUBLIC_MANUAL_MEMBERSHIPS=1. */
export function manualMembershipsSwitchedOn(flag: string | undefined): boolean {
  return flag?.trim() === '1';
}

/** A date as YYYY-MM-DD, in the phone's own time zone. */
export function dayKeyOf(date: Date): string {
  return date.toLocaleDateString('en-CA');
}

/** Adds whole months to a YYYY-MM-DD day, keeping the day of the month where it exists (Jan 31 + 1 month is Feb 28). */
export function addMonths(day: string, months: number): string {
  const [y, m, d] = day.split('-').map(Number);
  const target = new Date(Date.UTC(y, m - 1 + months, 1));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(d, lastDay));
  return target.toISOString().slice(0, 10);
}

export type Length = 'month' | 'year';
export const LENGTHS: { id: Length; label: string; months: number }[] = [
  { id: 'month', label: '1 month', months: 1 },
  { id: 'year', label: '1 year', months: 12 },
];

/**
 * The new end day (the first day without access). A membership that is still running is extended
 * from its current end, so nobody loses days they already paid for.
 */
export function newEndDay(today: string, length: Length, currentEnd?: string | null): string {
  const months = LENGTHS.find((l) => l.id === length)?.months ?? 12;
  const from = currentEnd && currentEnd > today ? currentEnd : today;
  return addMonths(from, months);
}

/** "Jan 22, 2027" for 2027-01-22. */
export function shortDate(day: string): string {
  return new Date(`${day}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export type GiveResult = 'saved' | 'invited' | 'coach' | 'store' | 'removed';

/** What Cher reads after tapping Give access. `ok` is false when nothing changed. */
export function giveMessage(result: string, email: string, ends: string): { ok: boolean; text: string } {
  const until = shortDate(ends);
  switch (result) {
    case 'saved':
      return { ok: true, text: `${email} has access until ${until}. If the app is open on their phone, they can tap Check again.` };
    case 'invited':
      return { ok: true, text: `No account uses ${email} yet. Access until ${until} starts as soon as they sign up with this email.` };
    case 'coach':
      return { ok: false, text: `${email} is a coach account, which already has full access.` };
    case 'store':
      return { ok: false, text: `${email} already has a membership bought in the app. Nothing was changed.` };
    case 'removed':
      return { ok: false, text: `${email} was removed from the community, so access was not given.` };
    default:
      return { ok: false, text: 'Access was not given. Please try again.' };
  }
}

export type AccessRow = {
  email: string;
  display_name: string | null;
  user_id: string | null;
  starts_on: string | null;
  ends_on: string;
  source: 'store' | 'manual';
  pending: boolean;
};

/** The second line under a person on the Member access screen. */
export function accessLine(row: AccessRow, today: string): string {
  const until = shortDate(row.ends_on);
  if (row.pending) return `Waiting for them to sign up · until ${until}`;
  const running = row.ends_on > today;
  if (row.source === 'store') return running ? `Joined in the app · renews or ends ${until}` : `App membership ended ${until}`;
  return running ? `Access until ${until}` : `Ended ${until}`;
}

/** Only memberships Cher gave (or invites) can be extended or ended from the app. */
export const canManage = (row: AccessRow) => row.source === 'manual';
