// Profile photos for whoever is on screen. Requests made in the same moment are sent together,
// and photo links are kept for the session, so scrolling a list asks the server once, not per row.
import { useSyncExternalStore } from 'react';

import { COACH_PEER } from './chat-logic';
import { AVATAR_BUCKET } from './photos';
import { supabase } from './supabase';

/** A photo: the file path (used to cache the image) and a signed link to show it. */
export type AvatarPhoto = { path: string; url: string };

const LINK_SECONDS = 60 * 60 * 24;
const REFRESH_MS = 1000 * 60 * 60 * 20;

const photos = new Map<string, AvatarPhoto | null>(); // user id (or 'coach') -> photo, null when none
const fetchedAt = new Map<string, number>();
const waiting = new Set<string>();
const listeners = new Set<() => void>();
let timer: ReturnType<typeof setTimeout> | null = null;
let version = 0;

function changed() {
  version += 1;
  for (const listen of listeners) listen();
}

async function flush() {
  timer = null;
  const ids = [...waiting].filter((id) => id !== COACH_PEER);
  const wantedCoach = waiting.has(COACH_PEER);
  waiting.clear();
  if (!supabase || (ids.length === 0 && !wantedCoach)) return;
  try {
    const { data, error } = await supabase.rpc('avatars_for', { ids });
    if (error) throw error;
    const rows = (data ?? []) as { id: string; avatar_path: string; is_coach: boolean }[];
    const paths = [...new Set(rows.map((r) => r.avatar_path))];
    const links = new Map<string, string>();
    if (paths.length) {
      const { data: signed } = await supabase.storage.from(AVATAR_BUCKET).createSignedUrls(paths, LINK_SECONDS);
      for (const item of signed ?? []) if (item.path && item.signedUrl) links.set(item.path, item.signedUrl);
    }
    const now = Date.now();
    const photoOf = (row: { avatar_path: string }) => {
      const url = links.get(row.avatar_path);
      return url ? { path: row.avatar_path, url } : null;
    };
    for (const id of ids) {
      const row = rows.find((r) => r.id === id);
      photos.set(id, row ? photoOf(row) : null);
      fetchedAt.set(id, now);
    }
    const coach = rows.find((r) => r.is_coach);
    if (wantedCoach || coach) {
      photos.set(COACH_PEER, coach ? photoOf(coach) : null);
      fetchedAt.set(COACH_PEER, now);
    }
    for (const row of rows) {
      if (!ids.includes(row.id)) {
        photos.set(row.id, photoOf(row));
        fetchedAt.set(row.id, now);
      }
    }
    changed();
  } catch {
    // No photo is fine: initials show instead. Try again on the next request.
  }
}

function request(id: string) {
  const at = fetchedAt.get(id);
  if (at && Date.now() - at < REFRESH_MS) return;
  if (waiting.has(id)) return;
  waiting.add(id);
  if (!timer) timer = setTimeout(flush, 40);
}

/** Forgets one person's photo so it is fetched again (after they change it). */
export function forgetAvatar(id: string) {
  photos.delete(id);
  fetchedAt.delete(id);
  request(id);
  changed();
}

const subscribe = (listen: () => void) => {
  listeners.add(listen);
  return () => listeners.delete(listen);
};

/** The photo for a user id, or 'coach' for the coach. Undefined while unknown, null when there is none. */
export function useAvatar(id: string | null | undefined): AvatarPhoto | null | undefined {
  useSyncExternalStore(subscribe, () => version);
  if (!id) return null;
  if (!photos.has(id)) request(id);
  return photos.get(id);
}
