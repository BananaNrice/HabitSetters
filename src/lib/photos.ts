// Photos on reflections: choosing, shrinking, uploading to private storage and showing them.
import type { SupabaseClient } from '@supabase/supabase-js';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { useEffect, useState } from 'react';

import { supabase } from './supabase';

export const MAX_PHOTOS = 4;
const BUCKET = 'reflection-photos';
export const FEED_BUCKET = 'feed';
export const AVATAR_BUCKET = 'avatars';
const AVATAR_SIZE = 512;
const MAX_WIDTH = 1600;

/** A photo chosen on this phone that has not been uploaded yet. */
export type PickedPhoto = { uri: string; width: number };

export async function pickPhotos(limit: number): Promise<PickedPhoto[]> {
  if (limit < 1) return [];
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsMultipleSelection: limit > 1,
    selectionLimit: limit,
    quality: 1,
    exif: false,
  });
  return result.canceled ? [] : result.assets.slice(0, limit).map((a) => ({ uri: a.uri, width: a.width }));
}

/** Opens the camera. Returns null if cancelled; throws if the member has not allowed the camera. */
export async function takePhoto(): Promise<PickedPhoto | null> {
  const permission = await ImagePicker.requestCameraPermissionsAsync();
  if (!permission.granted) throw new Error('camera-denied');
  const result = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 1, exif: false });
  const asset = result.canceled ? null : result.assets[0];
  return asset ? { uri: asset.uri, width: asset.width } : null;
}

const randomName = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;

/**
 * Shrinks the photo and saves it again as a JPEG. Saving again drops the location and camera
 * details the original carried, so none of that is ever uploaded.
 */
async function prepare(photo: PickedPhoto): Promise<ArrayBuffer> {
  const context = ImageManipulator.manipulate(photo.uri);
  if (photo.width > MAX_WIDTH) context.resize({ width: MAX_WIDTH });
  const image = await context.renderAsync();
  const saved = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.8 });
  return (await fetch(saved.uri)).arrayBuffer();
}

/** Uploads into the member's own folder and returns the storage path. */
export async function uploadPhoto(client: SupabaseClient, userId: string, photo: PickedPhoto, bucket = BUCKET): Promise<string> {
  const bytes = await prepare(photo);
  const path = `${userId}/${randomName()}.jpg`;
  const { error } = await client.storage.from(bucket).upload(path, bytes, { contentType: 'image/jpeg' });
  if (error) throw new Error(error.message);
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
  return asset ? { uri: asset.uri, width: asset.width } : null;
}

/**
 * Saves a new profile photo: a small square JPEG (about 50 KB) in the person's own folder.
 * The old file is removed once the new one is in place. Returns the new path.
 */
export async function saveProfilePhoto(client: SupabaseClient, userId: string, photo: PickedPhoto, oldPath: string | null): Promise<string> {
  const context = ImageManipulator.manipulate(photo.uri);
  context.resize({ width: Math.min(AVATAR_SIZE, photo.width) });
  const image = await context.renderAsync();
  const saved = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.75 });
  const bytes = await (await fetch(saved.uri)).arrayBuffer();
  const path = `${userId}/${randomName()}.jpg`;
  const { error } = await client.storage.from(AVATAR_BUCKET).upload(path, bytes, { contentType: 'image/jpeg' });
  if (error) throw new Error(error.message);
  const { error: saveError } = await client.from('profiles').update({ avatar_path: path }).eq('id', userId);
  if (saveError) {
    await client.storage.from(AVATAR_BUCKET).remove([path]);
    throw new Error(saveError.message);
  }
  if (oldPath) await client.storage.from(AVATAR_BUCKET).remove([oldPath]);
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
    let cancelled = false;
    supabase.storage
      .from(bucket)
      .createSignedUrls(missing, LINK_SECONDS)
      .then(({ data }) => {
        if (!data) return;
        // Treat a link as old an hour before it really ends, so a photo never shows a dead link.
        const until = Date.now() + (LINK_SECONDS - 3600) * 1000;
        for (const item of data) if (item.path && item.signedUrl) linkCache.set(cacheKey(bucket, item.path), { url: item.signedUrl, until });
        if (!cancelled) setVersion((v) => v + 1);
      });
    return () => {
      cancelled = true;
    };
  }, [key, bucket]);
  return cachedLinks(bucket, key ? key.split('|') : []);
}
