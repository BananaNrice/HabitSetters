// Live updates from Supabase Realtime. Calls onChange (at most a few times a second) when a row
// in any of the given tables is added, changed or removed. The database's own policies decide
// which rows reach this phone. Screens still refresh now and then, in case the connection drops.
import { useEffect, useRef } from 'react';

import { supabase } from './supabase';

export type LiveTable = { table: string; filter?: string };

export function useLive(name: string, tables: LiveTable[], onChange: () => void) {
  const latest = useRef(onChange);
  useEffect(() => {
    latest.current = onChange;
  }, [onChange]);

  const key = name ? JSON.stringify(tables) : '';
  useEffect(() => {
    const client = supabase;
    if (!client || !key) return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const fire = () => {
      if (timer) return;
      timer = setTimeout(() => {
        timer = null;
        latest.current();
      }, 250);
    };
    const channel = client.channel(`${name}:${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`);
    for (const t of JSON.parse(key) as LiveTable[]) {
      channel.on('postgres_changes', { event: '*', schema: 'public', table: t.table, ...(t.filter ? { filter: t.filter } : {}) }, fire);
    }
    channel.subscribe();
    return () => {
      if (timer) clearTimeout(timer);
      client.removeChannel(channel);
    };
  }, [name, key]);
}
