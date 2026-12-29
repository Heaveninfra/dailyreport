export const BOOTSTRAPPED_ADMIN_EMAIL = 'azzaro.heaveninfra@gmail.com';
export const STAFF_EMAIL_DOMAIN = 'siteledger.app';

export const DEFAULT_FLOOR_OPTIONS = [
  'Basement',
  'Ground Floor',
  '1st',
  '2nd',
  '3rd',
  '4th',
  '5th',
  '6th',
  '7th',
  '8th',
  '9th',
  '10th',
  '11th',
  '12th',
  'Terrace',
  'All / General',
];

export const DEFAULT_WORK_TYPES = [
  'Cleaning',
  'Chipping',
  'Shuttering',
  'Steel',
  'Masonry',
  'Plaster',
  'Concrete',
  'Waterproofing',
  'Excavation',
  'Bar Bending',
  'Scaffolding',
  'Housekeeping',
  'Advance / Payment Only',
  'Other',
];

export const DEFAULT_BLOCK_OPTIONS = ['A', 'B', 'C', 'D', 'E', 'Common'];

export const TRADE_OPTIONS = [
  'General Labour',
  'Cleaning',
  'Shuttering',
  'Steel / Bar Bending',
  'Masonry / Plaster',
  'Chipping / Breaking',
  'RCC / Concrete',
  'Waterproofing',
  'Electrical / Plumbing Helper',
  'Other',
];

export function emailToKey(email: string): string {
  return email.trim().toLowerCase().replace(/[^a-z0-9]/g, '_');
}

export function normalizeLoginId(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '_')
    .replace(/[^a-z0-9._-]/g, '')
    .slice(0, 60);
}

export function loginIdToEmail(loginIdOrEmail: string): string {
  const trimmed = loginIdOrEmail.trim().toLowerCase();
  if (trimmed.includes('@')) {
    return trimmed;
  }
  const cleanId = normalizeLoginId(trimmed);
  return cleanId ? `${cleanId}@${STAFF_EMAIL_DOMAIN}` : '';
}

export function generateStrongPassword(length = 10): string {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnpqrstuvwxyz';
  const digits = '23456789';
  const symbols = '@#$&!';
  const all = upper + lower + digits + symbols;

  const getIndex = (max: number): number => {
    const arr = new Uint32Array(1);
    crypto.getRandomValues(arr);
    return arr[0] % max;
  };

  const chars = [
    upper[getIndex(upper.length)],
    lower[getIndex(lower.length)],
    digits[getIndex(digits.length)],
    symbols[getIndex(symbols.length)],
  ];
  for (let i = chars.length; i < length; i++) {
    chars.push(all[getIndex(all.length)]);
  }
  for (let i = chars.length - 1; i > 0; i--) {
    const j = getIndex(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
}

export function slugifyId(text: string): string {
  const cleaned = text
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);
  return cleaned || 'item';
}

export function makeSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  const ts = Date.now().toString(36);
  return `${prefix}_${ts}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '_');
}

export function formatINR(amount: number): string {
  const rounded = Math.round(amount * 100) / 100;
  return new Intl.NumberFormat('en-IN', {
    maximumFractionDigits: rounded % 1 === 0 ? 0 : 2,
    minimumFractionDigits: 0,
  }).format(rounded);
}

export function formatRupees(amount: number): string {
  const isNeg = amount < 0;
  const formatted = formatINR(Math.abs(amount));
  return `${isNeg ? '-' : ''}₹${formatted}`;
}

export function formatDays(val: number): string {
  if (!val) return '';
  return Number.isInteger(val) ? `${val.toFixed(1)}` : `${val.toFixed(2).replace(/0$/, '')}`;
}

export function formatDaysTotal(val: number): string {
  return val.toFixed(2);
}

export function formatDisplayDate(isoDate: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return isoDate;
  const [y, m, d] = isoDate.split('-');
  return `${d}-${m}-${y}`;
}

export function formatMonthLabel(monthKey: string): string {
  if (!/^\d{4}-\d{2}$/.test(monthKey)) return monthKey;
  const [y, m] = monthKey.split('-');
  const names = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const idx = Math.max(0, Math.min(11, parseInt(m, 10) - 1));
  return `${names[idx]}-${y.slice(2)}`;
}

export function todayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function currentMonthKey(): string {
  return todayIsoDate().slice(0, 7);
}
