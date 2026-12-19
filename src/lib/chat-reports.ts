// Reports from private chats between members (see 20261221000000_chat_reports.sql).
// The coach can't read these chats, so a report carries a copy of the reported messages, which the
// member who reports chooses to share. The coach is not told who reported.
import type { SupabaseClient } from '@supabase/supabase-js';

export type ReportedMessage = { id: string; body: string; at: string };

export type ChatReport = {
  id: string;
  memberId: string;
  memberName: string;
  memberRemoved: boolean;
  messages: ReportedMessage[];
  reason: string;
  createdAt: string;
};

/** How many of their latest messages go with a report made from the chat's menu. */
export const REPORTED_LATEST = 5;

/** Reports one message, or with no message id the member's latest messages to you. */
export async function reportChat(client: SupabaseClient, memberId: string, messageId: string | null = null, reason = '') {
  const { error } = await client.rpc('report_member_chat', { target: memberId, message: messageId, reason: reason.slice(0, 300) });
  if (error) throw new Error(error.message);
}

/** Coach only: open chat reports, newest first. */
export async function loadChatReports(client: SupabaseClient): Promise<ChatReport[]> {
  const { data, error } = await client.rpc('load_chat_reports');
  if (error) throw new Error(error.message);
  type Row = { id: string; reported_id: string; reported_name: string; reported_removed: boolean; messages: ReportedMessage[] | null; reason: string; created_at: string };
  return ((data ?? []) as Row[]).map((r) => ({
    id: r.id,
    memberId: r.reported_id,
    memberName: r.reported_name,
    memberRemoved: r.reported_removed,
    messages: r.messages ?? [],
    reason: r.reason,
    createdAt: r.created_at,
  }));
}

/** Coach only: deletes the reported messages for both members and closes the report. */
export async function removeReportedMessages(client: SupabaseClient, reportId: string) {
  const { error } = await client.rpc('remove_reported_messages', { report: reportId });
  if (error) throw new Error(error.message);
}

/** Coach only: closes the report and leaves the messages. */
export async function dismissChatReport(client: SupabaseClient, reportId: string) {
  const { error } = await client.rpc('dismiss_chat_report', { report: reportId });
  if (error) throw new Error(error.message);
}
