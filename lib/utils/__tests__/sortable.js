/* @noflow */

import assert from 'node:assert/strict';
import test from 'node:test';
import { shouldPassSibling } from '../sortable.js';

const rect = (top, height) => ({ top, height, bottom: top + height });

// Simulates two adjacent items, and verifies that the order doesn't flicker while the pointer moves
for (const [itemHeight, siblingHeight] of [[20, 20], [20, 200], [200, 20]]) {
	test(`moving an item of height ${itemHeight} past one of height ${siblingHeight}`, () => {
		const total = itemHeight + siblingHeight;
		for (const direction of ['down', 'up']) {
			let first = direction === 'down';
			let moves = 0;
			for (const step of Array(total + 1).keys()) {
				const y = direction === 'down' ? step : total - step;
				const item = rect(first ? 0 : siblingHeight, itemHeight);
				const sibling = rect(first ? itemHeight : 0, siblingHeight);
				const isAboveSibling = y >= sibling.top && y < sibling.bottom;
				if (isAboveSibling && shouldPassSibling(y, item, sibling, first)) {
					first = !first;
					moves++;
				}
			}
			assert.equal(moves, 1);
			assert.equal(first, direction === 'up');
		}
	});
}
