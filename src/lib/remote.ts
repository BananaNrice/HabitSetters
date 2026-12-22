// Talks to Supabase for the member's saved data and the stacks. The decisions live in sync.ts.
import type { SupabaseClient } from '@supabase/supabase-js';

import type { MemberData, SupportStyle } from './member-data';
import type { MonthStack } from './stack';
import { removePhotoFiles } from './photos';
import { cleanDraft, type StackDraft } from './stack-builder';
import { memberDataFromRemote, memberRows, stackFromRow, type MemberRow, type Op, type StackRow } from './sync';

function ok<T>(result: { data: T | null; error: { message: string } | null }): T {
  if (result.error) throw new Error(result.error.message);
  return result.data as T;
}

/** Every stack the member can read. Empty until they have an active membership. */
export async function loadStacks(client: SupabaseClient): Promise<MonthStack[]> {
  const rows = ok(
    await client
      .from('stacks')
      .select('month, topic, inner_heading, outer_heading, stack_tasks(id, side, position, when_label, title, detail)')
      .order('month'),
  ) as StackRow[] | null;
  return (rows ?? []).map(stackFromRow);
}

/** Coach only. Saves one month. Tasks keep their place (and their check-ins) when edited in place. */
export async function saveStack(client: SupabaseClient, draft: StackDraft) {
  const d = cleanDraft(draft);
  const stack = ok(
    await client
      .from('stacks')
      .upsert(
        { month: `${d.month}-01`, topic: d.topic, inner_heading: d.innerHeading, outer_heading: d.outerHeading },
        { onConflict: 'month' },
      )
      .select('id')
      .single(),
  ) as { id: string };
  for (const side of ['inner', 'outer'] as const) {
    const rows = d[side].map((t, i) => ({
      stack_id: stack.id,
      side,
      position: i + 1,
      when_label: t.when,
      title: t.title,
      detail: t.detail,
    }));
    ok(await client.from('stack_tasks').upsert(rows, { onConflict: 'stack_id,side,position' }));
    ok(await client.from('stack_tasks').delete().eq('stack_id', stack.id).eq('side', side).gt('position', rows.length));
  }
}

/** Whether this account is Coach Cher's. Only the database decides; the app just hides the tools. */
export async function loadIsCoach(client: SupabaseClient, userId: string): Promise<boolean> {
  const row = ok(await client.from('profiles').select('role').eq('id', userId).single()) as { role: string } | null;
  return row?.role === 'coach';
}

/** Admin only (the database refuses anyone else). Newest sign-ups first. */
export async function loadMembers(client: SupabaseClient, today: string): Promise<MemberRow[]> {
  const [profiles, memberships] = await Promise.all([
    client.from('profiles').select('id, display_name, role').order('created_at', { ascending: false }),
    client.from('memberships').select('user_id, starts_on, ends_on'),
  ]);
  return memberRows(ok(profiles) ?? [], ok(memberships) ?? [], today);
}

/** Admin only. This month's check-ins from every member, plus how many reflections arrived today. */
export async function loadAdminToday(client: SupabaseClient, adminId: string, day: string) {
  const members = await loadMembers(client, day);
  const checkIns = ok(
    await client.from('check_ins').select('user_id, task_id, day').gte('day', `${day.slice(0, 7)}-01`).lte('day', day),
  ) as { user_id: string; task_id: string; day: string }[] | null;
  const reflections = await client
    .from('journal_entries')
    .select('id', { count: 'exact', head: true })
    .eq('day', day)
    .neq('user_id', adminId);
  return { members, checkIns: checkIns ?? [], reflections: reflections.count ?? 0 };
}

export async function loadRemote(client: SupabaseClient, userId: string): Promise<MemberData> {
  const [profile, reminders, consent, checkIns, journal] = await Promise.all([
    client.from('profiles').select('display_name, why, support_style, onboarded').eq('id', userId).single(),
    client.from('reminder_times').select('slot, remind_at'),
    client
      .from('consent_events')
      .select('kind, granted')
      .eq('user_id', userId)
      .in('kind', ['birthday', 'marketing'])
      .order('id', { ascending: false }),
    client.from('check_ins').select('task_id, day').eq('user_id', userId),
    client
      .from('journal_entries')
      .select('task_id, day, body, shared_with_community, reflection_photos(path, position)')
      .eq('user_id', userId)
      .not('task_id', 'is', null),
  ]);

  // Newest first, so the first row of each kind is the current choice.
  const events = (ok(consent) ?? []) as { kind: string; granted: boolean }[];
  const latest = (kind: string) => Boolean(events.find((e) => e.kind === kind)?.granted);

  return memberDataFromRemote({
    profile: ok(profile) as never,
    reminders: ok(reminders) ?? [],
    birthday: latest('birthday'),
    marketing: latest('marketing'),
    checkIns: ok(checkIns) ?? [],
    journal: ok(journal) ?? [],
  });
}

