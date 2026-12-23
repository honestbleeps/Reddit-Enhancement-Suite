/* @flow */

import assert from 'node:assert/strict';
import test from 'node:test';

import {
	range,
	zip,
} from '../generator.js';

function c(arr) {
	return Array.from(arr);
}

test('range', () => {
	assert.deepEqual(c(range(0, 3)), [0, 1, 2]);
	assert.deepEqual(c(range(0, 0)), []);
	assert.deepEqual(c(range(-1, 2)), [-1, 0, 1]);
	assert.deepEqual(c(range(1, -2)), []);
});

test('zip', () => {
	assert.deepEqual(c(zip([1, 2, 3], ['a', 'b', 'c'])), [[1, 'a'], [2, 'b'], [3, 'c']]);
	assert.deepEqual(c(zip([1, 2, 3], ['a'])), [[1, 'a'], [2, undefined], [3, undefined]], 'consumes all generators to completion');
	assert.deepEqual(c(zip([1, 2, 3], range(4, 7))), [[1, 4], [2, 5], [3, 6]]);
});
