/* @flow */

import assert from 'node:assert/strict';
import test from 'node:test';

import { firstValid } from '../value.js';

test('firstValid', () => {
	assert.equal(firstValid(null, undefined, 'foo'), 'foo');
	assert.equal(firstValid(null, undefined, NaN, Infinity), Infinity);
});
