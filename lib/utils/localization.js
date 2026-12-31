/* @flow */

import { locale } from '../environment';
import { DAY, HOUR, MINUTE, SECOND } from './time';

const MONTH = 30.4375 * DAY;
const YEAR = 365.25 * DAY;

export function formatNumber(number: number): string {
	return number.toLocaleString(locale);
}

// Saved data may lack a valid date, which `Intl` would throw on
const isValid = (...dates: Date[]) => dates.every(date => !Number.isNaN(date.getTime()));
const INVALID = 'Invalid Date';

export function formatDate(date?: Date = new Date()): string {
	if (!isValid(date)) return INVALID;
	return new Intl.DateTimeFormat(locale, { year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
}

export function formatDateTime(date?: Date = new Date()): string {
	if (!isValid(date)) return INVALID;
	const time = new Intl.DateTimeFormat(locale, { hour: 'numeric', minute: '2-digit', second: '2-digit' }).format(date);
	return `${formatDate(date)} ${time}`;
}

// Picks the largest unit that fits, so that e.g. 50 minutes are "1 hour" but 40 minutes are not
function toLargestUnit(ms: number): [number, 'second' | 'minute' | 'hour' | 'day' | 'month' | 'year'] {
	const abs = Math.abs(ms);
	if (abs < 45 * SECOND) return [Math.round(ms / SECOND), 'second'];
	if (abs < 45 * MINUTE) return [Math.round(ms / MINUTE) || Math.sign(ms), 'minute'];
	if (abs < 22 * HOUR) return [Math.round(ms / HOUR) || Math.sign(ms), 'hour'];
	if (abs < 26 * DAY) return [Math.round(ms / DAY) || Math.sign(ms), 'day'];
	if (abs < 320 * DAY) return [Math.round(ms / MONTH) || Math.sign(ms), 'month'];
	return [Math.round(ms / YEAR) || Math.sign(ms), 'year'];
}

export function formatDateDiff(from: Date, to?: Date = new Date()): string {
	if (!isValid(from, to)) return INVALID;
	const [value, unit] = toLargestUnit(to.getTime() - from.getTime());
	// $FlowFixMe[incompatible-type] Flow doesn't know the `unit` style
	return new Intl.NumberFormat(locale, { style: 'unit', unit, unitDisplay: 'long' }).format(Math.abs(value));
}

export function formatRelativeTime(from: Date): string {
	if (!isValid(from)) return INVALID;
	const [value, unit] = toLargestUnit(from.getTime() - Date.now());
	// "now" rather than "in 0 seconds"
	return new Intl.RelativeTimeFormat(locale, { numeric: value ? 'always' : 'auto' }).format(value, unit);
}

// Dates without a time are at midnight in the user's own time zone, unlike with `new Date(string)`
export function parseLocalDate(string: string): Date {
	const match = (/^\s*(\d{4})[-/](\d{1,2})[-/](\d{1,2})\s*$/).exec(string);
	return match ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3])) : new Date(string);
}
