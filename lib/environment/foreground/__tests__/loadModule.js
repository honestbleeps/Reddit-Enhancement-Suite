/* @flow */

import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import test from 'node:test';

import { loadModule } from './helpers/loadModule.js';

test('module loader converts encoded file URLs to native paths', async () => {
	const entry = new URL('./mock%20entry.js', import.meta.url);
	const result = await loadModule(entry, {
		[fileURLToPath(entry)]: 'export const value = 42;',
	}, {});

	assert.equal(result.value, 42);
});
