// A day is a whole number: days since 1970-01-01. A moment is seconds since then, UTC.

export const DAY = 86400;
export const day = (iso) => Date.parse(`${iso}T00:00:00Z`) / 1000 / DAY;
export const ymd = (year, month, date) => Date.UTC(year, month - 1, date) / 1000 / DAY;
export const isoDay = (n) => new Date(n * DAY * 1000).toISOString().slice(0, 10);

/** Every time of day as text, so that millions of moments are written quickly. */
const CLOCK = Array.from({ length: DAY }, (_, s) => new Date(s * 1000).toISOString().slice(11, 19));
let lastDay = NaN;
let lastText = '';
/** 2026-01-31 08:15:00, without a zone. */
export function clockText(seconds) {
  const s = Math.floor(seconds);
  const n = Math.floor(s / DAY);
  if (n !== lastDay) { lastDay = n; lastText = isoDay(n); }
  return `${lastText} ${CLOCK[s - n * DAY]}`;
}
/** The same with the zone, for a timestamptz. */
export const isoTime = (seconds) => `${clockText(seconds)}+00`;

/** { year, month: 1-12, date, weekday: 0 = Sunday } */
export function parts(n) {
  const d = new Date(n * DAY * 1000);
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, date: d.getUTCDate(), weekday: d.getUTCDay() };
}

/** First day of the activity. Changing it changes all the data. */
export const START = day('2023-01-01');
export const EARLIEST_AS_OF = day('2023-07-01');

/** Months since January 2023. */
export const monthOf = (n) => { const p = parts(n); return (p.year - 2023) * 12 + p.month - 1; };
export const monthStart = (m) => ymd(2023, m + 1, 1);

const HOURS_BEHIND = { 'America/New_York': 5, 'America/Chicago': 6, 'America/Denver': 7, 'America/Phoenix': 7, 'America/Los_Angeles': 8 };
const sundayFrom = (n) => n + ((7 - parts(n).weekday) % 7);
const summers = new Map();
/** Hours that a zone is behind UTC at midday: summer time runs from the second Sunday of March to the first of November. */
export function hoursBehind(zone, n) {
  const { year } = parts(n);
  if (!summers.has(year)) summers.set(year, [sundayFrom(ymd(year, 3, 8)), sundayFrom(ymd(year, 11, 1))]);
  const [from, to] = summers.get(year);
  return HOURS_BEHIND[zone] - (zone !== 'America/Phoenix' && n >= from && n < to ? 1 : 0);
}

/**
 * The last moment of the data. A date means the end of that day in every shop,
 * which is 08:00 UTC on the next one. Without a date it is now.
 */
export function asOfMoment(text, now = Date.now()) {
  if (!text) return Math.floor(now / 1000);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text) || Number.isNaN(day(text)) || isoDay(day(text)) !== text) throw new Error('--as-of must be a date, YYYY-MM-DD');
  if (day(text) < EARLIEST_AS_OF) throw new Error(`--as-of must be ${isoDay(EARLIEST_AS_OF)} or later`);
  if (day(text) * DAY > now / 1000) throw new Error('--as-of cannot be in the future');
  return (day(text) + 1) * DAY + 8 * 3600;
}

/** The next moment after `now` at which a UTC clock shows `time` (HH:MM). */
export function nextRun(time, now) {
  const [hours, minutes] = time.split(':').map(Number);
  const today = Math.floor(now / DAY) * DAY + hours * 3600 + minutes * 60;
  return today > now ? today : today + DAY;
}
