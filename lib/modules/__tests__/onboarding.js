/* @flow */

import assert from 'node:assert/strict';
import test from 'node:test';

import { loadModule } from '../../environment/foreground/__tests__/helpers/loadModule.js';

async function runUpdate({ from, to, isBeta = false, options = {} }) {
	const events = [];
	const state = { events, from, to, isBeta };

	const { module } = await loadModule(new URL('../onboarding.js', import.meta.url), {
		'../core/module': `
			export class Module {
				constructor(moduleID) { this.moduleID = moduleID; }
			}
		`,
		'../core/metadata': `
			const { to, isBeta } = globalThis.__onboardingTest;
			export const version = to;
			export { isBeta };
			export const updatedURL = 'https://example.com/release';
		`,
		'../environment': `
			const state = globalThis.__onboardingTest;
			export const Storage = {
				wrap: () => ({
					get: async () => state.from,
					set: () => {},
				}),
			};
			export const openNewTab = () => { state.events.push('tab'); };
			export const i18n = key => key;
		`,
		'./notifications': `
			export const showNotification = () => { globalThis.__onboardingTest.events.push('popup'); };
		`,
	}, { __onboardingTest: state, console: { log() {} } });

	for (const [key, value] of Object.entries(options)) {
		module.options[key].value = value;
	}
	await module.go();
	return events;
}

test('stable releases use only the matching update setting', async () => {
	assert.deepEqual(await runUpdate({ from: '5.24.0', to: '5.26.0', options: { updateNotification: 'notification' } }), ['popup']);
	assert.deepEqual(await runUpdate({ from: '5.24.0', to: '5.26.0', options: { updateNotification: 'releaseNotes' } }), ['tab']);
	assert.deepEqual(await runUpdate({ from: '5.24.0', to: '5.26.0', options: { updateNotification: 'nothing' } }), []);
	assert.deepEqual(await runUpdate({ from: '5.26.1', to: '5.26.2', options: { patchUpdateNotification: 'notification', updateNotification: 'releaseNotes' } }), ['popup']);
	assert.deepEqual(await runUpdate({ from: '5.26.1', to: '5.26.2', options: { patchUpdateNotification: 'releaseNotes' } }), ['tab']);
	assert.deepEqual(await runUpdate({ from: '5.26.1', to: '5.26.2', options: { patchUpdateNotification: 'none' } }), []);
});

test('beta releases use only the beta update setting', async () => {
	assert.deepEqual(await runUpdate({ from: '5.24.0', to: '5.25.0', isBeta: true, options: { betaUpdateNotification: 'notification', updateNotification: 'releaseNotes' } }), ['popup']);
	assert.deepEqual(await runUpdate({ from: '5.25.0', to: '5.25.1', isBeta: true, options: { betaUpdateNotification: 'none', patchUpdateNotification: 'releaseNotes' } }), []);
	assert.deepEqual(await runUpdate({ from: '5.25.0', to: '5.25.1', isBeta: true, options: { betaUpdateNotification: 'releaseNotes', patchUpdateNotification: 'notification' } }), ['tab']);
});

test('no notification on first install or downgrade', async () => {
	assert.deepEqual(await runUpdate({ from: null, to: '5.26.0' }), []);
	assert.deepEqual(await runUpdate({ from: '5.26.2', to: '5.26.1' }), []);
});

test('nothing is shown unless the version is newer', async () => {
	assert.deepEqual(await runUpdate({ from: '5.26.0', to: '5.26.0' }), []);
	assert.deepEqual(await runUpdate({ from: '5.26.10', to: '5.26.9' }), []);
	assert.deepEqual(await runUpdate({ from: '5.26.9', to: '5.26.10' }), ['popup']);
	assert.deepEqual(await runUpdate({ from: '5.26.9', to: '6.0.0' }), ['popup']);
});
