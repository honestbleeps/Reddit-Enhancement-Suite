/* @flow */

import assert from 'node:assert/strict';
import test, { mock } from 'node:test';

import { loadModule } from '../../environment/foreground/__tests__/helpers/loadModule.js';

const load = (globals = {}) => loadModule(new URL('../functional.js', import.meta.url), {}, globals);
// The module runs in another context, whose arrays and objects have other prototypes
const plain = value => JSON.parse(JSON.stringify(value));

test('once keeps the first result', async () => {
	const { once } = await load();
	let calls = 0;
	const fn = once(v => { calls++; return v; });
	assert.equal(fn('a'), 'a');
	assert.equal(fn('b'), 'a');
	assert.equal(calls, 1);
});

test('memoize remembers by the first argument, by key, and can forget', async () => {
	const { memoize } = await load();
	let calls = 0;
	const fn = memoize((...args) => { calls++; return args.join(); });
	assert.equal(fn('a', 1), 'a,1');
	assert.equal(fn('a', 2), 'a,1');
	assert.equal(fn('b'), 'b');
	assert.equal(calls, 2);
	fn.cache.clear();
	assert.equal(fn('a', 2), 'a,2');

	const byKey = memoize(list => ({ list }), list => list.join());
	assert.equal(byKey([1, 2]), byKey([1, 2]));
	assert.notEqual(byKey([1, 2]), byKey([1, 3]));

	const object = { factor: 2, double: memoize(function(v) { return v * this.factor; }) };
	assert.equal(object.double(4), 8);
});

test('debounce and throttle', async () => {
	mock.timers.enable({ apis: ['setTimeout'] });
	try {
		const { debounce, throttle } = await load({ setTimeout, clearTimeout });

		let calls = [];
		const debounced = debounce(v => calls.push(v), 100);
		debounced(1);
		mock.timers.tick(60);
		debounced(2);
		mock.timers.tick(60);
		assert.deepEqual(calls, []);
		mock.timers.tick(40);
		assert.deepEqual(calls, [2]);
		debounced(3);
		debounced.cancel();
		mock.timers.tick(200);
		assert.deepEqual(calls, [2]);

		calls = [];
		const throttled = throttle(v => calls.push(v), 100);
		for (const v of [1, 2, 3]) throttled(v);
		assert.deepEqual(calls, [1]);
		mock.timers.tick(100);
		assert.deepEqual(calls, [1, 3]);
		throttled(4);
		assert.deepEqual(calls, [1, 3]);
		mock.timers.tick(100);
		assert.deepEqual(calls, [1, 3, 4]);

		calls = [];
		const leading = throttle(v => calls.push(v), 100, { trailing: false });
		for (const v of [1, 2]) leading(v);
		mock.timers.tick(100);
		leading(3);
		assert.deepEqual(calls, [1, 3]);
	} finally {
		mock.timers.reset();
	}
});

test('isEqual compares contents', async () => {
	const { isEqual } = await load();
	assert(isEqual({ a: [1, { b: null }], c: 'x' }, { c: 'x', a: [1, { b: null }] }));
	assert(isEqual(NaN, NaN));
	assert(!isEqual({ a: undefined }, {}));
	assert(!isEqual({ a: undefined }, { b: undefined }));
	assert(!isEqual([], {}));
	assert(!isEqual([1, 2], [1]));
	assert(!isEqual('1', 1));
	assert(!isEqual(null, {}));
});

test('isEmpty', async () => {
	const { isEmpty } = await load();
	for (const value of [undefined, null, {}, []]) assert(isEmpty(value));
	for (const value of [{ a: undefined }, [0]]) assert(!isEmpty(value));
});

test('pull changes the array itself', async () => {
	const { pull } = await load();
	const array = [1, 2, 3, 2, 4];
	pull(array, 2, 4);
	assert.deepEqual(array, [1, 3]);
});

test('sorting, grouping and picking', async () => {
	const { sortBy, maxBy, uniqBy, groupBy, mapValues, mapKeys, pickBy } = await load();
	const items = [['a', 2], ['b', 1], ['c', 2], ['d', 1]];
	assert.deepEqual(plain(sortBy(items, ([, v]) => v)), [['b', 1], ['d', 1], ['a', 2], ['c', 2]]);
	assert.deepEqual(maxBy(items, ([, v]) => v), ['a', 2]);
	assert.equal(maxBy([], v => v), undefined);
	assert.deepEqual(plain(uniqBy(items, ([, v]) => v)), [['a', 2], ['b', 1]]);
	assert.deepEqual(plain(groupBy(items, ([, v]) => String(v))), { 1: [['b', 1], ['d', 1]], 2: [['a', 2], ['c', 2]] });
	assert.deepEqual(plain(mapValues({ a: 1 }, (v, k) => k + v)), { a: 'a1' });
	assert.deepEqual(plain(mapKeys({ a: 1 }, (v, k) => k + v)), { a1: 1 });
	assert.deepEqual(plain(pickBy({ a: 1, b: 0 }, v => v)), { a: 1 });
});

test('escapeRegExp', async () => {
	const { escapeRegExp } = await load();
	const text = 'a.b*c?[d](e){f}|^$\\+-/';
	assert(new RegExp(`^${escapeRegExp(text)}$`).test(text));
});
