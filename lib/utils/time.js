/* @flow */

export const SECOND = 1000;
export const MINUTE = 60 * SECOND;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;
export const WEEK = 7 * DAY;

export function fromSecondsToTime(timeInSeconds: number): string {
	const seconds = timeInSeconds % 60;
	const minutes = Math.floor(timeInSeconds / 60) % 60;
	const hours = Math.floor(timeInSeconds / 3600);

	const time = [minutes, seconds];
	if (hours > 0) {
		time.unshift(hours);
	}

	return time.map(part => String(part).padStart(2, '0')).join(':');
}
