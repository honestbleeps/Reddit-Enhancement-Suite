/* @flow */

import { zipWith } from 'lodash-es';
import { downcast } from './flow.js';
import { escapeHTML } from './html.js';
import type { Iteratee } from './array.js';

type StringTagFunction<V> = (s: ReadonlyArray<string>, ...values: V[]) => string;
type HtmlTagValues = ?false | string | number | OpaqueSafeString | OpaqueSafeString[];

function stringTagFunction<T>(valueTransform: Iteratee<T, string | void>): StringTagFunction<T> {
	return (strings, ...values) =>
		zipWith(
			strings,
			values.map(valueTransform),
			(s, v) => `${s}${v === undefined ? '' : v}`,
		).join('');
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
