/* @flow */

import assert from 'node:assert/strict';
import test from 'node:test';

import { loadModule } from '../../environment/foreground/__tests__/helpers/loadModule.js';

class FakeButton {
	click: () => unknown;
	addEventListener(type, callback) { this.click = callback; }
}

async function showNotice(href) {
	const events = [];
	const buttons = {};
	const location = { href, assign: url => { events.push(`open:${url}`); } };
	const { module } = await loadModule(new URL('../newRedditNotice.js', import.meta.url), {
		'../core/module': 'export class Module { constructor(moduleID) { this.moduleID = moduleID; } }',
		'../core/modules': 'export const setEnabled = async (id, enabled) => { events.push([id, enabled].join(":")); };',
		'../environment': 'export const i18n = key => key;',
		'../utils': `
			export const DAY = 1;
			export const downcast = value => value;
			export const string = { html: () => ({ querySelector: selector => (buttons[selector.split('-').pop()] = new FakeButton()) }) };
		`,
		'./notifications': `
			export const showNotification = () => { events.push('shown'); return { close: () => { events.push('closed'); } }; };
		`,
	}, { events, buttons, FakeButton, HTMLButtonElement: FakeButton, location });
	module.go();
	return { module, events, buttons, location };
}

test('notice only targets new Reddit pages that old Reddit also has', async () => {
	const { module, events } = await showNotice('https://www.reddit.com/r/Enhancement/');
	assert.deepEqual([...module.include], ['d2x']);
	assert.deepEqual(events, ['shown']);

	for (const path of ['/settings/', '/login', '/register/', '/poll/abc', '/notifications']) {
		assert.deepEqual((await showNotice(`https://www.reddit.com${path}`)).events, [], path); // eslint-disable-line no-await-in-loop
	}
});

test('notice opens the current page on old Reddit, even after navigating', async () => {
	const { events, buttons, location } = await showNotice('https://www.reddit.com/r/Enhancement/');
	location.href = 'https://www.reddit.com/r/Enhancement/comments/abc/title/?sort=new';
	buttons.once.click();
	location.href = 'https://www.reddit.com/settings/';
	buttons.once.click();
	assert.deepEqual(events, [
		'shown',
		'open:https://old.reddit.com/r/Enhancement/comments/abc/title/?sort=new',
		'open:https://old.reddit.com/',
	]);
});

test('notice saves the choice to always redirect before leaving the page', async () => {
	const { events, buttons } = await showNotice('https://www.reddit.com/r/Enhancement/');
	await buttons.always.click();
	assert.deepEqual(events, ['shown', 'oldRedditRedirect:true', 'open:https://old.reddit.com/r/Enhancement/']);
});

test('notice can be turned off', async () => {
	const { events, buttons } = await showNotice('https://www.reddit.com/r/Enhancement/');
	buttons.hide.click();
	assert.deepEqual(events, ['shown', 'newRedditNotice:false', 'closed']);
});
