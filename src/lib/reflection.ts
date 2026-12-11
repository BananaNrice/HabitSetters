// Reflect days (26th on): three reflection answers and the monthly check-in survey.
import type { SupabaseClient } from '@supabase/supabase-js';

export const QUESTIONS = 3;

/** The three questions. Nothing is specific to one topic, so the month's topic is filled in. */
export function questionsFor(topic: string): { q: string; hint: string }[] {
  const about = topic.trim() ? topic.trim().toLowerCase() : 'this practice';
  return [
    { q: `what did ${about} change for you this month?`, hint: 'Think about your mood, your mornings, or how you see the people around you.' },
    { q: 'which moment stood out for you this month?', hint: 'One small moment is enough.' },
    { q: 'what will you carry into next month?', hint: 'A habit, a feeling, or a person you want to keep close.' },
  ];
}

function ok<T>(result: { data: T | null; error: { message: string } | null }): T {
  if (result.error) throw new Error(result.error.message);
  return result.data as T;
}

export async function loadAnswers(client: SupabaseClient, month: string): Promise<string[]> {
  const rows = ok(await client.from('reflection_answers').select('question, body').eq('month', month)) as { question: number; body: string }[] | null;
  const answers = Array.from({ length: QUESTIONS }, () => '');
  for (const r of rows ?? []) answers[r.question - 1] = r.body;
  return answers;
}

/** Saves the answers that have words and removes any the member cleared. */
export async function saveAnswers(client: SupabaseClient, userId: string, month: string, answers: string[]) {
  const filled = answers.map((body, i) => ({ user_id: userId, month, question: i + 1, body: body.trim(), updated_at: new Date().toISOString() })).filter((a) => a.body);
  if (filled.length) ok(await client.from('reflection_answers').upsert(filled, { onConflict: 'user_id,month,question' }).select('question'));
  const empty = answers.map((b, i) => (b.trim() ? 0 : i + 1)).filter(Boolean);
  if (empty.length) ok(await client.from('reflection_answers').delete().eq('month', month).in('question', empty).select('question'));
}

export type CheckIn = { overall: number; effort: 'easy' | 'ok' | 'hard'; reminders: 'yes' | 'some' | 'no'; note: string };

export async function loadCheckIn(client: SupabaseClient, month: string): Promise<CheckIn | null> {
  const row = ok(await client.from('monthly_checkins').select('overall, effort, reminders, note').eq('month', month).maybeSingle());
  return row as CheckIn | null;
}

export async function saveCheckIn(client: SupabaseClient, userId: string, month: string, value: CheckIn) {
  ok(await client.from('monthly_checkins').upsert({ user_id: userId, month, ...value, note: value.note.trim() }, { onConflict: 'user_id,month' }).select('month'));
}

/** Reflect day number and how many reflect days the month has, for example 2 of 5. */
export function reflectProgress(today: Date): { n: number; of: number } {
  const last = new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate();
  return { n: today.getDate() - 25, of: last - 25 };
}

export const nextMonthStart = (today: Date) => new Date(today.getFullYear(), today.getMonth() + 1, 1);

export function daysUntil(from: Date, to: Date): number {
  const a = new Date(from.getFullYear(), from.getMonth(), from.getDate()).getTime();
  const b = new Date(to.getFullYear(), to.getMonth(), to.getDate()).getTime();
  return Math.max(0, Math.round((b - a) / 86400000));
}
