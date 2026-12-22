// Photos on reflections: choosing, shrinking, uploading to private storage and showing them.
import type { SupabaseClient } from '@supabase/supabase-js';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { useEffect, useState } from 'react';

import { fitWithin, MAX_SIDE, PHOTO_QUALITY } from './photo-size';
import { rememberLocalPhoto } from './stored-image';
import { supabase } from './supabase';

export const MAX_PHOTOS = 4;
const BUCKET = 'reflection-photos';
export const FEED_BUCKET = 'feed';
export const AVATAR_BUCKET = 'avatars';
const AVATAR_SIZE = 512;

/** A photo chosen on this phone that has not been uploaded yet. */
export type PickedPhoto = { uri: string; width: number; height?: number };

export async function pickPhotos(limit: number): Promise<PickedPhoto[]> {
  if (limit < 1) return [];
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsMultipleSelection: limit > 1,
    selectionLimit: limit,
    quality: 1,
    exif: false,
  });
  return result.canceled ? [] : result.assets.slice(0, limit).map((a) => ({ uri: a.uri, width: a.width, height: a.height }));
}

/** Opens the camera. Returns null if cancelled; throws if the member has not allowed the camera. */
export async function takePhoto(): Promise<PickedPhoto | null> {
  const permission = await ImagePicker.requestCameraPermissionsAsync();
  if (!permission.granted) throw new Error('camera-denied');
  const result = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 1, exif: false });
  const asset = result.canceled ? null : result.assets[0];
  return asset ? { uri: asset.uri, width: asset.width, height: asset.height } : null;
}

const randomName = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;

/**
 * Shrinks a photo and saves it again as a JPEG on this phone. Saving again drops the location and
 * camera details the original carried, so none of that is ever uploaded. Returns the new file.
 */
export async function shrinkPhoto(uri: string, width: number, height?: number, max = MAX_SIDE, quality = PHOTO_QUALITY): Promise<{ uri: string; width: number; height: number }> {
  const context = ImageManipulator.manipulate(uri);
  const size = fitWithin(width, height, max);
  if (size) context.resize(size);
  const image = await context.renderAsync();
  const saved = await image.saveAsync({ format: SaveFormat.JPEG, compress: quality });
  return { uri: saved.uri, width: saved.width, height: saved.height };
}

/** Uploads into the member's own folder and returns the storage path. */
export async function uploadPhoto(client: SupabaseClient, userId: string, photo: PickedPhoto, bucket = BUCKET): Promise<string> {
  const small = await shrinkPhoto(photo.uri, photo.width, photo.height);
  const bytes = await (await fetch(small.uri)).arrayBuffer();
  const path = `${userId}/${randomName()}.jpg`;
  const { error } = await client.storage.from(bucket).upload(path, bytes, { contentType: 'image/jpeg' });
  if (error) throw new Error(error.message);
  // The sender already has the photo, so it shows for them at once with nothing to download.
  await rememberLocalPhoto(path, small.uri);
  return path;
}

export async function removePhotoFiles(client: SupabaseClient, paths: string[], bucket = BUCKET) {
  if (paths.length === 0) return;
  const { error } = await client.storage.from(bucket).remove(paths);
  if (error) throw new Error(error.message);
}

/** Every photo file a member has uploaded (reflections, feed and profile photo), removed before their account is deleted. */
export async function deleteAllPhotos(client: SupabaseClient, userId: string) {
  for (const bucket of [BUCKET, FEED_BUCKET, AVATAR_BUCKET]) {
    for (;;) {
      const { data, error } = await client.storage.from(bucket).list(userId, { limit: 100 });
      if (error) throw new Error(error.message);
      if (!data || data.length === 0) break;
      await removePhotoFiles(client, data.map((file) => `${userId}/${file.name}`), bucket);
    }
  }
}

/** Lets the person pick a photo and crop it square. Null if they cancel. */
export async function pickProfilePhoto(source: 'library' | 'camera'): Promise<PickedPhoto | null> {
  if (source === 'camera') {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) throw new Error('camera-denied');
  }
  const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 1, exif: false };
  const result = source === 'camera' ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
  const asset = result.canceled ? null : result.assets[0];
  return asset ? { uri: asset.uri, width: asset.width, height: asset.height } : null;
}

