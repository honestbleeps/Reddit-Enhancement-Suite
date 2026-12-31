/* @flow */

import assert from 'node:assert/strict';
import test from 'node:test';

import { loadModule } from '../../foreground/__tests__/helpers/loadModule.js';

async function multicast(sendToTab) {
	let listener;
	await loadModule(new URL('../multicast.js', import.meta.url), {
		'./messaging': 'export const addListener = (type, callback) => setListener(callback); export const sendMessage = (type, data, tabId) => sendToTab(tabId);',
	}, {
		process: { env: { BUILD_TARGET: 'chrome' } },
		chrome: { runtime: {}, tabs: { query: (query, callback) => callback([{ id: 1 }, { id: 2 }, { id: 3 }]) } },
		setListener: callback => { listener = callback; },
		sendToTab,
	});
	if (!listener) throw new Error('No listener');
	return listener({ name: 'x', args: [], crossContext: true }, { tab: { id: 1 } });
}

test('multicast skips its own tab and those where RES is not running', async () => {
	const tabs = [];
	await multicast(tabId => {
		tabs.push(tabId);
		return tabId === 2 ? Promise.reject(new Error('Could not establish connection. Receiving end does not exist.')) : Promise.resolve();
	});
	assert.deepEqual(tabs, [2, 3]);
});

test('multicast reports other errors', async () => {
	await assert.rejects(multicast(() => Promise.reject(new Error('Broken'))), /Broken/);
});
