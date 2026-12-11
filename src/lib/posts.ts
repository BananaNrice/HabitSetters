// Content posts from the coach: a title, a message, an optional video link and an optional PDF.
import type { SupabaseClient } from '@supabase/supabase-js';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import * as WebBrowser from 'expo-web-browser';

export type Post = { id: string; title: string; body: string; videoUrl: string | null; filePath: string | null; fileName: string | null; videoPath: string | null; videoName: string | null; createdAt: string };
export type PostDraft = { title: string; body: string; videoUrl: string };
export type PickedFile = { uri: string; name: string };
export type PickedVideo = PickedFile & { type: string };

const BUCKET = 'resources';
export const MAX_PDF_BYTES = 20 * 1024 * 1024;
export const MAX_VIDEO_BYTES = 50 * 1024 * 1024;
const VIDEO_BUCKET = 'videos';

function ok<T>(result: { data: T | null; error: { message: string } | null }): T {
  if (result.error) throw new Error(result.error.message);
  return result.data as T;
}

type Row = { id: string; title: string; body: string; video_url: string | null; file_path: string | null; file_name: string | null; video_path: string | null; video_name: string | null; created_at: string };

export async function loadPosts(client: SupabaseClient): Promise<Post[]> {
  const rows = ok(
    await client.from('posts').select('id, title, body, video_url, file_path, file_name, video_path, video_name, created_at').order('created_at', { ascending: false }).limit(100),
  ) as Row[] | null;
  return (rows ?? []).map((r) => ({ id: r.id, title: r.title, body: r.body, videoUrl: r.video_url, filePath: r.file_path, fileName: r.file_name, videoPath: r.video_path, videoName: r.video_name, createdAt: r.created_at }));
}

/** Only https links are accepted, so a post can never point at anything but a web page. */
export function checkVideoUrl(value: string): string {
  const text = value.trim();
  if (!text) return '';
  return /^https:\/\/[^\s]+\.[^\s]+$/i.test(text) ? '' : 'Paste a full link that starts with https://';
}

export async function pickPdf(): Promise<PickedFile | null> {
  const result = await DocumentPicker.getDocumentAsync({ type: 'application/pdf', copyToCacheDirectory: true, multiple: false });
  if (result.canceled || !result.assets[0]) return null;
  const asset = result.assets[0];
  if (asset.size && asset.size > MAX_PDF_BYTES) throw new Error('That PDF is over 20 MB.');
  return { uri: asset.uri, name: asset.name };
}

/** Opens the photo library for a video. Returns null if cancelled. */
export async function pickVideo(): Promise<PickedVideo | null> {
  const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['videos'], allowsEditing: false, allowsMultipleSelection: false });
  if (result.canceled || !result.assets[0]) return null;
  const asset = result.assets[0];
  if (asset.fileSize && asset.fileSize > MAX_VIDEO_BYTES) throw new Error('That video is over 50 MB. Trim it or paste a link instead.');
  const name = asset.fileName ?? `video-${Date.now()}.mp4`;
  const type = asset.mimeType?.startsWith('video/') ? asset.mimeType : 'video/mp4';
  return { uri: asset.uri, name, type };
}

const safeName = (name: string) => name.replace(/[^A-Za-z0-9._-]+/g, '_').slice(-80) || 'file.pdf';

async function uploadPdf(client: SupabaseClient, file: PickedFile): Promise<string> {
  const bytes = await (await fetch(file.uri)).arrayBuffer();
  const path = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}/${safeName(file.name)}`;
  const { error } = await client.storage.from(BUCKET).upload(path, bytes, { contentType: 'application/pdf' });
  if (error) throw new Error(error.message);
  return path;
}

async function uploadVideo(client: SupabaseClient, video: PickedVideo): Promise<string> {
  const bytes = await (await fetch(video.uri)).arrayBuffer();
  if (bytes.byteLength > MAX_VIDEO_BYTES) throw new Error('That video is over 50 MB. Trim it or paste a link instead.');
  const path = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}/${safeName(video.name)}`;
  const { error } = await client.storage.from(VIDEO_BUCKET).upload(path, bytes, { contentType: video.type });
  if (error) throw new Error(error.message);
  return path;
}

async function removeFile(client: SupabaseClient, path: string | null) {
  if (path) await client.storage.from(BUCKET).remove([path]);
}

async function removeVideo(client: SupabaseClient, path: string | null) {
  if (path) await client.storage.from(VIDEO_BUCKET).remove([path]);
}

/** Creates a post, or changes one. `file` replaces the PDF; `dropFile` removes it. */
export async function savePost(
  client: SupabaseClient,
  draft: PostDraft,
  options: { existing?: Post; file?: PickedFile | null; dropFile?: boolean; video?: PickedVideo | null; dropVideo?: boolean },
) {
  const { existing, file, dropFile, video, dropVideo } = options;
  const uploaded = file ? await uploadPdf(client, file) : null;
  let uploadedVideo: string | null = null;
  try {
    uploadedVideo = video ? await uploadVideo(client, video) : null;
  } catch (error) {
    await removeFile(client, uploaded);
    throw error;
  }
  const fields = {
    title: draft.title.trim(),
    body: draft.body.trim(),
    video_url: draft.videoUrl.trim() || null,
    ...(uploaded ? { file_path: uploaded, file_name: file?.name ?? null } : dropFile ? { file_path: null, file_name: null } : {}),
    ...(uploadedVideo ? { video_path: uploadedVideo, video_name: video?.name ?? null } : dropVideo ? { video_path: null, video_name: null } : {}),
  };
  try {
    if (existing) ok(await client.from('posts').update(fields).eq('id', existing.id).select('id'));
    else ok(await client.from('posts').insert(fields).select('id'));
  } catch (error) {
    await removeFile(client, uploaded);
    await removeVideo(client, uploadedVideo);
    throw error;
  }
  if (existing && (uploaded || dropFile)) await removeFile(client, existing.filePath);
  if (existing && (uploadedVideo || dropVideo)) await removeVideo(client, existing.videoPath);
}

export async function deletePost(client: SupabaseClient, post: Post) {
  ok(await client.from('posts').delete().eq('id', post.id).select('id'));
  await removeFile(client, post.filePath);
  await removeVideo(client, post.videoPath);
}

export async function openPdf(client: SupabaseClient, path: string) {
  const { data, error } = await client.storage.from(BUCKET).createSignedUrl(path, 600);
  if (error || !data) throw new Error(error?.message ?? 'Could not open the file');
  await WebBrowser.openBrowserAsync(data.signedUrl);
}

export async function openVideo(client: SupabaseClient, path: string) {
  const { data, error } = await client.storage.from(VIDEO_BUCKET).createSignedUrl(path, 3600);
  if (error || !data) throw new Error(error?.message ?? 'Could not open the video');
  await WebBrowser.openBrowserAsync(data.signedUrl);
}

export const openLink = (url: string) => WebBrowser.openBrowserAsync(url);
