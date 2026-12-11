// The community feed: posts with photos and link previews, replies, emoji reactions and reports.
// The database decides who may read, post, delete and read reports (see 20261211030000_feed.sql).
import type { SupabaseClient } from '@supabase/supabase-js';

import { fetchPreview, firstUrl, type LinkPreview } from './link-preview';
import { FEED_BUCKET, removePhotoFiles, uploadPhoto, type PickedPhoto } from './photos';

export const EMOJIS = ['❤️', '👏', '🙏', '🔥', '😂', '😢'] as const;
export const MAX_FEED_PHOTOS = 4;
export const MAX_FEED_TEXT = 2000;
export type { LinkPreview };

export type FeedPost = {
  id: string;
  authorId: string;
  authorName: string;
  authorIsCoach: boolean;
  body: string;
  replyTo: string | null;
  replyBody: string | null;
  replyAuthor: string | null;
  photos: string[];
  link: LinkPreview | null;
  /** Set when the post is a shared reflection: the task it was written for. */
  sourceTitle: string | null;
  createdAt: string;
};
/** Emoji -> who reacted. */
export type Reactions = Record<string, string[]>;

function ok<T>(result: { data: T | null; error: { message: string } | null }): T {
  if (result.error) throw new Error(result.error.message);
  return result.data as T;
}

type Row = {
  id: string; author_id: string; author_name: string; author_is_coach: boolean; body: string;
  reply_to: string | null; reply_body: string | null; reply_author: string | null; photos: string[];
  link_url: string | null; link_title: string | null; link_image: string | null; link_site: string | null; source_title: string | null; created_at: string;
};

/** Newest first. */
export async function loadFeed(client: SupabaseClient): Promise<FeedPost[]> {
  const rows = ok(await client.rpc('load_feed', { lim: 100 })) as Row[] | null;
  return (rows ?? []).map((r) => ({
    id: r.id,
    authorId: r.author_id,
    authorName: r.author_name,
    authorIsCoach: r.author_is_coach,
    body: r.body,
    replyTo: r.reply_to,
    replyBody: r.reply_body,
    replyAuthor: r.reply_author,
    photos: r.photos ?? [],
    link: r.link_url ? { url: r.link_url, title: r.link_title, image: r.link_image, site: r.link_site } : null,
    sourceTitle: r.source_title,
    createdAt: r.created_at,
  }));
}

export async function loadReactions(client: SupabaseClient, postIds: string[]): Promise<Record<string, Reactions>> {
  if (postIds.length === 0) return {};
  const rows = ok(await client.from('feed_reactions').select('post_id, user_id, emoji').in('post_id', postIds)) as { post_id: string; user_id: string; emoji: string }[] | null;
  const out: Record<string, Reactions> = {};
  for (const r of rows ?? []) {
    out[r.post_id] ??= {};
    (out[r.post_id][r.emoji] ??= []).push(r.user_id);
  }
  return out;
}

export async function toggleReaction(client: SupabaseClient, postId: string, userId: string, emoji: string, on: boolean) {
  if (on) ok(await client.from('feed_reactions').delete().eq('post_id', postId).eq('user_id', userId).eq('emoji', emoji).select('post_id'));
  else ok(await client.from('feed_reactions').insert({ post_id: postId, emoji }).select('post_id'));
}

export async function reportPost(client: SupabaseClient, postId: string, reason = '') {
  const { error } = await client.from('feed_reports').insert({ post_id: postId, reason: reason.slice(0, 300) });
  // Reporting the same post twice is fine: the first report already counts.
  if (error && error.code !== '23505') throw new Error(error.message);
}

/** How many members reported each post. A coach sees all; a member only sees their own reports. */
export async function loadReportCounts(client: SupabaseClient): Promise<Record<string, number>> {
  const rows = ok(await client.from('feed_reports').select('post_id')) as { post_id: string }[] | null;
  const out: Record<string, number> = {};
  for (const r of rows ?? []) out[r.post_id] = (out[r.post_id] ?? 0) + 1;
  return out;
}

/** Coach only: the post stays, the reports are cleared. */
export async function dismissReports(client: SupabaseClient, postId: string) {
  ok(await client.from('feed_reports').delete().eq('post_id', postId).select('id'));
}

export async function deleteFeedPost(client: SupabaseClient, post: FeedPost) {
  ok(await client.from('feed_posts').delete().eq('id', post.id).select('id'));
  if (post.photos.length) await removePhotoFiles(client, post.photos, FEED_BUCKET).catch(() => undefined);
}

// ---- Posting ----

export async function sendFeedPost(
  client: SupabaseClient,
  userId: string,
  input: { body: string; replyTo: string | null; photos: PickedPhoto[] },
) {
  const body = input.body.trim();
  const url = firstUrl(body);
  const [paths, link] = await Promise.all([
    Promise.all(input.photos.slice(0, MAX_FEED_PHOTOS).map((p) => uploadPhoto(client, userId, p, FEED_BUCKET))),
    url ? fetchPreview(url) : Promise.resolve(null),
  ]);
  const { error } = await client.from('feed_posts').insert({
    body,
    reply_to: input.replyTo,
    photos: paths,
    link_url: link?.url ?? null,
    link_title: link?.title ?? null,
    link_image: link?.image ?? null,
    link_site: link?.site ?? null,
  });
  if (error) {
    await removePhotoFiles(client, paths, FEED_BUCKET).catch(() => undefined);
    throw new Error(error.message);
  }
}
