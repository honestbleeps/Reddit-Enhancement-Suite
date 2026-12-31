/* @flow */

import assert from 'node:assert/strict';
import test from 'node:test';

import { isRedditOrigin } from '../messageOrigins.js';
import { loadModule } from './helpers/loadModule.js';

async function createContext() {
	const listeners = new Set();
	const sent = [];
	const parent = { postMessage: (...args) => sent.push(args) };
	const window = {
		parent,
		addEventListener: (type, listener) => listeners.add(listener),
		removeEventListener: (type, listener) => listeners.delete(listener),
	};
	const context = await loadModule(new URL('../context.js', import.meta.url), {
		'../../utils/user': 'export const loggedInUser = () => undefined; export const loggedInUserHash = async () => undefined;',
		'../../utils/currentLocation': 'export const isAppType = () => false;',
		'../../utils/pagePhases': 'export const contentStart = Promise.resolve();',
	}, {
		window,
		document: { referrer: '' },
		location: { protocol: 'chrome-extension:', origin: 'chrome-extension://res', pathname: '/options.html' },
	});

	return {
		context,
		window,
		parent,
		listeners,
		sent,
		dispatch(event) {
			for (const listener of listeners) listener(event);
		},
	};
}

for (const value of [undefined, null, 'user']) {
	test(`context handshake accepts optional user fields: ${String(value)}`, async () => {
		const frame = await createContext();
		const ready = frame.context.retrieveFromParent();
		frame.dispatch({
			source: frame.parent,
			origin: 'https://old.reddit.com',
			data: { context: { origin: 'https://old.reddit.com', pathname: '/', username: value, userHash: value } },
		});

		assert.equal(frame.listeners.size, 0);
		await ready;
		assert.equal(frame.context.data.username, value);
		assert.equal(frame.context.data.userHash, value);
		frame.context.postMessageToParent({ loadSuccess: true });
		assert.equal(frame.sent[0][1], 'https://old.reddit.com');
	});
}

for (const [sent, expected] of [[{}, false], [{ newReddit: true, newRedditDark: true }, true], [{ newReddit: 'yes', newRedditDark: 1 }, false]]) {
	test(`context handshake reads new Reddit state: ${JSON.stringify(sent)}`, async () => {
		const frame = await createContext();
		const ready = frame.context.retrieveFromParent();
		frame.dispatch({
			source: frame.parent,
			origin: 'https://www.reddit.com',
			data: { context: { origin: 'https://www.reddit.com', pathname: '/', ...sent } },
		});

		await ready;
		assert.equal(frame.context.data.newReddit, expected);
		assert.equal(frame.context.data.newRedditDark, expected);
	});
}

test('context handshake ignores untrusted and malformed messages before accepting the parent', async () => {
	const frame = await createContext();
	const ready = frame.context.retrieveFromParent();
	const message = {
		source: frame.parent,
		origin: 'https://old.reddit.com',
		data: { context: { origin: 'https://old.reddit.com', pathname: '/', username: undefined, userHash: undefined } },
	};
	const invalidMessages = [
		{ ...message, source: {} },
		{ ...message, origin: 'https://example.com' },
		{ ...message, data: null },
		{ ...message, data: { context: { ...message.data.context, origin: 'https://www.reddit.com' } } },
		{ ...message, data: { context: { ...message.data.context, username: 42 } } },
		{ ...message, data: { context: { ...message.data.context, userHash: {} } } },
	];
	for (const invalid of invalidMessages) {
		frame.dispatch(invalid);
		assert.equal(frame.listeners.size, 1);
	}

	frame.dispatch(message);
	await ready;
	assert.equal(frame.context.isMessageFromParent(message), true);
	assert.equal(frame.context.isMessageFromParent({ ...message, origin: 'https://www.reddit.com' }), false);
	assert.equal(frame.context.isMessageFromCurrentWindow({ source: frame.window, origin: 'chrome-extension://res' }), true);
	assert.equal(frame.context.isMessageFromCurrentWindow({ source: {}, origin: 'chrome-extension://res' }), false);
	assert.equal(frame.context.isMessageFromCurrentWindow({ source: frame.window, origin: 'https://old.reddit.com' }), false);
});

test('isRedditOrigin accepts secure Reddit origins', () => {
	assert.equal(isRedditOrigin('https://www.reddit.com'), true);
	assert.equal(isRedditOrigin('https://en.reddit.com'), true);
	assert.equal(isRedditOrigin('https://reddit.com'), true);
});

test('isRedditOrigin rejects deceptive or insecure origins', () => {
	assert.equal(isRedditOrigin('http://www.reddit.com'), false);
	assert.equal(isRedditOrigin('https://reddit.com.example.com'), false);
	assert.equal(isRedditOrigin('https://example.com'), false);
	assert.equal(isRedditOrigin('null'), false);
	assert.equal(isRedditOrigin(null), false);
});
