/* @flow */

import assert from 'node:assert/strict';
import test from 'node:test';

import {
	asyncEvery,
	asyncFilter,
	asyncFind,
	asyncReduce,
	asyncSome,
	filterMap,
	forEachSeq,
} from '../array.js';

test('forEachSeq', async t => {
	t.plan(3);

	let i = 0;
	await forEachSeq([0, 1, 2], async j => {
		t.assert.strictEqual(i, j);
		await Promise.resolve();
		++i;
	});
});

test('asyncFilter', async () => {
	assert.deepEqual(await asyncFilter([1, 2, 3, 4, 5], x => Promise.resolve(x % 2)), [1, 3, 5]);
	await assert.rejects(asyncFilter([1], () => Promise.reject(new Error('7'))), { message: '7' });
});

test('asyncReduce', async () => {
	assert.equal(await asyncReduce([1, 2, 3], (a, b) => Promise.resolve(a + b), 4), 10);
});

test('asyncFind', async () => {
	assert.equal(await asyncFind([0, 1, 2], x => Promise.resolve(x)), 1);
	assert.equal(asyncFind([0, 1, 2], x => x), 1);
});

test('asyncSome', async () => {
	assert.equal(await asyncSome([], x => Promise.resolve(x)), false);
	assert.equal(await asyncSome([true], x => Promise.resolve(x)), true);
	assert.equal(await asyncSome([false], x => Promise.resolve(x)), false);
	assert.equal(await asyncSome([false, true, false], x => Promise.resolve(x)), true);
	assert.equal(await asyncSome([false, false, false], x => Promise.resolve(x)), false);

	assert.equal(await asyncSome([0, 1, 2], x => Promise.resolve(x)), true);
	assert.equal(await asyncSome([0, 0, 0], x => Promise.resolve(x)), false);

	await assert.rejects(asyncSome([Promise.reject(new Error('error message'))], x => x), { message: 'error message' });

	// short-circuits even when promise never resolves
	assert.equal(await asyncSome([new Promise(() => {}), Promise.resolve(1)], x => x), true);
});

test('asyncEvery', async () => {
	assert.equal(await asyncEvery([], x => Promise.resolve(x)), true);
	assert.equal(await asyncEvery([true], x => Promise.resolve(x)), true);
	assert.equal(await asyncEvery([false], x => Promise.resolve(x)), false);
	assert.equal(await asyncEvery([false, true, false], x => Promise.resolve(x)), false);
	assert.equal(await asyncEvery([true, true, true], x => Promise.resolve(x)), true);

	assert.equal(await asyncEvery([0, 1, 2], x => Promise.resolve(x)), false);
	assert.equal(await asyncEvery([1, 1, 1], x => Promise.resolve(x)), true);

	await assert.rejects(asyncEvery([Promise.reject(new Error('error message'))], x => x), { message: 'error message' });

	// short-circuits even when promise never resolves
	assert.equal(await asyncEvery([new Promise(() => {}), Promise.resolve(0)], x => x), false);
});

test('filterMap', () => {
	assert.deepEqual(filterMap([], () => assert.fail()), []);
	assert.deepEqual(filterMap([1, 2, 3, 4], x => x % 2 ? [x * 2] : undefined), [2, 6]);
	assert.deepEqual(filterMap([1, 2, 3, 4], x => !(x % 2) ? [x * 2] : undefined), [4, 8]);
	assert.deepEqual(filterMap([1, 2, 3, 4], x => x > 1 ? [undefined] : undefined), [undefined, undefined, undefined]);
});
