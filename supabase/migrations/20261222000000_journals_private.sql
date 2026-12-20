-- Journals are private to the member. Run after 20261221000000_chat_reports.sql.
--
-- The coach can never read a member's private journal entries or reflection answers, and there is
-- no longer a setting that lets her. Everyone, the coach included, sees only what a member chooses
-- to share to the community feed. Old "coach_journal" consent rows stay as a record of past
-- choices but no longer grant anything.

drop policy "read allowed" on public.journal_entries;
create policy "read allowed" on public.journal_entries for select to authenticated
  using (
    user_id = auth.uid()
    or (shared_with_community and public.has_access() and not public.is_blocked_between(user_id))
  );

drop policy "read own or allowed coach" on public.reflection_answers;
create policy "read own" on public.reflection_answers for select to authenticated
  using (user_id = auth.uid());

-- Nothing uses it any more.
drop function public.allows_coach_journal(uuid);
