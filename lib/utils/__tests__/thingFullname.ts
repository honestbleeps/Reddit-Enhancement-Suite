import assert from 'node:assert/strict';
import test from 'node:test';

import { isValidThingFullname } from '../thingFullname.ts';

test('ids of any length are valid', () => {
	for (const fullname of ['t1_abcdef', 't3_abcdef', 't3_1ul533q', 't5_2qh0u']) {
		assert.equal(isValidThingFullname(fullname), true, fullname);
	}
});

test('missing and placeholder ids are not valid', () => {
	for (const fullname of ['', 't3_', 't3_invalid-id', 'placeholder']) {
		assert.equal(isValidThingFullname(fullname), false, fullname);
	}
});
