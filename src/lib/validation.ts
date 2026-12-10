export const MINIMUM_AGE = 18;

/** Formats typed digits as "MM / DD / YYYY". */
export function formatDob(input: string): string {
  const d = input.replace(/\D/g, '').slice(0, 8);
  if (d.length > 4) return `${d.slice(0, 2)} / ${d.slice(2, 4)} / ${d.slice(4)}`;
  if (d.length > 2) return `${d.slice(0, 2)} / ${d.slice(2)}`;
  return d;
}

export function checkName(v: string): string {
  return v.trim().length >= 2 ? '' : 'Please enter at least 2 letters';
}

export function checkEmail(v: string): string {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim()) ? '' : 'Enter an email like name@example.com';
}

export function checkDob(v: string, now: Date = new Date()): string {
  const m = v.match(/^(\d{2}) \/ (\d{2}) \/ (\d{4})$/);
  if (!m) return 'Use MM / DD / YYYY';
  const [month, day, year] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(year, month - 1, day);
  if (month < 1 || month > 12 || date.getMonth() !== month - 1 || date.getDate() !== day) {
    return 'That date doesn’t exist';
  }
  if (year < 1900 || date > now) return 'Check the year';
  let age = now.getFullYear() - year;
  const beforeBirthday =
    now.getMonth() < month - 1 || (now.getMonth() === month - 1 && now.getDate() < day);
  if (beforeBirthday) age -= 1;
  return age < MINIMUM_AGE ? 'Sorry, HABITSETTERS is for adults 18 and over' : '';
}

export function checkPassword(v: string): string {
  if (v.length < 8) return 'Use at least 8 characters';
  if (!/[A-Za-z]/.test(v) || !/\d/.test(v)) return 'Add at least one letter and one number';
  return '';
}

/** "MM / DD / YYYY" to "YYYY-MM-DD". Call only after checkDob passes. */
export function dobToIso(v: string): string {
  const [month, day, year] = v.split(' / ');
  return `${year}-${month}-${day}`;
}

/** 0 to 4, used for the password bars. */
export function passwordStrength(v: string): number {
  if (!v) return 0;
  return [v.length >= 8, /[a-z]/.test(v) && /[A-Z]/.test(v), /\d/.test(v), /[^A-Za-z0-9]/.test(v) || v.length >= 12].filter(Boolean).length;
}

export const strengthName = (score: number) => ['Too short', 'Weak', 'Fair', 'Good', 'Strong'][score];