/** Sends changes one after another. A change that fails does not stop the rest; the first failure is thrown at the end. */
export async function applyOps(client: SupabaseClient, userId: string, ops: Op[]) {
  let firstError: unknown;
  for (const op of ops) {
    try {
      await applyOp(op);
    } catch (error) {
      firstError ??= error;
    }
  }
  if (firstError) throw firstError;

  async function applyOp(op: Op) {
    switch (op.kind) {
      case 'profile':
        ok(await client.from('profiles').update(op.fields).eq('id', userId).select('id'));
        break;
      case 'consent':
        ok(await client.from('consent_events').insert({ user_id: userId, kind: op.consent, granted: op.granted }));
        break;
      case 'reminder':
        ok(await client.from('reminder_times').upsert({ slot: op.slot, remind_at: op.time }, { onConflict: 'user_id,slot' }));
        break;
      case 'check':
        if (op.done) {
          ok(
            await client
              .from('check_ins')
              .upsert({ task_id: op.taskId, day: op.day }, { onConflict: 'user_id,task_id,day', ignoreDuplicates: true }),
          );
        } else {
          ok(await client.from('check_ins').delete().eq('user_id', userId).eq('task_id', op.taskId).eq('day', op.day));
        }
        break;
      case 'journal':
        ok(
          await client.from('journal_entries').upsert(
            { task_id: op.taskId, day: op.day, body: op.text, shared_with_community: op.shared },
            { onConflict: 'user_id,task_id,day' },
          ),
        );
        break;
      case 'photos': {
        const entry = ok(
          await client.from('journal_entries').select('id').eq('user_id', userId).eq('task_id', op.taskId).eq('day', op.day).single(),
        ) as { id: string };
        ok(await client.from('reflection_photos').delete().eq('entry_id', entry.id).select('id'));
        if (op.paths.length > 0) {
          ok(
            await client
              .from('reflection_photos')
              .insert(op.paths.map((path, i) => ({ entry_id: entry.id, path, position: i + 1 }))),
          );
        }
        await removePhotoFiles(client, op.removed);
        break;
      }
      case 'journalDelete':
        ok(await client.from('journal_entries').delete().eq('user_id', userId).eq('task_id', op.taskId).eq('day', op.day));
        await removePhotoFiles(client, op.files);
        break;
    }
  }
}

/**
 * 'removed' when the coach removed the member from the community, 'none' when the member has no
 * membership row, 'ended' when it has run out, otherwise 'active'.
 */
export async function loadMembershipState(client: SupabaseClient, userId: string, today: string): Promise<'removed' | 'none' | 'ended' | 'active'> {
  // Before the 20261225 migration is applied this function doesn't exist yet: treat that as not removed.
  const removed = await client.rpc('am_i_removed');
  if (!removed.error && removed.data === true) return 'removed';
  const row = ok(await client.from('memberships').select('ends_on').eq('user_id', userId).maybeSingle()) as { ends_on: string } | null;
  if (!row) return 'none';
  // ends_on is the first day without access, the same rule as public.has_access().
  return row.ends_on <= today ? 'ended' : 'active';
}

/** Admin only. One member's profile, support choices, check-ins and the newest reflection they shared to the feed. */
export async function loadAdminMember(client: SupabaseClient, memberId: string) {
  const [profile, membership, consents, checkIns, entry, monthly] = await Promise.all([
    client.from('profiles').select('display_name, why, support_style, date_of_birth, created_at').eq('id', memberId).single(),
    client.from('memberships').select('starts_on').eq('user_id', memberId).maybeSingle(),
    client
      .from('consent_events')
      .select('kind, granted')
      .eq('user_id', memberId)
      .eq('kind', 'birthday')
      .order('id', { ascending: false }),
    client.from('check_ins').select('task_id, day').eq('user_id', memberId),
    // Private reflections stay private to the member; the coach only sees what was shared to the feed.
    client.from('journal_entries').select('body, day').eq('user_id', memberId).eq('shared_with_community', true).neq('body', '').order('day', { ascending: false }).limit(1),
    client.from('monthly_checkins').select('month, overall, effort, reminders, note').eq('user_id', memberId).order('month', { ascending: false }).limit(1),
  ]);
  const events = (ok(consents) ?? []) as { kind: string; granted: boolean }[];
  const latest = (kind: string) => Boolean(events.find((e) => e.kind === kind)?.granted);
  return {
    profile: ok(profile) as { display_name: string; why: string | null; support_style: SupportStyle | null; date_of_birth: string; created_at: string },
    startsOn: (ok(membership) as { starts_on: string } | null)?.starts_on ?? null,
    birthdayShared: latest('birthday'),
    checkIns: ((ok(checkIns) ?? []) as { task_id: string; day: string }[]).map((c) => ({ taskId: c.task_id, day: c.day })),
    monthly: ((ok(monthly) ?? []) as { month: string; overall: number; effort: string; reminders: string; note: string }[])[0] ?? null,
    entry: ((ok(entry) ?? []) as { body: string; day: string }[])[0] ?? null,
  };
}
