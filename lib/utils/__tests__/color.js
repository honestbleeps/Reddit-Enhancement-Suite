/* @flow */

import assert from 'node:assert/strict';
import test from 'node:test';

import { colorToArray, colorFromArray } from '../color.js';

test('colorToArray', () => {
	const to = colorToArray;

	assert.deepEqual(to('#aabbcc'), [170, 187, 204]);
	assert.deepEqual(to('#abc'), [170, 187, 204]);
	assert.deepEqual(to('rgb(1,2,3)'), [1, 2, 3]);
	assert.deepEqual(to('white'), [255, 255, 255]);
	assert.deepEqual(to('not a color'), [0, 0, 0]);
});

test('colorFromArray', () => {
	const from = colorFromArray;

	assert.equal(from([170, 187, 204]), '#aabbcc');
	assert.equal(from([170, 187, 204]), '#aabbcc');
	assert.equal(from([1, 2, 3]), '#010203');
	assert.equal(from([255, 255, 255]), '#ffffff');
	assert.equal(from([0, 0, 0]), '#000000');
});
