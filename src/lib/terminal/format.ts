import { TEXT } from './terminal.config.ts';

const MINUTE = 60;
const HOUR = 3600;
const SHORT_FROM = 10_000;
const whole = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
const short = new Intl.NumberFormat('en-US', { notation: 'compact', maximumSignificantDigits: 3 });
const measure = new Intl.NumberFormat('en-US', { maximumSignificantDigits: 3 });

/** The time of a run: '12.34 s', or '1:02.34' from a minute on. */
export function runTime(seconds: number): string {
  if (!Number.isFinite(seconds)) return '-';
  const hundredths = Math.round(seconds * 100);
  if (hundredths < MINUTE * 100) return `${(hundredths / 100).toFixed(2)} s`;
  const rest = ((hundredths % (MINUTE * 100)) / 100).toFixed(2).padStart(5, '0');
  return `${Math.floor(hundredths / (MINUTE * 100))}:${rest}`;
}

function twoDigits(part: number): string {
  return String(part).padStart(2, '0');
}

/** Time on the clock: '0:42' or '1:02:03'. */
export function clock(seconds: number): string {
  const total = Math.max(Math.floor(seconds), 0);
  const minutes = Math.floor(total / MINUTE);
  const end = twoDigits(total % MINUTE);
  return total < HOUR ? `${minutes}:${end}` : `${Math.floor(total / HOUR)}:${twoDigits(minutes % MINUTE)}:${end}`;
}

export function count(value: number): string {
  return whole.format(value);
}

/** Large numbers in few letters, like '4.21M'. */
export function shortCount(value: number): string {
  return Math.abs(value) < SHORT_FROM ? whole.format(value) : short.format(value);
}

export function amount(value: number): string {
  return measure.format(value);
}

/** Never says 0% or 100% when that is only nearly so. */
export function percent(part: number): string {
  const rounded = Math.round(part * 100);
  if (rounded === 100 && part < 1) return '99%';
  if (rounded === 0 && part > 0) return '1%';
  return `${rounded}%`;
}

export function works(part: number | null): string {
  return part === null ? TEXT.notMeasured : percent(part);
}

/** How often something works, and whether a person must hit single ticks exactly for it. */
export function worksExactly(part: number | null, exact: number): string {
  return exact === 0 ? works(part) : `${works(part)}, ${plural(exact, TEXT.exactTick)}`;
}

export function plural(value: number, one: string, many = `${one}s`): string {
  return `${count(value)} ${value === 1 ? one : many}`;
}
