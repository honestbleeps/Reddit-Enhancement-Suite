import { downcast } from './downcast.ts';
import { escapeHTML } from './html.ts';
import type { Iteratee } from './array.ts';

type StringTagFunction<V> = (s: ReadonlyArray<string>, ...values: V[]) => string;
type HtmlTagValues = false | null | undefined | string | number | OpaqueSafeString | OpaqueSafeString[];

function stringTagFunction<T>(valueTransform: Iteratee<T, string | undefined>): StringTagFunction<T> {
	return (strings, ...values) =>
		String.raw({ raw: strings }, ...values.map(valueTransform).map(v => v === undefined ? '' : v));
}

export const encode: StringTagFunction<string> = stringTagFunction(encodeURIComponent);

export const escape: StringTagFunction<string> = stringTagFunction(escapeHTML);

type OpaqueSafeString = { __safe__: string };

export function safe(str: string): OpaqueSafeString {
	return { __safe__: str };
}

const MAX_DISTANCE_RATIO = 0.05;

export function areSimilar(a: string, b: string): boolean {
	return editDistance(a, b) <= MAX_DISTANCE_RATIO * Math.max(a.length, b.length);
}

// The number of characters to add, remove or replace to get from one string to the other (Levenshtein distance)
export function editDistance(a: string, b: string): number {
	let previous = Array.from({ length: b.length + 1 }, (_, i) => i);
	for (const charA of a.split('')) {
		const current = [previous[0] + 1];
		b.split('').forEach((charB, j) => {
			current.push(Math.min(
				previous[j + 1] + 1,
				current[j] + 1,
				previous[j] + (charA === charB ? 0 : 1),
			));
		});
		previous = current;
	}
	return previous[b.length];
}

export const regexRegex: RegExp = /^\/(.*)\/([sgimu]+)?$/;

const htmlTagFunction = stringTagFunction((x: HtmlTagValues) => {
	// avoid treating 0 as falsy and rendering nothing
	if (typeof x === 'number') return String(x);
	// falsy values not rendered
	if (!x) return '';
	// bare strings/numbers are escaped
	if (typeof x === 'string') return escapeHTML(x);
	// arrays of safe strings
	if (Array.isArray(x)) return x.filter(s => s && typeof s.__safe__ === 'string').map(s => s.__safe__).join('');
	// safe strings
	if (x.hasOwnProperty('__safe__')) return x.__safe__;
	throw new TypeError(`Invalid html template interpolation: ${String(x)}`);
});

/**
 * Intended for mustache-like HTML templates:
 * - falsy values are not rendered
 * - arrays are joined with the empty string
 * - strings are html-escaped, single element string tuples are not
 */
export const html = (s: ReadonlyArray<string>, ...values: HtmlTagValues[]): HTMLElement => {
	const markup = htmlTagFunction(s, ...values);

	// <template> elements allow out-of-place elements e.g. <tr> without a <table>
	// but they cause weird issues in Firefox (#4222), and it's unlikely that you'll need
	// to use <tr>, except embedded in another template with string._html`<tr>...</tr>`,
	// which doesn't have this limitation.
	const template = document.createElement('div');
	template.innerHTML = markup;
	if (template.childElementCount !== 1) {
		throw new Error(`Html template should have exactly one root node, but had ${template.childElementCount}`);
	}
	const child = downcast(template.firstElementChild, HTMLElement);
	child.remove();
	return child;
};

/**
 * Intended for nested arrays or optional values in HTML templates.
 */
export const _html = (s: ReadonlyArray<string>, ...values: HtmlTagValues[]): OpaqueSafeString => safe(htmlTagFunction(s, ...values));

const MAX_FILENAME_BYTES = 200;

// Returns an empty string if there's nothing usable in the text
export function toFilename(text: string): string {
	const cleaned = text
		.replace(/[*|?:"~<>\\/\p{Cc}]/gu, '') // not allowed on some filesystems
		.replace(/[\u00a9\u00ae\u2000-\u3300\u{1f000}-\u{1fbff}\u{e0020}-\u{e007f}]|\ufe0f/gu, '') // symbols and emoji
		.replace(/^[\s.]+/, ''); // a leading period would hide the file

	// Filesystems commonly limit names to 255 bytes; don't leave a partial character at the end
	const bytes = new TextEncoder().encode(cleaned).slice(0, MAX_FILENAME_BYTES);
	return new TextDecoder().decode(bytes).replace(/\ufffd+$/, '').trim();
}
