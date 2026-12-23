/* @flow */

import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';

import { createMessageHandler } from '../messaging.js';

const realConsoleError = console.error;

before(() => {
	// $FlowFixMe[cannot-write] console methods are read-only in the libdef
	console.error = () => {};
});

after(() => {
	// $FlowFixMe[cannot-write] console methods are read-only in the libdef
	console.error = realConsoleError;
});

function createPair() {
	// Simulates foreground listener
	const { _handleMessage: _handleMessageB, ...a } = createMessageHandler((info, context) =>
		new Promise(resolve => { _handleMessageA(info, resolve, context); }),
	);

	// Simulates background listener
	const { _handleMessage: _handleMessageA, ...b } = createMessageHandler((info, context) => (
		new Promise(resolve => { _handleMessageB(info, resolve, context); })
	), true);

	return { a, b };
}

test('adding duplicate listener', () => {
	const { a: { addListener } } = createPair();

	addListener('foobar', () => {});
	assert.throws(() => addListener('foobar', () => {}), { message: /foobar/ });
});

test('backend handler', async () => {
	const { a: { sendMessage }, b: { addListener } } = createPair();
	addListener('addOne', x => x + 1);

	const response = sendMessage('addOne', 3);
	assert.equal(typeof response.then === 'function', true, 'response is a promise');
	assert.equal(await response, 4);
});

test('backend handler returning a promise', async () => {
	const { a: { sendMessage }, b: { addListener } } = createPair();
	addListener('addOne', x => Promise.resolve(x + 1));

	const response = sendMessage('addOne', 3);
	assert.equal(typeof response.then === 'function', true, 'response is a promise');
	assert.equal(await response, 4);
});

test('backend handler with context', async () => {
	const { a: { sendMessage }, b: { addListener } } = createPair();
	addListener('addOnePlusContext', (x, context) => x + 1 + (context as any).tab.id);

	assert.equal(await sendMessage('addOnePlusContext', 3, { tab: { id: 5 } }), 9);
});

test('erroring backend handler', async () => {
	const { a: { sendMessage }, b: { addListener } } = createPair();
	addListener('throwError', () => { throw new Error('foo'); });
	addListener('rejectPromise', () => Promise.reject(new Error('bar')));

	await assert.rejects(sendMessage('throwError'), { message: 'foo' });
	await assert.rejects(sendMessage('rejectPromise'), { message: 'bar' });
});

test('backend listener invalid type', async () => {
	const { a: { sendMessage } } = createPair();
	await assert.rejects(sendMessage('foobar'), { message: /foobar/ });
});
