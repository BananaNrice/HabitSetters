// Remembers, on this phone, when the member last opened Announcements, so the bell can show a "new" dot.
const key = (userId: string) => `announcements-seen:${userId}`;

export const readSeen = (userId: string): string | null => localStorage.getItem(key(userId));
export const markSeen = (userId: string, iso: string) => localStorage.setItem(key(userId), iso);

/** True when the newest announcement came after the member last looked. */
export const hasNewAnnouncement = (latest: string | null, seen: string | null) =>
  Boolean(latest) && (!seen || new Date(latest as string).getTime() > new Date(seen).getTime());
