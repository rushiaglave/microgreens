// Periods for the Finance page. Dates are 'YYYY-MM-DD' calendar days in India (Asia/Kolkata).
// Weeks start on Monday. Years are financial years, 1 April to 31 March.

export type PeriodType = 'day' | 'week' | 'month' | 'year' | 'custom';
export type Bucket = 'day' | 'week' | 'month';

export interface Period {
  type: PeriodType;
  from: string;
  to: string; // the last day counted: today, if the period hasn't ended yet
  end: string; // the last day of the whole period
  bucket: Bucket; // chart bars
  label: string;
  prevFrom: string;
  prevTo: string;
  prevLabel: string;
}

const DAY_MS = 86_400_000;

const toUtc = (d: string) => {
  const [y, m, day] = d.split('-').map(Number);
  return Date.UTC(y, m - 1, day);
};
const fromUtc = (ms: number) => new Date(ms).toISOString().slice(0, 10);

export const addDays = (d: string, n: number) => fromUtc(toUtc(d) + n * DAY_MS);
export const daysBetween = (from: string, to: string) => Math.round((toUtc(to) - toUtc(from)) / DAY_MS) + 1;
export const isDate = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d) && fromUtc(toUtc(d)) === d;

const parts = (d: string) => d.split('-').map(Number) as [number, number, number];
const ymd = (y: number, m: number, day: number) => fromUtc(Date.UTC(y, m - 1, day));
/** Adds months, keeping the day inside the month: 31 Jan + 1 month = 28/29 Feb. */
export function addMonths(d: string, n: number): string {
  const [y, m, day] = parts(d);
  const first = new Date(Date.UTC(y, m - 1 + n, 1));
  const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  return ymd(first.getUTCFullYear(), first.getUTCMonth() + 1, Math.min(day, last));
}

export function todayInIndia(now = new Date()): string {
  // en-CA formats as YYYY-MM-DD.
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}

export const weekStart = (d: string) => addDays(d, -((new Date(toUtc(d)).getUTCDay() + 6) % 7));
export const monthStart = (d: string) => d.slice(0, 8) + '01';
export const monthEnd = (d: string) => addDays(addMonths(monthStart(d), 1), -1);
export function yearStart(d: string): string {
  const [y, m] = parts(d);
  return ymd(m >= 4 ? y : y - 1, 4, 1);
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** "30 Dec 2026" */
export function formatDay(d: string, withYear = true): string {
  const [y, m, day] = parts(d);
  return `${day} ${MONTHS[m - 1]}${withYear ? ` ${y}` : ''}`;
}
export const formatWeekday = (d: string) => WEEKDAYS[new Date(toUtc(d)).getUTCDay()];
export const formatMonth = (d: string) => `${MONTHS[parts(d)[1] - 1]} ${parts(d)[0]}`;
const fyLabel = (start: string) => {
  const y = parts(start)[0];
  return `FY ${y}–${String((y + 1) % 100).padStart(2, '0')}`;
};
const rangeLabel = (from: string, to: string) =>
  from === to ? formatDay(from) : `${formatDay(from, from.slice(0, 4) !== to.slice(0, 4))} – ${formatDay(to)}`;

export function bucketFor(days: number): Bucket {
  if (days <= 62) return 'day';
  if (days <= 190) return 'week';
  return 'month';
}

/**
 * The period that contains `anchor`. A period that hasn't ended yet stops at today,
 * and is compared with the same number of days at the start of the period before.
 */
export function periodFor(type: PeriodType, anchor: string, today: string, customTo?: string): Period {
  let from: string;
  let end: string;
  let prevFrom: string;
  let label: string;
  switch (type) {
    case 'day':
      from = end = anchor;
      prevFrom = addDays(anchor, -1);
      label = `${formatWeekday(anchor)}, ${formatDay(anchor)}`;
      break;
    case 'week':
      from = weekStart(anchor);
      end = addDays(from, 6);
      prevFrom = addDays(from, -7);
      label = `Week of ${formatDay(from)}`;
      break;
    case 'month':
      from = monthStart(anchor);
      end = monthEnd(anchor);
      prevFrom = addMonths(from, -1);
      label = formatMonth(from);
      break;
    case 'year':
      from = yearStart(anchor);
      end = addDays(addMonths(from, 12), -1);
      prevFrom = addMonths(from, -12);
      label = fyLabel(from);
      break;
    default: {
      from = anchor;
      end = customTo && customTo >= anchor ? customTo : anchor;
      const days = daysBetween(from, end);
      prevFrom = addDays(from, -days);
      label = rangeLabel(from, end);
    }
  }
  const to = end > today && from <= today ? today : end;
  const counted = daysBetween(from, to);
  const prevPeriodEnd = addDays(from, -1);
  let prevTo = addDays(prevFrom, counted - 1);
  if (prevTo > prevPeriodEnd) prevTo = prevPeriodEnd;
  const bucket: Bucket = type === 'year' ? 'month' : type === 'custom' ? bucketFor(counted) : 'day';
  const prevLabel = type === 'day' ? 'the day before'
    : to < end ? `the same days of the ${type === 'year' ? 'year' : type === 'custom' ? 'period' : type} before`
    : `the ${type === 'custom' ? 'period' : type} before`;
  return { type, from, to, end, bucket, label, prevFrom, prevTo, prevLabel };
}

/** Moves the anchor one period back (−1) or forward (+1). */
export function shiftAnchor(type: PeriodType, anchor: string, step: number): string {
  switch (type) {
    case 'day': return addDays(anchor, step);
    case 'week': return addDays(anchor, 7 * step);
    case 'month': return addMonths(monthStart(anchor), step);
    case 'year': return addMonths(yearStart(anchor), 12 * step);
    default: return anchor;
  }
}

/** Chart label for a bar. */
export function bucketLabel(bucket: Bucket, start: string): string {
  if (bucket === 'month') return MONTHS[parts(start)[1] - 1];
  if (bucket === 'week') return formatDay(start, false);
  return String(parts(start)[2]);
}
