/* @flow */

import assert from 'node:assert/strict';
import test from 'node:test';

import { encode, safe } from '../string.js';

test('encode', () => {
	assert.equal(
		encode`https://example.com?url=${'https://reddit.com/r/resissues+enhancement'}`,
		'https://example.com?url=https%3A%2F%2Freddit.com%2Fr%2Fresissues%2Benhancement',
	);
});

test('safe', () => {
	assert.deepEqual(
		safe('foo'),
		{ __safe__: 'foo' },
	);
});
