/* @flow */

import assert from 'node:assert/strict';
import test from 'node:test';

import {
	extendDeep,
} from '../object.js';

test('extendDeep', () => {
	const e = extendDeep;
	assert.deepEqual(e({}, { foo: 1 }), { foo: 1 });
	assert.deepEqual(e({ foo: { bar: 2 } }, { foo: { baz: 3 } }), { foo: { bar: 2, baz: 3 } });
	assert.deepEqual(e({ foo: { bar: 2 } }, { foo: [1, 2, 3] }), { foo: [1, 2, 3] }, 'do not merge objects with arrays');
	assert.deepEqual(e({ foo: [2, 3, 4] }, { foo: [1] }), { foo: [1] }, 'do not merge arrays');
	assert.deepEqual(e({ foo: { bar: 1 }, baz: 3 }, { foo: null }), { foo: null, baz: 3 }, 'handles replacing with null');
	assert.deepEqual(e({ foo: null, baz: 3 }, { foo: { bar: 1 } }), { foo: { bar: 1 }, baz: 3 }, 'handles replacing null');
	assert.deepEqual(e({ foo: { bar: 1 }, baz: 3 }, { foo: undefined }), { foo: undefined, baz: 3 }, 'handles replacing with undefined');
	assert.deepEqual(e({ foo: undefined, baz: 3 }, { foo: { bar: 1 } }), { foo: { bar: 1 }, baz: 3 }, 'handles replacing undefined');
});

test('extendDeep does not pollute prototypes', () => {
	const e = extendDeep;
	const target = {};
	e(target, JSON.parse('{"__proto__": {"polluted": true}, "constructor": {"prototype": {"polluted": true}}, "foo": 1}'));
	assert.equal(Reflect.get({}, 'polluted'), undefined);
	assert.equal(Reflect.get(target, 'polluted'), undefined);
	assert.equal(Object.getPrototypeOf(target), Object.prototype);
	assert.deepEqual(target, { foo: 1 });
});
