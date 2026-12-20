// Reflection days (the last 5 of each month): the prompts, the member's private journal answers and the monthly check-in survey.
import type { SupabaseClient } from '@supabase/supabase-js';

import { hasJournal, reflectionSourceKey, type PromptRow, type ReflectionPrompt } from './reflection-prompts';
import { shareReflection, unshareReflection } from './share-reflection';
import { REFLECT_DAYS } from './stack';

function ok<T>(result: { data: T | null; error: { message: string } | null }): T {
  if (result.error) throw new Error(result.error.message);
  return result.data as T;
}

const PROMPT_COLUMNS = 'day, title, intro, prompt, outro';

/** Cher's template for every month, and her wording for this one month. Either may be empty. */
export async function loadPrompts(client: SupabaseClient, month: string): Promise<{ templates: PromptRow[]; overrides: PromptRow[] }> {
  const [templates, overrides] = await Promise.all([
    client.from('reflection_templates').select(PROMPT_COLUMNS).order('day'),
    client.from('reflection_overrides').select(PROMPT_COLUMNS).eq('month', month).order('day'),
  ]);
  return { templates: (ok(templates) as PromptRow[] | null) ?? [], overrides: (ok(overrides) as PromptRow[] | null) ?? [] };
}

const promptRow = (day: number, p: ReflectionPrompt) => ({
  day,
  title: p.title.trim(),
  intro: p.intro.trim(),
  prompt: hasJournal(day) ? p.prompt.trim() : '',
  outro: p.outro.trim(),
  updated_at: new Date().toISOString(),
});

/** Coach only. Saves the wording used every month. */
export async function saveTemplate(client: SupabaseClient, day: number, prompt: ReflectionPrompt) {
  ok(await client.from('reflection_templates').upsert(promptRow(day, prompt), { onConflict: 'day' }).select('day'));
}

/** Coach only. Goes back to the app's starting wording for this day. */
export async function resetTemplate(client: SupabaseClient, day: number) {
  ok(await client.from('reflection_templates').delete().eq('day', day).select('day'));
}

/** Coach only. Rewords one day for one month without changing the template. */
export async function saveOverride(client: SupabaseClient, month: string, day: number, prompt: ReflectionPrompt) {
  ok(await client.from('reflection_overrides').upsert({ month, ...promptRow(day, prompt) }, { onConflict: 'month,day' }).select('day'));
}

/** Coach only. That month goes back to the template for this day. */
export async function removeOverride(client: SupabaseClient, month: string, day: number) {
  ok(await client.from('reflection_overrides').delete().eq('month', month).eq('day', day).select('day'));
}

/** The member's own answers this month, by reflection day. Nobody else can read them. */
export async function loadEntries(client: SupabaseClient, month: string): Promise<Record<number, string>> {
  const rows = ok(await client.from('reflection_entries').select('day, body').eq('month', month)) as { day: number; body: string }[] | null;
  const out: Record<number, string> = {};
  for (const r of rows ?? []) out[r.day] = r.body;
  return out;
}

/** Saves the answer, or removes it when the member cleared it. */
export async function saveEntry(client: SupabaseClient, userId: string, month: string, day: number, body: string) {
  const text = body.trim();
  if (text) {
    ok(await client.from('reflection_entries').upsert({ user_id: userId, month, day, body: text, updated_at: new Date().toISOString() }, { onConflict: 'user_id,month,day' }).select('day'));
  } else {
    ok(await client.from('reflection_entries').delete().eq('month', month).eq('day', day).select('day'));
  }
}

/** True when the member has a feed post made from this reflection day. */
export async function isEntryShared(client: SupabaseClient, userId: string, day: number, date: string): Promise<boolean> {
  const rows = ok(
    await client.from('feed_posts').select('id').eq('author_id', userId).eq('source_task', reflectionSourceKey(day)).eq('source_day', date).limit(1),
  ) as { id: string }[] | null;
  return (rows ?? []).length > 0;
}

/** Posts the answer to the feed (replacing an earlier post from the same day), with the question as its label. */
export async function shareEntry(client: SupabaseClient, userId: string, input: { day: number; date: string; question: string; text: string }) {
  await shareReflection(client, userId, { taskId: reflectionSourceKey(input.day), day: input.date, title: input.question, text: input.text, photos: [] });
}

export async function unshareEntry(client: SupabaseClient, userId: string, day: number, date: string) {
  await unshareReflection(client, reflectionSourceKey(day), date, userId);
}

export type CheckIn = { overall: number; effort: 'easy' | 'ok' | 'hard'; reminders: 'yes' | 'some' | 'no'; note: string };

export async function loadCheckIn(client: SupabaseClient, month: string): Promise<CheckIn | null> {
  const row = ok(await client.from('monthly_checkins').select('overall, effort, reminders, note').eq('month', month).maybeSingle());
  return row as CheckIn | null;
}

export async function saveCheckIn(client: SupabaseClient, userId: string, month: string, value: CheckIn) {
  ok(await client.from('monthly_checkins').upsert({ user_id: userId, month, ...value, note: value.note.trim() }, { onConflict: 'user_id,month' }).select('month'));
}

/** Reflection day number and how many there are, for example 2 of 5. */
export function reflectProgress(today: Date): { n: number; of: number } {
  const last = new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate();
  return { n: today.getDate() - (last - REFLECT_DAYS), of: REFLECT_DAYS };
}

export const nextMonthStart = (today: Date) => new Date(today.getFullYear(), today.getMonth() + 1, 1);

export function daysUntil(from: Date, to: Date): number {
  const a = new Date(from.getFullYear(), from.getMonth(), from.getDate()).getTime();
  const b = new Date(to.getFullYear(), to.getMonth(), to.getDate()).getTime();
  return Math.max(0, Math.round((b - a) / 86400000));
}
