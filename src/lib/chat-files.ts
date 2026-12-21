// Photos and files in one-to-one chats: choosing, uploading to the private "chat" bucket, showing
// and opening them. See 20261225000000_chat_attachments.sql for who can open a file.
import type { SupabaseClient } from '@supabase/supabase-js';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import * as WebBrowser from 'expo-web-browser';

import { checkChatFile, cleanFileName, MAX_CHAT_FILE_BYTES, type ChatAttachment } from './chat-logic';
import { shrinkPhoto } from './photos';
import { rememberLocalPhoto } from './stored-image';

export const CHAT_BUCKET = 'chat';

const randomName = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;

/** A photo or file chosen on this phone, ready to send. The path is set once it is uploaded. */
export type PickedAttachment = ChatAttachment & { localUri: string; ext: string };

/**
 * Lets the person choose a photo from their library or take one. The photo is shrunk (longest
 * side 1280 pixels) and saved again as a JPEG, which drops its location and camera details. Null if they cancel.
 * Throws 'camera-denied' or 'photos-denied' when the person has not allowed access.
 */
export async function pickChatPhoto(source: 'library' | 'camera'): Promise<PickedAttachment | null> {
  if (source === 'camera') {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) throw new Error('camera-denied');
  }
  const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 1, exif: false, allowsMultipleSelection: false };
  const result = source === 'camera' ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
  const asset = result.canceled ? null : result.assets[0];
  if (!asset) return null;
  const saved = await shrinkPhoto(asset.uri, asset.width, asset.height);
  const size = (await (await fetch(saved.uri)).blob()).size;
  if (size > MAX_CHAT_FILE_BYTES) throw new Error('That photo is too large to send.');
  return { path: '', kind: 'photo', name: 'Photo.jpg', type: 'image/jpeg', size, localUri: saved.uri, ext: 'jpg' };
}

/** Lets the person choose a PDF or document from Files. Null if they cancel; throws with a reason if it can't be sent. */
export async function pickChatFile(): Promise<PickedAttachment | null> {
  const result = await DocumentPicker.getDocumentAsync({ copyToCacheDirectory: true, multiple: false });
  const asset = result.canceled ? null : result.assets[0];
  if (!asset) return null;
  const name = cleanFileName(asset.name);
  const checked = checkChatFile(name, asset.size ?? undefined);
  if ('error' in checked) throw new Error(checked.error);
  const size = asset.size ?? (await (await fetch(asset.uri)).blob()).size;
  const again = checkChatFile(name, size);
  if ('error' in again) throw new Error(again.error);
  return { path: '', kind: 'file', name, type: checked.type, size, localUri: asset.uri, ext: checked.ext };
}

/** Uploads into the sender's own folder and returns the attachment with its storage path set. */
export async function uploadChatAttachment(client: SupabaseClient, me: string, picked: PickedAttachment): Promise<ChatAttachment> {
  const bytes = await (await fetch(picked.localUri)).arrayBuffer();
  const path = `${me}/${randomName()}.${picked.ext}`;
  const { error } = await client.storage.from(CHAT_BUCKET).upload(path, bytes, { contentType: picked.type });
  if (error) throw new Error(error.message);
  // The sender already has the photo, so it shows for them at once with nothing to download.
  if (picked.kind === 'photo') await rememberLocalPhoto(path, picked.localUri);
  return { path, kind: picked.kind, name: picked.name, type: picked.type, size: picked.size };
}

/** Removes uploaded chat files, for example when a message could not be sent after its file was. */
export async function removeChatFiles(client: SupabaseClient, paths: string[]) {
  if (paths.length === 0) return;
  for (let i = 0; i < paths.length; i += 100) {
    const { error } = await client.storage.from(CHAT_BUCKET).remove(paths.slice(i, i + 100));
    if (error) throw new Error(error.message);
  }
}

/**
 * Removes every file in one person's chat folder, except the paths in keep. Used before their
 * account is deleted, and by the coach after removing a member.
 */
export async function removeChatFolder(client: SupabaseClient, userId: string, keep: string[] = []) {
  const kept = new Set(keep);
  for (let offset = 0; ; ) {
    const { data, error } = await client.storage.from(CHAT_BUCKET).list(userId, { limit: 100, offset });
    if (error) throw new Error(error.message);
    if (!data || data.length === 0) break;
    const paths = data.map((file) => `${userId}/${file.name}`);
    const gone = paths.filter((p) => !kept.has(p));
    await removeChatFiles(client, gone);
    offset += paths.length - gone.length;
    if (gone.length === 0 && data.length < 100) break;
  }
}

/** Opens a file in the in-app browser, which shows PDFs and documents and lets the person share or save them. */
export async function openChatFile(client: SupabaseClient, path: string) {
  const { data, error } = await client.storage.from(CHAT_BUCKET).createSignedUrl(path, 600);
  if (error || !data) throw new Error(error?.message ?? 'Could not open the file');
  await WebBrowser.openBrowserAsync(data.signedUrl);
}
