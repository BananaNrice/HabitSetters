import assert from 'node:assert/strict';
import { test } from 'node:test';

import { COACH_PEER, inboxTime, isMine, isUnread, isValidPeer, layoutMessages, mergeMessages, seenMessageId, threadKey, usesCoachTable, type ChatMessage } from '../src/lib/chat-logic';

const MEMBER = '00000000-0000-0000-0000-00000000000a';
const OTHER = '00000000-0000-0000-0000-00000000000b';
const COACH = '00000000-0000-0000-0000-00000000000c';

test('both people agree on one chat, in either view', () => {
  // The coach's chat with a member, seen by the coach and by the member, is the same thread.
  assert.equal(threadKey(COACH, MEMBER, true), threadKey(MEMBER, COACH_PEER, false));
  // Two members get the same key whoever opens it.
  assert.equal(threadKey(MEMBER, OTHER, false), threadKey(OTHER, MEMBER, false));
  assert.equal(threadKey(MEMBER, OTHER, false), `m:${MEMBER}:${OTHER}`);
  assert.equal(usesCoachTable(MEMBER, true), true);
  assert.equal(usesCoachTable(COACH_PEER, false), true);
  assert.equal(usesCoachTable(OTHER, false), false);
});

test('whose side a bubble goes on', () => {
  assert.equal(isMine({ senderId: MEMBER }, MEMBER, COACH_PEER, false), true);
  assert.equal(isMine({ senderId: COACH }, MEMBER, COACH_PEER, false), false);
  // Any coach's reply shows on the coach side.
  assert.equal(isMine({ senderId: 'another-coach' }, COACH, MEMBER, true), true);
  assert.equal(isMine({ senderId: MEMBER }, COACH, MEMBER, true), false);
});

const msg = (id: string, senderId: string, createdAt: string, status?: ChatMessage['status']): ChatMessage => ({ id, senderId, body: id, createdAt, status });

test('messages group into runs and get a day line', () => {
  const newestFirst = [
    msg('4', MEMBER, '2026-12-16T15:20:00'),
    msg('3', MEMBER, '2026-12-16T15:18:00'),
    msg('2', OTHER, '2026-12-16T15:00:00'),
    msg('1', OTHER, '2026-12-15T09:00:00'),
  ];
  const shown = layoutMessages(newestFirst, (m) => m.senderId === MEMBER);
  const byId = Object.fromEntries(shown.map((s) => [s.id, s]));
  assert.equal(byId['4'].endOfRun, true);
  assert.equal(byId['3'].endOfRun, false);
  assert.equal(byId['3'].startOfRun, true);
  assert.equal(byId['2'].newDay, true);
  assert.equal(byId['1'].newDay, true);
  assert.equal(byId['4'].newDay, false);
});

test('Seen shows on my newest message once the other person has read it', () => {
  const shown = layoutMessages([msg('2', MEMBER, '2026-12-16T15:20:00'), msg('1', OTHER, '2026-12-16T15:00:00')], (m) => m.senderId === MEMBER);
  assert.equal(seenMessageId(shown, '2026-12-16T15:21:00'), '2');
  assert.equal(seenMessageId(shown, '2026-12-16T15:19:00'), null);
  assert.equal(seenMessageId(shown, null), null);
});

test('unread only when the other person wrote after I last read', () => {
  assert.equal(isUnread({ at: '2026-12-16T15:00:00Z', fromMe: true }, undefined), false);
  assert.equal(isUnread({ at: '2026-12-16T15:00:00Z', fromMe: false }, undefined), true);
  assert.equal(isUnread({ at: '2026-12-16T15:00:00Z', fromMe: false }, '2026-12-16T15:01:00Z'), false);
  assert.equal(isUnread({ at: '2026-12-16T15:02:00Z', fromMe: false }, '2026-12-16T15:01:00Z'), true);
});

test('sending messages merge in without doubles, newest first', () => {
  const server = [msg('s1', MEMBER, '2026-12-16T15:00:00')];
  const pending = [msg('local-1', MEMBER, '2026-12-16T15:05:00', 'sending'), msg('s1', MEMBER, '2026-12-16T15:00:00')];
  assert.deepEqual(mergeMessages(server, pending).map((m) => m.id), ['local-1', 's1']);
});

test('inbox times read like a messaging app', () => {
  const now = new Date('2026-12-16T18:00:00');
  assert.match(inboxTime('2026-12-16T09:41:00', now), /9:41/);
  assert.equal(inboxTime('2026-12-15T09:41:00', now), 'Yesterday');
  assert.equal(inboxTime('2026-12-12T09:41:00', now), 'Sat');
  assert.equal(inboxTime('2026-11-02T09:41:00', now), 'Nov 2');
});

test('only a user id or the coach can be a chat', () => {
  assert.equal(isValidPeer(MEMBER), true);
  assert.equal(isValidPeer(COACH_PEER), true);
  assert.equal(isValidPeer(`${MEMBER},recipient_id.neq.x`), false);
  assert.equal(isValidPeer(''), false);
});

test('attachments: only the file types and sizes the database takes', async () => {
  const { checkChatFile, cleanFileName, fileSizeText, messagePreview, attachmentFromRow, MAX_CHAT_FILE_BYTES } = await import('../src/lib/chat-logic');
  assert.deepEqual(checkChatFile('Plan.PDF', 2000), { ext: 'pdf', type: 'application/pdf' });
  assert.equal((checkChatFile('notes.docx', 10) as { type: string }).type, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
  assert.ok('error' in checkChatFile('virus.exe', 10));
  assert.ok('error' in checkChatFile('no-extension', 10));
  assert.ok('error' in checkChatFile('big.pdf', MAX_CHAT_FILE_BYTES + 1));
  assert.ok('error' in checkChatFile('empty.pdf', 0));
  assert.ok(!('error' in checkChatFile('exact.pdf', MAX_CHAT_FILE_BYTES)));

  assert.equal(cleanFileName('folder/sub/Report.pdf'), 'Report.pdf');
  assert.equal(cleanFileName(''), 'File');
  const long = cleanFileName(`${'a'.repeat(300)}.pdf`);
  assert.equal(long.length, 200);
  assert.ok(long.endsWith('.pdf'));

  assert.equal(fileSizeText(500), '1 KB');
  assert.equal(fileSizeText(240 * 1024), '240 KB');
  assert.equal(fileSizeText(3.4 * 1024 * 1024), '3.4 MB');

  assert.equal(messagePreview('hi', 'photo'), 'hi');
  assert.equal(messagePreview('', 'photo'), 'Sent a photo');
  assert.equal(messagePreview('  ', 'file'), 'Sent a file');

  assert.equal(attachmentFromRow({ attachment_path: null }), undefined);
  assert.equal(attachmentFromRow({ attachment_path: 'x/y.exe', attachment_kind: 'virus' }), undefined);
  assert.deepEqual(attachmentFromRow({ attachment_path: 'u/abc.jpg', attachment_kind: 'photo', attachment_name: 'Photo.jpg', attachment_type: 'image/jpeg', attachment_size: 10 }), {
    path: 'u/abc.jpg', kind: 'photo', name: 'Photo.jpg', type: 'image/jpeg', size: 10,
  });
});
