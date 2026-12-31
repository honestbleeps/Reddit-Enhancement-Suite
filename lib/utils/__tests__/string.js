/* @flow */

import assert from 'node:assert/strict';
import test from 'node:test';

import { areSimilar, editDistance, encode, safe } from '../string.js';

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

test('editDistance', () => {
	assert.equal(editDistance('', ''), 0);
	assert.equal(editDistance('', 'abc'), 3);
	assert.equal(editDistance('kitten', 'sitting'), 3);
	assert.equal(editDistance('flaw', 'lawn'), 2);
});

test('areSimilar', () => {
	assert.equal(areSimilar('A photo of my cat sleeping', 'A photo of my cat sleeping.'), true);
	assert.equal(areSimilar('A photo of my cat', 'A photo of my dog'), false);
});
