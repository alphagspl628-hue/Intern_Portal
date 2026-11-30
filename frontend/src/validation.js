// Lightweight, dependency-free form validation helpers.

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const PHONE_RE = /^[+]?[\d][\d\s\-()]{6,}$/;

export const isBlank = (v) => v === undefined || v === null || String(v).trim() === '';
export const isEmail = (v) => EMAIL_RE.test(String(v || '').trim());
export const isPhone = (v) => PHONE_RE.test(String(v || '').trim());

// Returns true when there are no errors in the object.
export const isValid = (errors) => Object.keys(errors).length === 0;

// Validate a graduation year: a 4-digit year within a sensible window.
export function isGradYear(v) {
  const n = Number(String(v || '').trim());
  if (!Number.isInteger(n)) return false;
  const year = new Date().getFullYear();
  return n >= year - 10 && n <= year + 10;
}

// Format a stored ISO or datetime-local string into YYYY-MM-DDTHH:mm for <input type="datetime-local">.
export function toDateTimeLocal(value) {
  if (!value) return '';
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(String(value))) return value;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
