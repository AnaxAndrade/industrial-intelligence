export const MIN = 60_000;
export const HOUR = 3_600_000;
export const DAY = 86_400_000;

const pad = (n: number) => String(n).padStart(2, '0');

export function dateKey(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
export function monthKey(ms: number): string {
  return dateKey(ms).slice(0, 7);
}
/** Local midnight of a date key */
export function parseDateKey(key: string): number {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d).getTime();
}
export function addDays(key: string, n: number): string {
  const [y, m, d] = key.split('-').map(Number);
  return dateKey(new Date(y, m - 1, d + n).getTime());
}
export function dayOfWeek(key: string): number {
  return new Date(parseDateKey(key)).getDay();
}
export function daysInMonth(month: string): string[] {
  const [y, m] = month.split('-').map(Number);
  const n = new Date(y, m, 0).getDate();
  return Array.from({ length: n }, (_, i) => `${month}-${pad(i + 1)}`);
}
export function addMonths(month: string, n: number): string {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(y, m - 1 + n, 1);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
}
export function dateRange(from: string, to: string): string[] {
  const out: string[] = [];
  for (let k = from; k <= to; k = addDays(k, 1)) out.push(k);
  return out;
}

// US market: 12-hour clock everywhere
const hour12 = (h: number) => h % 12 || 12;
const meridiem = (h: number) => (h % 24 < 12 ? 'AM' : 'PM');

export const fmtTime = (ms: number) => {
  const d = new Date(ms);
  return `${hour12(d.getHours())}:${pad(d.getMinutes())} ${meridiem(d.getHours())}`;
};
export const fmtTimeSec = (ms: number) => {
  const d = new Date(ms);
  return `${hour12(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())} ${meridiem(d.getHours())}`;
};
/** Whole hour of the day (0–24) for axes and ranges, e.g. 14 → "2 PM" */
export const fmtHour = (h: number) => `${hour12(h)} ${meridiem(h)}`;

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTHS_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const DOW_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export function fmtDate(msOrKey: number | string, opts: { weekday?: boolean; year?: boolean } = {}): string {
  const ms = typeof msOrKey === 'string' ? parseDateKey(msOrKey) : msOrKey;
  const d = new Date(ms);
  const base = `${MONTHS[d.getMonth()]} ${d.getDate()}`;
  return `${opts.weekday ? DOW[d.getDay()] + ', ' : ''}${base}${opts.year ? ', ' + d.getFullYear() : ''}`;
}
export function fmtDateLong(key: string): string {
  const d = new Date(parseDateKey(key));
  return `${DOW_LONG[d.getDay()]}, ${MONTHS_LONG[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
}
export function fmtMonth(month: string, short = false): string {
  const [y, m] = month.split('-').map(Number);
  return short ? `${MONTHS[m - 1]} ${y}` : `${MONTHS_LONG[m - 1]} ${y}`;
}
export const fmtDateTime = (ms: number) => `${fmtDate(ms)} · ${fmtTimeSec(ms)}`;

export function fmtDuration(sec: number): string {
  sec = Math.max(0, Math.round(sec));
  if (sec < 60) return `${sec}s`;
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  if (h > 0) return `${h}h ${m}m`;
  return s ? `${m}m ${s}s` : `${m}m`;
}
export function fmtMinutes(min: number): string {
  if (min < 60) return `${Math.round(min)} min`;
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  return m ? `${h}h ${m}m` : `${h}h`;
}
export function fmtRelative(ms: number, now: number): string {
  const s = Math.max(0, Math.round((now - ms) / 1000));
  if (s < 5) return 'just now';
  if (s < 60) return `${s}s ago`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}
