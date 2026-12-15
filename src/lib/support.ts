// Where members write when something is wrong. Apple requires a working support contact.
// TODO: confirm the real address with Coach Cher before the App Store submission.
export const SUPPORT_EMAIL = 'support@habitsetters.app';
export const supportUrl = (subject = 'HabitSetters help') => `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(subject)}`;
