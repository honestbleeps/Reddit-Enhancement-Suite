/* @flow */

import assert from 'node:assert/strict';
import test from 'node:test';

import { interpolate, deinterpolate, projectInto, positiveModulo } from '../math.js';

test('interpolate', () => {
	const i = interpolate;

	assert.equal(i(0, 0, 0), 0);
	assert.equal(i(0, 0, 1), 0);
	assert.equal(i(0, 10, 0), 0);
	assert.equal(i(0, 10, 1), 10);
	assert.equal(i(0, 10, 0.5), 5);
	assert.equal(i(10, 20, 0.75), 17.5);
});

test('deinterpolate', () => {
	const d = deinterpolate;

	assert.equal(d(0, 1, 0), 0);
	assert.equal(d(0, 1, 0.5), 0.5);
	assert.equal(d(0, 1, 1), 1);
	assert.equal(d(0, 10, 5), 0.5);
	assert.equal(d(0, 10, 10), 1);
	assert.equal(d(10, 20, 17.5), 0.75);
	assert.equal(d(10, Infinity, 100), 0);
	assert.equal(d(-Infinity, 10, -1), 1);
	assert.equal(d(-Infinity, Infinity, 50), 0.5);
});

test('projectInto', () => {
	const p = projectInto;

	assert.equal(p(0, 1, 2, 5, 1), 5);
	assert.equal(p(0, 1, 3, 7, 0), 3);
	assert.equal(p(10, 20, 0, 10, 17.5), 7.5);
	assert.equal(p(20, Infinity, 0, 255, 50), 0);
	assert.equal(p(-Infinity, -20, 0, 255, -50), 255);
	assert.equal(p(-Infinity, Infinity, 0, 254, 42), 127);
});

test('positiveModulo', () => {
	const m = positiveModulo;

	assert.equal(m(1, 4), 1);
	assert.equal(m(-7, 4), 1);
	assert.equal(m(10, 5), 0);
});
