// Profile photos for whoever is on screen. Requests made in the same moment are sent together,
// so scrolling a list asks the server once, not per row. Every avatar in the app reads from here,
// so a new photo shows everywhere at once. Photos are checked again every few minutes and when the
// app comes back to the front, so a photo someone changed on their own phone reaches everyone else.
import { useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import { COACH_PEER } from './chat-logic';
import { AVATAR_BUCKET } from './photos';
import { supabase } from './supabase';

/** A photo: the file path (used to cache the image) and a signed link to show it. */
export type AvatarPhoto = { path: string; url: string };

const LINK_SECONDS = 60 * 60 * 24;
// Make a new link well before the old one runs out.
const RELINK_MS = 1000 * 60 * 60 * 20;
// How long a photo counts as current before it is checked again.
export const RECHECK_MS = 1000 * 60 * 3;
const MAX_IDS = 200;

const photos = new Map<string, AvatarPhoto | null>(); // user id (or 'coach') -> photo, null when none
const fetchedAt = new Map<string, number>();
const signedAt = new Map<string, number>(); // photo path -> when its link was made
const waiting = new Set<string>();
const listeners = new Set<() => void>();
let timer: ReturnType<typeof setTimeout> | null = null;
let version = 0;

function changed() {
  version += 1;
  for (const listen of listeners) listen();
}

/** Stores a photo, keeping the same object when nothing changed so nothing redraws or flickers. */
function store(id: string, next: AvatarPhoto | null, now: number): boolean {
  fetchedAt.set(id, now);
  const old = photos.get(id);
  if (old === next || (old && next && old.path === next.path && old.url === next.url)) return false;
  photos.set(id, next);
  return true;
}

async function load(ids: string[], wantedCoach: boolean) {
  const client = supabase;
  if (!client) return;
  const { data, error } = await client.rpc('avatars_for', { ids });
  if (error) throw error;
  const rows = (data ?? []) as { id: string; avatar_path: string; is_coach: boolean }[];
  const now = Date.now();
  // Reuse a link while it is fresh; only sign paths that are new or getting old.
  const known = new Map<string, string>();
  for (const photo of photos.values()) {
    if (photo && now - (signedAt.get(photo.path) ?? 0) < RELINK_MS) known.set(photo.path, photo.url);
  }
  const toSign = [...new Set(rows.map((r) => r.avatar_path))].filter((path) => !known.has(path));
  if (toSign.length) {
    const { data: signed } = await client.storage.from(AVATAR_BUCKET).createSignedUrls(toSign, LINK_SECONDS);
    for (const item of signed ?? []) {
      if (item.path && item.signedUrl) {
        known.set(item.path, item.signedUrl);
        signedAt.set(item.path, now);
      }
    }
  }
  const photoOf = (row: { avatar_path: string }) => {
    const url = known.get(row.avatar_path);
    return url ? { path: row.avatar_path, url } : null;
  };
  let any = false;
  for (const id of ids) {
    const row = rows.find((r) => r.id === id);
    any = store(id, row ? photoOf(row) : null, now) || any;
  }
  // The coach's photo is also shown under 'coach' (a member's chat with Coach): keep both in step.
  const coach = rows.find((r) => r.is_coach);
  if (wantedCoach || coach || photos.has(COACH_PEER)) any = store(COACH_PEER, coach ? photoOf(coach) : null, now) || any;
  for (const row of rows) {
    if (!ids.includes(row.id)) any = store(row.id, photoOf(row), now) || any;
  }
  if (any) changed();
}

async function flush() {
  timer = null;
  const ids = [...waiting].filter((id) => id !== COACH_PEER);
  const wantedCoach = waiting.has(COACH_PEER);
  waiting.clear();
  if (ids.length === 0 && !wantedCoach) return;
  for (let i = 0; i < Math.max(ids.length, 1); i += MAX_IDS) {
    try {
      await load(ids.slice(i, i + MAX_IDS), wantedCoach && i === 0);
    } catch {
      // No photo is fine: initials (or the last photo) show instead. Try again on the next check.
    }
  }
}

function request(id: string) {
  const at = fetchedAt.get(id);
  if (at && Date.now() - at < RECHECK_MS) return;
  if (waiting.has(id)) return;
  waiting.add(id);
  if (!timer) timer = setTimeout(flush, 40);
}

/** Checks every photo already on screen again, for example when the app comes back to the front. */
export function recheckAvatars() {
  fetchedAt.clear();
  for (const id of photos.keys()) request(id);
}

/**
 * Puts a person's new photo in place straight away (after they change it on this phone), so every
 * avatar on screen switches to it without waiting for the next check. Null when they removed it.
 */
export function setAvatar(id: string, photo: AvatarPhoto | null) {
  const now = Date.now();
  if (photo) signedAt.set(photo.path, now);
  const any = store(id, photo, now);
  // The same person may also be on screen as 'coach'; check that entry again to keep it right.
  if (photos.has(COACH_PEER)) {
    fetchedAt.delete(COACH_PEER);
    request(COACH_PEER);
  }
  if (any) changed();
}

/** Makes a signed link for a profile photo that was just saved. */
export async function linkForAvatar(path: string): Promise<string | null> {
  const client = supabase;
  if (!client) return null;
  const { data } = await client.storage.from(AVATAR_BUCKET).createSignedUrl(path, LINK_SECONDS);
  return data?.signedUrl ?? null;
}

/** Forgets one person's photo so it is fetched again (after they change it). */
export function forgetAvatar(id: string) {
  photos.delete(id);
  fetchedAt.delete(id);
  request(id);
  // The same person may also be on screen as 'coach'.
  if (photos.has(COACH_PEER)) {
    fetchedAt.delete(COACH_PEER);
    request(COACH_PEER);
  }
  changed();
}

let watching: { remove: () => void } | null = null;
let ticker: ReturnType<typeof setInterval> | null = null;
function startWatching() {
  if (watching) return;
  watching = AppState.addEventListener('change', (state) => {
    if (state === 'active') recheckAvatars();
  });
  // While avatars are on screen, look for changed photos every few minutes.
  ticker = setInterval(() => {
    for (const id of photos.keys()) request(id);
  }, RECHECK_MS);
}
function stopWatching() {
  watching?.remove();
  watching = null;
  if (ticker) clearInterval(ticker);
  ticker = null;
}

const subscribe = (listen: () => void) => {
  listeners.add(listen);
  startWatching();
  return () => {
    listeners.delete(listen);
    if (listeners.size === 0) stopWatching();
  };
};

/** The photo for a user id, or 'coach' for the coach. Undefined while unknown, null when there is none. */
export function useAvatar(id: string | null | undefined): AvatarPhoto | null | undefined {
  useSyncExternalStore(subscribe, () => version);
  if (!id) return null;
  if (!photos.has(id)) request(id);
  return photos.get(id);
}
