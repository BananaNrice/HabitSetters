// Photos on reflections: choosing, shrinking, uploading to private storage and showing them.
import type { SupabaseClient } from '@supabase/supabase-js';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { useEffect, useState } from 'react';

import { supabase } from './supabase';

export const MAX_PHOTOS = 4;
const BUCKET = 'reflection-photos';
export const FEED_BUCKET = 'feed';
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

/** Every photo file a member has uploaded (reflections and feed), removed before their account is deleted. */
export async function deleteAllPhotos(client: SupabaseClient, userId: string) {
  for (const bucket of [BUCKET, FEED_BUCKET]) {
    for (;;) {
      const { data, error } = await client.storage.from(bucket).list(userId, { limit: 100 });
      if (error) throw new Error(error.message);
      if (!data || data.length === 0) break;
      await removePhotoFiles(client, data.map((file) => `${userId}/${file.name}`), bucket);
    }
  }
}

/** Short-lived links for showing private photos. Each path maps to its link. */
export function usePhotoUrls(paths: string[], bucket = BUCKET): Record<string, string> {
  const key = paths.join('|');
  const [urls, setUrls] = useState<Record<string, string>>({});
  useEffect(() => {
    const wanted = key ? key.split('|') : [];
    if (!supabase || wanted.length === 0) return;
    let cancelled = false;
    supabase.storage
      .from(bucket)
      .createSignedUrls(wanted, 3600)
      .then(({ data }) => {
        if (cancelled || !data) return;
        const next: Record<string, string> = {};
        for (const item of data) if (item.path && item.signedUrl) next[item.path] = item.signedUrl;
        setUrls(next);
      });
    return () => {
      cancelled = true;
    };
  }, [key, bucket]);
  return urls;
}
