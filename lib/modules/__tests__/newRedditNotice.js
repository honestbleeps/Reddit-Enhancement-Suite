/* @flow */

import assert from 'node:assert/strict';
import test from 'node:test';

import { loadModule } from '../../environment/foreground/__tests__/helpers/loadModule.js';

class FakeButton {
	click: () => unknown;
	addEventListener(type, callback) { this.click = callback; }
}

async function showNotice(href, closedAt = 0) {
	const events = [];
	const features = [];
	const buttons = {};
	const storage = { get: () => Promise.resolve(closedAt), set: () => { events.push('saved close'); } };
	const location = { href, assign: url => { events.push(`open:${url}`); } };
	const { module } = await loadModule(new URL('../newRedditNotice.js', import.meta.url), {
		'../core/module': 'export class Module { constructor(moduleID) { this.moduleID = moduleID; } }',
		'../core/modules': `
			export const setEnabled = async (id, enabled) => { events.push([id, enabled].join(":")); };
			export const listed = () => [
				{ moduleID: 'about', category: 'aboutCategory' },
				{ moduleID: 'notifications', category: 'coreCategory' },
				{ moduleID: 'oldRedditRedirect', category: 'browsingCategory' },
				{ moduleID: 'filteReddit', category: 'subredditsCategory' },
			];
		`,
		'../environment': 'export const i18n = key => key; export const Storage = { wrap: () => storage };',
		'../utils': `
			export const DAY = 86400000;
			export const downcast = value => value;
			export const string = { safe: value => value, _html: (strings, ...values) => values.join(), html: () => ({ querySelector: selector => (buttons[selector.split('-').pop()] = new FakeButton()) }) };
		`,
		'./notifications': `
			export const showNotification = () => { events.push('shown'); return { element: { querySelector: () => (buttons.close = new FakeButton()) }, close: () => { events.push('closed'); } }; };
		`,
		'./settingsNavigation': 'export const makeUrlHashLink = moduleID => { features.push(moduleID); };',
	}, { events, features, buttons, FakeButton, HTMLButtonElement: FakeButton, HTMLElement: FakeButton, location, storage, URL });
	await module.go();
	return { module, events, features, buttons, location };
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

test('notice lists the features that work on new Reddit', async () => {
	assert.deepEqual((await showNotice('https://www.reddit.com/r/Enhancement/')).features, ['filteReddit']);
});

test('notice can be turned off', async () => {
	const { events, buttons } = await showNotice('https://www.reddit.com/r/Enhancement/');
	buttons.hide.click();
	assert.deepEqual(events, ['shown', 'newRedditNotice:false', 'closed']);
});

test('notice stays away for a day after it is closed, but not after it is only shown', async () => {
	const url = 'https://www.reddit.com/r/Enhancement/';
	const { events, buttons } = await showNotice(url);
	assert.deepEqual(events, ['shown']);
	buttons.close.click();
	assert.deepEqual(events, ['shown', 'saved close']);

	const hour = 60 * 60 * 1000;
	assert.deepEqual((await showNotice(url, Date.now() - 23 * hour)).events, []);
	assert.deepEqual((await showNotice(url, Date.now() - 25 * hour)).events, ['shown']);
});

test('notice drops the bot check parameters from the old Reddit address', async () => {
	const { events, buttons } = await showNotice('https://www.reddit.com/?solution=a&js_challenge=1&jsc_token=b&jsc_orig_r=&sort=new');
	buttons.once.click();
	assert.deepEqual(events, ['shown', 'open:https://old.reddit.com/?sort=new']);
});
