-- Live feed: new posts, reactions and (for the coach) reports reach open apps straight away,
-- so the app no longer asks for the whole feed every 10 seconds. Realtime respects the same
-- row-level security as normal reads. Skipped where the realtime publication does not exist.
do $$
declare t text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach t in array array['feed_posts', 'feed_reactions', 'feed_reports'] loop
      if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
        execute format('alter publication supabase_realtime add table public.%I', t);
      end if;
    end loop;
  end if;
end $$;

