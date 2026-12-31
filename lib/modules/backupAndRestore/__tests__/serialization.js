/* @flow */

import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';

import { serialize, deserialize } from '../serialization.js';

const realConsoleWarn = console.warn;

before(() => {
	// $FlowFixMe[cannot-write] console methods are read-only in the libdef
	console.warn = () => {};
});

after(() => {
	// $FlowFixMe[cannot-write] console methods are read-only in the libdef
	console.warn = realConsoleWarn;
});

test('throws on invalid json', () => {
	assert.throws(() => deserialize('{ foo: 1 }'));
});

test('deserialize schema version 0', () => {
	const blob = `
		{
			"foo": "bar",
			"bar": "321",
			"baz": "[1, 2, 3]"
		}
	`;
	const expected = {
		foo: 'bar',
		bar: 321,
		baz: [1, 2, 3],
	};
	assert.deepEqual(deserialize(blob), expected);
});

test('deserialize schema version 1', () => {
	const blob = `
		{
			"SCHEMA_VERSION": 1,
			"foo": "bar",
			"bar": "321",
			"baz": [1, 2, 3]
		}
	`;
	const expected = {
		foo: 'bar',
		bar: '321',
		baz: [1, 2, 3],
	};
	assert.deepEqual(deserialize(blob), expected);
});

test('deserialize schema version 2', () => {
	const blob = `
		{
			"SCHEMA_VERSION": 2,
			"data": {
				"foo": "bar",
				"bar": "321",
				"baz": [1, 2, 3]
			}
		}
	`;
	const expected = {
		foo: 'bar',
		bar: '321',
		baz: [1, 2, 3],
	};
	assert.deepEqual(deserialize(blob), expected);
});

test('serialize current schema version', () => {
	const data = {
		foo: 'bar',
		bar: '321',
		baz: [1, 2, 3],
	};
	const expected = JSON.stringify({
		// NOTE: when updating this test for a new schema version
		// also add a test for deserializing from that version
		// (like the "deserialize schema version 2" above)
		SCHEMA_VERSION: 2,
		data: {
			foo: 'bar',
			bar: '321',
			baz: [1, 2, 3],
		},
	});
	assert.equal(serialize(data), expected);
});

test('roundtrip current schema version', () => {
	const data = {
		a: 1,
		b: [1, 2, 3],
		c: 'hi',
		d: '5',
		e: '[1, 2, 3]',
		f: { foo: 'bar' },
	};
	const clonedData = structuredClone(data);
	assert.deepEqual(deserialize(serialize(clonedData)), data);
});

test('includes Account Switcher settings by default and when exclusion is disabled', () => {
	const data = {
		'RESoptions.accountSwitcher': {
			accounts: { value: [['example', 'saved-password', true]] },
		},
	};
	assert.deepEqual(deserialize(serialize(data)), data);
	assert.deepEqual(deserialize(serialize(data, false)), data);
});

test('excludes Account Switcher settings without changing local storage or other settings', () => {
	const data = {
		'RESoptions.accountSwitcher': {
			accounts: { value: [['example', 'saved-password', true]] },
			keepLoggedIn: { value: true },
		},
		'RESoptions.backupAndRestore': {
			excludeAccountSwitcher: { value: true },
		},
		'backup.lastModified.file': 123,
	};
	const original = structuredClone(data);
	const serialized = serialize(data, true);
	const restored = deserialize(serialized);
	assert.deepEqual(restored, {
		'RESoptions.backupAndRestore': data['RESoptions.backupAndRestore'],
		'backup.lastModified.file': 123,
	});
	assert.equal(serialized.includes('example'), false);
	assert.equal(serialized.includes('saved-password'), false);
	assert.deepEqual(data, original);
	assert.deepEqual({ ...data, ...restored }['RESoptions.accountSwitcher'], data['RESoptions.accountSwitcher']);
});

test('leaves out visited links', () => {
	const data = { foo: 'bar', 'visitedLinks.https://example.com/': { updateTime: 1 } };
	assert.deepEqual(deserialize(serialize(data)), { foo: 'bar' });
	assert.equal(Object.keys(data).length, 2);
});

test('exclusion supports storage without Account Switcher settings', () => {
	const data = { foo: 'bar' };
	assert.deepEqual(deserialize(serialize(data, true)), data);
});
