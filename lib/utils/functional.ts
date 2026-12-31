// Small helpers that JavaScript doesn't have itself. This file must not import anything, so that any other file can use it.

export type Memoized<F> = F & { cache: Map<any, any> };

// Calls `fn` at most once, and returns the first result from then on
export function once(fn: any): any {
	let called = false;
	let result: any;
	return function(this: any, ...args: any) {
		if (!called) {
			called = true;
			result = Reflect.apply(fn, this, args);
		}
		return result;
	};
}

// Remembers results by the first argument, or by what `getKey` makes of the arguments
export function memoize(fn: any, getKey: (...args: any) => unknown = v => v): any {
	const cache = new Map<unknown, unknown>();
	function memoized(this: any, ...args: any) {
		const key = getKey(...args);
		if (cache.has(key)) return cache.get(key);
		const result = Reflect.apply(fn, this, args);
		cache.set(key, result);
		return result;
	}
	memoized.cache = cache;
	return memoized;
}

// Calls `fn` with the latest arguments once there have been no calls for `wait` milliseconds
export function debounce(fn: (...args: any) => any, wait: number): { (...args: any): void, cancel(): void } {
	let timer!: number;
	function debounced(this: any, ...args: any) {
		clearTimeout(timer);
		timer = setTimeout(() => { Reflect.apply(fn, this, args); }, wait);
	}
	debounced.cancel = () => { clearTimeout(timer); };
	return debounced;
}

// Calls `fn` immediately, and then ignores calls for `wait` milliseconds. If `trailing`, the latest ignored call is made after that.
export function throttle(fn: (...args: any) => any, wait: number, { trailing = true }: { trailing?: boolean } = {}): (...args: any) => void {
	let isWaiting = false;
	let next: (() => void) | null | undefined;

	function startWaiting() {
		isWaiting = true;
		setTimeout(() => {
			isWaiting = false;
			if (!next) return;
			const run = next;
			next = null;
			startWaiting();
			run();
		}, wait);
	}

	return function(this: any, ...args: any) {
		if (isWaiting) {
			if (trailing) next = () => { Reflect.apply(fn, this, args); };
			return;
		}
		startWaiting();
		Reflect.apply(fn, this, args);
	};
}

export function clamp(value: number, min: number, max: number): number {
	return Math.min(Math.max(value, min), max);
}

export function escapeRegExp(str: string): string {
	return str.replace(/[\\^$.*+?()[\]{}|]/g, '\\$&');
}

// Compares arrays and plain objects by their contents
export function isEqual(a: unknown, b: unknown): boolean {
	if (Object.is(a, b) || a === b) return true;
	if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b)) return false;

	const [objectA, objectB]: [any, any] = [a, b];
	const keys = Object.keys(objectA);
	return keys.length === Object.keys(objectB).length &&
		keys.every(key => Object.hasOwn(objectB, key) && isEqual(objectA[key], objectB[key]));
}

export function isEmpty(value?: {} | null): boolean {
	return !value || !Object.keys(value).length;
}

// Removes the values from the array itself
export function pull<T>(array: T[], ...values: ReadonlyArray<any>): void {
	const removed = new Set<any>(values);
	const kept = array.filter(v => !removed.has(v));
	array.length = 0;
	for (const v of kept) array.push(v);
}

export function sortBy<T>(array: ReadonlyArray<T>, getValue: (value: T) => number): T[] {
	return array
		.map(value => ({ value, order: getValue(value) }))
		.sort((a, b) => a.order - b.order)
		.map(({ value }) => value);
}

export function maxBy<T>(array: ReadonlyArray<T>, getValue: (value: T) => number): T | void {
	let best: T | undefined;
	let highest = -Infinity;
	for (const value of array) {
		const current = getValue(value);
		if (current > highest) {
			best = value;
			highest = current;
		}
	}
	return best;
}

export function uniqBy<T>(array: ReadonlyArray<T>, getKey: (value: T) => unknown): T[] {
	const seen = new Set<unknown>();
	return array.filter(value => {
		const key = getKey(value);
		if (seen.has(key)) return false;
		seen.add(key);
		return true;
	});
}

export function groupBy<T>(array: ReadonlyArray<T>, getKey: (value: T) => string): { [key: string]: T[] } {
	const groups = new Map<string, T[]>();
	for (const value of array) {
		const key = getKey(value);
		const group = groups.get(key);
		if (group) group.push(value);
		else groups.set(key, [value]);
	}
	return Object.fromEntries(groups);
}

function getEntries<T>(object?: { readonly [key: string]: T } | null): Array<[string, T]> {
	return object ? Object.entries(object) : [];
}

export function mapValues<T, V>(object: { readonly [key: string]: T } | null | undefined, callback: (value: T, key: string) => V): { [key: string]: V } {
	return Object.fromEntries(getEntries(object).map(([key, value]) => [key, callback(value, key)]));
}

export function mapKeys<T>(object: { readonly [key: string]: T } | null | undefined, callback: (value: T, key: string) => string): { [key: string]: T } {
	return Object.fromEntries(getEntries(object).map(([key, value]) => [callback(value, key), value]));
}

export function pickBy<T>(object: { readonly [key: string]: T } | null | undefined, predicate: (value: T, key: string) => unknown): { [key: string]: T } {
	return Object.fromEntries(getEntries(object).filter(([key, value]) => predicate(value, key)));
}
