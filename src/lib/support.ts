// Where members write when something is wrong. Apple requires a working support contact.
export const SUPPORT_EMAIL = 'support@habitsetters.com';
export const supportUrl = (subject = 'HabitSetters help') => `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(subject)}`;
