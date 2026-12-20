// Pure helpers for one-to-one chats, kept apart from Supabase so they can be tested.
//
// Every conversation has one key both people agree on, whichever view they use:
//   c:<member id>               a member's chat with the coach (direct_messages)
//   m:<smaller id>:<larger id>  a chat between two members (member_messages)
// A coach always talks to members through the c: threads, in the admin view and in the member view,
// so a message never shows up as two different chats.

/** The other person in a chat as the route names them: a user id, or 'coach' for a member's coach chat. */
export type Peer = string;
export const COACH_PEER = 'coach';

export function threadKey(me: string, peer: Peer, iAmCoach: boolean): string {
  if (iAmCoach) return `c:${peer.toLowerCase()}`;
  if (peer === COACH_PEER) return `c:${me.toLowerCase()}`;
  const [a, b] = [me.toLowerCase(), peer.toLowerCase()].sort();
  return `m:${a}:${b}`;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** A route peer is a user id, or 'coach' for a member's coach chat. Anything else is refused. */
export const isValidPeer = (peer: string) => peer === COACH_PEER || UUID.test(peer);

/** Which table a chat lives in. */
export const usesCoachTable = (peer: Peer, iAmCoach: boolean) => iAmCoach || peer === COACH_PEER;

/** A photo or file sent with a message. Stored in the private "chat" bucket. */
export type ChatAttachment = {
  /** The storage path, "<sender id>/<random>.<ext>". Empty while the file is still on this phone. */
  path: string;
  kind: 'photo' | 'file';
  name: string;
  type: string;
  size: number;
  /** The file on this phone, while it is still being sent. */
  localUri?: string;
};

export type ChatMessage = {
  id: string;
  senderId: string;
  body: string;
  createdAt: string;
  attachment?: ChatAttachment;
  /** Set while a message is on its way, or when it failed to send. */
  status?: 'sending' | 'failed';
};

// ---- Attachments ----

/** The largest photo or file a chat takes, the same as the storage bucket's limit. */
export const MAX_CHAT_FILE_BYTES = 10 * 1024 * 1024;

/** The files a chat takes, by extension, besides photos (always sent as JPEG). */
export const CHAT_FILE_TYPES: Record<string, string> = {
  pdf: 'application/pdf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ppt: 'application/vnd.ms-powerpoint',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  txt: 'text/plain',
  csv: 'text/csv',
  rtf: 'application/rtf',
};

const extensionOf = (name: string) => (name.includes('.') ? name.split('.').pop()!.toLowerCase() : '');

/**
 * Checks a file chosen to send. Returns its extension and type, or the reason it can't be sent.
 * The type is decided by the extension, so the database's own check always agrees with it.
 */
export function checkChatFile(name: string, size: number | undefined): { ext: string; type: string } | { error: string } {
  const ext = extensionOf(name);
  const type = CHAT_FILE_TYPES[ext];
  if (!type) return { error: 'You can send PDFs, Word, Excel, PowerPoint, text and CSV files.' };
  if (size !== undefined && size > MAX_CHAT_FILE_BYTES) return { error: 'That file is over 10 MB. Please choose a smaller file.' };
  if (size !== undefined && size < 1) return { error: 'That file is empty.' };
  return { ext, type };
}

/** A file name that is safe to show and store: no folders, at most 200 characters, extension kept. */
export function cleanFileName(name: string): string {
  const base = (name.split(/[\\/]/).pop() ?? '').replace(/[\u0000-\u001f]/g, '').trim();
  if (!base) return 'File';
  if (base.length <= 200) return base;
  const ext = extensionOf(base);
  return ext ? `${base.slice(0, 199 - ext.length)}.${ext}` : base.slice(0, 200);
}

/** "240 KB", "3.4 MB". */
export function fileSizeText(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** The words shown for a message in the chat list when it has no text of its own. Matches chat_preview() in the database. */
export function messagePreview(body: string, kind: string | null | undefined): string {
  if (body.trim()) return body;
  if (kind === 'photo') return 'Sent a photo';
  if (kind === 'file') return 'Sent a file';
  return body;
}

type AttachmentRow = {
  attachment_path?: string | null;
  attachment_kind?: string | null;
  attachment_name?: string | null;
  attachment_type?: string | null;
  attachment_size?: number | null;
};

/** The attachment of a message row from the database, if it has one. */
export function attachmentFromRow(row: AttachmentRow): ChatAttachment | undefined {
  if (!row.attachment_path || (row.attachment_kind !== 'photo' && row.attachment_kind !== 'file')) return undefined;
  return {
    path: row.attachment_path,
    kind: row.attachment_kind,
    name: row.attachment_name ?? 'File',
    type: row.attachment_type ?? '',
    size: row.attachment_size ?? 0,
  };
}

/**
 * True when the message shows on the signed-in person's side. On the coach side every coach's
 * message counts as "ours", so a second coach's replies never look like the member's.
 */
export function isMine(message: { senderId: string }, me: string, peer: Peer, iAmCoach: boolean) {
  return iAmCoach ? message.senderId !== peer : message.senderId === me;
}

export type InboxRow = {
  peer: Peer;
  name: string;
  isCoach: boolean;
  last: string;
  lastAt: string;
  lastFromMe: boolean;
  unread: boolean;
};

/** Unread when the last message came from the other person after the time this person last read the chat. */
export function isUnread(last: { at: string; fromMe: boolean }, readAt: string | undefined) {
  if (last.fromMe) return false;
  return !readAt || new Date(last.at).getTime() > new Date(readAt).getTime();
}

const sameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString();

/** "9:41 AM" today, "Yesterday", the weekday within a week, then "Dec 3". For the inbox. */
export function inboxTime(iso: string, now = new Date()) {
  const d = new Date(iso);
  if (sameDay(d, now)) return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (sameDay(d, yesterday)) return 'Yesterday';
  const days = (now.getTime() - d.getTime()) / 86_400_000;
  if (days < 7) return d.toLocaleDateString('en-US', { weekday: 'short' });
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

/** The day line between messages: "Today", "Yesterday", "Monday, Dec 14". */
export function dayLine(iso: string, now = new Date()) {
  const d = new Date(iso);
  if (sameDay(d, now)) return 'Today';
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (sameDay(d, yesterday)) return 'Yesterday';
  return d.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' });
}

export const clockTime = (iso: string) => new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });

const GROUP_GAP = 5 * 60_000;

export type Shown = ChatMessage & {
  mine: boolean;
  /** Draw the day line above this message. */
  newDay: boolean;
  /** The last message of a run from the same person, so it gets the time underneath and the tail. */
  endOfRun: boolean;
  /** The first message of a run, so it gets a little more space above. */
  startOfRun: boolean;
};

/**
 * Lays out messages, given newest first (the order an inverted list wants).
 * Messages from the same person within five minutes form a run, like most chat apps.
 */
export function layoutMessages(newestFirst: ChatMessage[], mineOf: (m: ChatMessage) => boolean): Shown[] {
  return newestFirst.map((m, i) => {
    const newer = newestFirst[i - 1];
    const older = newestFirst[i + 1];
    const mine = mineOf(m);
    const t = new Date(m.createdAt);
    const joinsNewer = Boolean(newer && mineOf(newer) === mine && new Date(newer.createdAt).getTime() - t.getTime() < GROUP_GAP && sameDay(new Date(newer.createdAt), t));
    const joinsOlder = Boolean(older && mineOf(older) === mine && t.getTime() - new Date(older.createdAt).getTime() < GROUP_GAP && sameDay(new Date(older.createdAt), t));
    return {
      ...m,
      mine,
      newDay: !older || !sameDay(new Date(older.createdAt), t),
      endOfRun: !joinsNewer,
      startOfRun: !joinsOlder,
    };
  });
}

/** The id of the newest message of mine that the other person has read, for the "Seen" line. */
export function seenMessageId(shown: Shown[], peerReadAt: string | null): string | null {
  const newestMine = shown.find((m) => m.mine && !m.status);
  if (!newestMine || !peerReadAt) return null;
  return new Date(peerReadAt).getTime() >= new Date(newestMine.createdAt).getTime() ? newestMine.id : null;
}

/** Puts messages from the server together with ones still sending, newest first, without doubles. */
export function mergeMessages(server: ChatMessage[], pending: ChatMessage[]): ChatMessage[] {
  const ids = new Set(server.map((m) => m.id));
  const waiting = pending.filter((m) => !ids.has(m.id));
  return [...waiting, ...server].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}
