/* @flow */

import assert from 'node:assert/strict';
import test from 'node:test';

import { escapeHTML } from '../html.js';

test('Handles null string', () => {
	assert.equal(escapeHTML(null), '');
});

test('Escaping single characters correctly', () => {
	assert.equal(escapeHTML('&'), '&amp;', 'Escaping ampersands');
	assert.equal(escapeHTML('>'), '&gt;', 'Escaping right chevron');
	assert.equal(escapeHTML('<'), '&lt;', 'Escaping left chevron');
	assert.equal(escapeHTML('"'), '&quot;', 'Escaping double quotes');
	assert.equal(escapeHTML("'"), '&apos;', 'Escaping single quotes'); // eslint-disable-line quotes
	assert.equal(escapeHTML('/'), '&#47;', 'Escaping slash');
});

test('Use case with a combination of escaped characters', () => {
	assert.equal(escapeHTML('<a href="https://www.reddit.com"><span class=\'foo\'>RES & Reddit</span></a>'),
		'&lt;a href=&quot;https:&#47;&#47;www.reddit.com&quot;&gt;&lt;span class=&apos;foo&apos;&gt;RES &amp; Reddit&lt;&#47;span&gt;&lt;&#47;a&gt;');
});
