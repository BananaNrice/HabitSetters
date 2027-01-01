// Getting private photos (feed, chat, profile photos, reflections) onto the screen quickly.
//
// Photos are shown with expo-image from a short-lived signed link, and kept in its cache under the
// file's storage path, so a photo seen once shows straight away next time.
//
// On phones the image loader sometimes sat on a request for 15 seconds or more before it reached
// Supabase (the server itself answers in under a second), which left posts and chats blank. So if
// a photo has not appeared after a few seconds, it is downloaded once through the app's own
// network connection, saved to the phone and put in the image cache, then shown from there.
import { Image } from 'expo-image';
import { File, Paths } from 'expo-file-system';
import { useEffect, useState } from 'react';

/** How long a photo may take before the backup download starts. */
export const BACKUP_AFTER_MS = 4000;
/** The backup download gives up after this long, so the photo can be tried again later. */
export const BACKUP_TIMEOUT_MS = 30000;

const saved = new Map<string, string>(); // storage path -> local file uri, this session
const running = new Map<string, Promise<string | null>>();

const fileName = (path: string) => `photo-${path.replace(/[^a-zA-Z0-9.]+/g, '-')}`;

/**
 * Puts a photo that is on this phone into the image cache under its storage path, so the person
 * who just sent or uploaded it sees it at once, with nothing to download.
 */
export async function rememberLocalPhoto(path: string, localUri: string) {
  if (!path || !localUri.startsWith('file:')) return;
  try {
    await Image.writeToCacheAsync(localUri, path);
    saved.set(path, localUri);
  } catch {
    // Not cached: it is downloaded like any other photo.
  }
}

async function download(path: string, url: string): Promise<string | null> {
  const known = saved.get(path);
  if (known) return known;
  try {
    const file = new File(Paths.cache, fileName(path));
    if (!file.exists) {
      const stop = new AbortController();
      const timer = setTimeout(() => stop.abort(), BACKUP_TIMEOUT_MS);
      try {
        const response = await fetch(url, { signal: stop.signal });
        if (!response.ok) return null;
        await file.write(new Uint8Array(await response.arrayBuffer()));
      } finally {
        clearTimeout(timer);
      }
    }
    await Image.writeToCacheAsync(file.uri, path).catch(() => undefined);
    saved.set(path, file.uri);
    return file.uri;
  } catch {
    return null;
  }
}

/** Downloads a photo once, however many places on screen ask for it. */
export function backupDownload(path: string, url: string): Promise<string | null> {
  const already = running.get(path);
  if (already) return already;
  const job = download(path, url).finally(() => running.delete(path));
  running.set(path, job);
  return job;
}

/**
 * The image source for a stored photo, and what to call when it shows or fails.
 * `loaded` is false until the photo is on screen, so a placeholder can show until then.
 */
export function useStoredImage(path: string | null | undefined, url: string | null | undefined) {
  // Everything is kept with the path it belongs to, so a different photo in the same place starts over.
  const [local, setLocal] = useState<{ path: string; uri: string } | null>(null);
  const [loadedPath, setLoadedPath] = useState<string | null>(null);
  const [failedPath, setFailedPath] = useState<string | null>(null);
  const loaded = !!path && loadedPath === path;
  const localUri = path ? (local?.path === path ? local.uri : saved.get(path) ?? null) : null;

  // If the photo is slow (or failed), get it the other way.
  useEffect(() => {
    if (!path || !url || loaded || localUri) return;
    let cancelled = false;
    const start = () => {
      backupDownload(path, url).then((uri) => {
        if (!cancelled && uri) setLocal({ path, uri });
      });
    };
    const timer = setTimeout(start, failedPath === path ? 0 : BACKUP_AFTER_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [path, url, loaded, localUri, failedPath]);

  const uri = localUri ?? url ?? null;
  return {
    source: uri && path ? { uri, cacheKey: path } : null,
    loaded,
    onLoad: () => setLoadedPath(path ?? null),
    onError: () => setFailedPath(path ?? null),
  };
}
