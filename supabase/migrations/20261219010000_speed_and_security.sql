-- Fixes from Supabase's own security and performance checks (database advisors, Dec 16).

-- Signed-out visitors can't call the access helpers or the sign-up trigger directly.
-- Policies use them only for signed-in people, and triggers don't need this permission.
revoke execute on function public.has_access(), public.is_coach() from public, anon;
grant execute on function public.has_access(), public.is_coach() to authenticated, service_role;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
do $$
begin
  -- Added by Supabase itself, not by these migrations, so only where it exists.
  if exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'rls_auto_enable') then
    execute 'revoke execute on function public.rls_auto_enable() from public, anon, authenticated';
  end if;
end $$;

-- Indexes for foreign keys, so deleting an account or a post, and the lookups behind
-- chats, cheers and reports, don't scan whole tables as the community grows.
create index if not exists announcements_author on public.announcements (author_id);
create index if not exists blocked_members_blocked on public.blocked_members (blocked_id);
create index if not exists blocks_blocked on public.blocks (blocked_id);
create index if not exists check_ins_task on public.check_ins (task_id);
create index if not exists cheers_user on public.cheers (user_id);
create index if not exists consent_events_user on public.consent_events (user_id);
create index if not exists direct_messages_sender on public.direct_messages (sender_id);
create index if not exists feed_posts_reply_to on public.feed_posts (reply_to);
create index if not exists feed_reactions_user on public.feed_reactions (user_id);
create index if not exists feed_reports_reporter on public.feed_reports (reporter_id);
create index if not exists journal_entries_task on public.journal_entries (task_id);
create index if not exists posts_author on public.posts (author_id);
create index if not exists reflection_photos_user on public.reflection_photos (user_id);
create index if not exists removed_members_removed_by on public.removed_members (removed_by);
create index if not exists reports_author on public.reports (author_id);
create index if not exists reports_entry on public.reports (entry_id);