/** A profile photo shrunk to a small square JPEG (about 50 KB) on this phone, ready to upload. */
export function shrinkProfilePhoto(photo: PickedPhoto) {
  return shrinkPhoto(photo.uri, photo.width, photo.height, AVATAR_SIZE, 0.75);
}

/**
 * Saves a new profile photo: a small square JPEG (about 50 KB) in the person's own folder.
 * The old file is removed once the new one is in place. Returns the new path.
 */
export async function saveProfilePhoto(client: SupabaseClient, userId: string, small: { uri: string }, oldPath: string | null): Promise<string> {
  // The saved path, not only the one on screen: the screen may not have loaded it yet, and then the
  // old file was left behind.
  const { data: before } = await client.from('profiles').select('avatar_path').eq('id', userId).maybeSingle();
  const previous = (before?.avatar_path as string | null | undefined) ?? oldPath;
  const bytes = await (await fetch(small.uri)).arrayBuffer();
  const path = `${userId}/${randomName()}.jpg`;
  const { error } = await client.storage.from(AVATAR_BUCKET).upload(path, bytes, { contentType: 'image/jpeg' });
  if (error) throw new Error(error.message);
  const { error: saveError } = await client.from('profiles').update({ avatar_path: path }).eq('id', userId);
  if (saveError) {
    await client.storage.from(AVATAR_BUCKET).remove([path]);
    throw new Error(saveError.message);
  }
  // Shows at once on this phone, everywhere the photo appears, with nothing to download.
  await rememberLocalPhoto(path, small.uri);
  // The old file is only tidied up; the new photo is already saved if this fails.
  if (previous && previous !== path) await client.storage.from(AVATAR_BUCKET).remove([previous]).catch(() => undefined);
  return path;
}

export async function removeProfilePhoto(client: SupabaseClient, userId: string, oldPath: string | null) {
  const { error } = await client.from('profiles').update({ avatar_path: null }).eq('id', userId);
  if (error) throw new Error(error.message);
  if (oldPath) await client.storage.from(AVATAR_BUCKET).remove([oldPath]);
}

// Signed links already made this session, so a refresh does not sign every photo again
// (a new link would also make the image load again and flicker).
const LINK_SECONDS = 60 * 60 * 6;
const SIGN_RETRIES = 3;
const linkCache = new Map<string, { url: string; until: number }>();
const cacheKey = (bucket: string, path: string) => `${bucket}:${path}`;

function cachedLinks(bucket: string, paths: string[]): Record<string, string> {
  const now = Date.now();
  const out: Record<string, string> = {};
  for (const path of paths) {
    const hit = linkCache.get(cacheKey(bucket, path));
    if (hit && hit.until > now) out[path] = hit.url;
  }
  return out;
}

/** Short-lived links for showing private photos. Each path maps to its link. */
export function usePhotoUrls(paths: string[], bucket = BUCKET): Record<string, string> {
  const key = paths.join('|');
  const [, setVersion] = useState(0);
  useEffect(() => {
    const wanted = key ? key.split('|') : [];
    const have = cachedLinks(bucket, wanted);
    const missing = wanted.filter((p) => !have[p]);
    if (!supabase || missing.length === 0) return;
    const client = supabase;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    // A failed request (for example right after the app comes back from the background) used to
    // leave photos blank until the list of photos changed. Now it tries again a few times.
    const sign = (attempt: number) => {
      client.storage
        .from(bucket)
        .createSignedUrls(missing, LINK_SECONDS)
        .then(({ data, error }) => {
          if (error || !data) throw error ?? new Error('No links');
          // Treat a link as old an hour before it really ends, so a photo never shows a dead link.
          const until = Date.now() + (LINK_SECONDS - 3600) * 1000;
          for (const item of data) if (item.path && item.signedUrl) linkCache.set(cacheKey(bucket, item.path), { url: item.signedUrl, until });
          if (!cancelled) setVersion((v) => v + 1);
        })
        .catch(() => {
          if (!cancelled && attempt < SIGN_RETRIES) timer = setTimeout(() => sign(attempt + 1), 1500 * (attempt + 1));
        });
    };
    sign(0);
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [key, bucket]);
  return cachedLinks(bucket, key ? key.split('|') : []);
}
