-- Chats between two members are private to those two people. The coach no longer reads them,
-- including through live updates, which follow the same rule. The coach's own chats with
-- members stay in direct_messages and are unchanged.
drop policy "read own conversations or coach" on public.member_messages;
create policy "read own conversations" on public.member_messages for select to authenticated
  using (sender_id = auth.uid() or recipient_id = auth.uid());
