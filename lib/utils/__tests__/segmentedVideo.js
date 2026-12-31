/* @flow */

import assert from 'node:assert/strict';
import test from 'node:test';

import { loadModule } from '../../environment/foreground/__tests__/helpers/loadModule.js';

const load = () => loadModule(new URL('../segmentedVideo.js', import.meta.url), {
	'lodash-es': 'export const memoize = fn => fn;',
}, { DataView });

function createIndex(version, segments) {
	const long = version ? 8 : 4;
	const view = new DataView(new ArrayBuffer(24 + 2 * long + segments.length * 12));
	view.setUint32(4, 0x73696478);
	view.setUint8(8, version);
	view.setUint32(16, 1000);
	view.setUint8(20 + long - 1, 0);
	view.setUint8(20 + 2 * long - 1, 10); // the first segment starts 10 bytes after the index
	const start = 20 + 2 * long;
	view.setUint16(start + 2, segments.length);
	segments.forEach(([size, duration], i) => {
		view.setUint32(start + 4 + i * 12, size);
		view.setUint32(start + 8 + i * 12, duration);
	});
	return view.buffer;
}

for (const version of [0, 1]) {
	test(`parseSegmentIndex reads version ${version}`, async () => {
		const { parseSegmentIndex } = await load();
		const segments = parseSegmentIndex(createIndex(version, [[500, 5000], [300, 2500]]), 999);
		assert.equal(JSON.stringify(segments), JSON.stringify([
			{ start: 0, end: 5, firstByte: 1010, lastByte: 1509 },
			{ start: 5, end: 7.5, firstByte: 1510, lastByte: 1809 },
		]));
	});
}

test('parseSegmentIndex rejects other data', async () => {
	const { parseSegmentIndex } = await load();
	assert.throws(() => parseSegmentIndex(new ArrayBuffer(40), 0), /segment index/);
});

test('chooseQuality starts at the preferred bandwidth, or the best there is', async () => {
	const { chooseQuality } = await load();
	const start = preferredBandwidth => chooseQuality([500, 1000, 3000, 5000], { preferredBandwidth, speed: null, current: null, secondsBuffered: 0 });
	assert.equal(start(3000), 2);
	assert.equal(start(800), 1);
	assert.equal(start(9000), 3);
	assert.equal(start(undefined), 3);
});

test('chooseQuality follows the speed of the connection', async () => {
	const { chooseQuality } = await load();
	const next = (speed, current, secondsBuffered) => chooseQuality([500, 1000, 3000, 5000], { preferredBandwidth: 3000, speed, current, secondsBuffered });

	// Too slow, unless there's enough to ride it out
	assert.equal(next(1500, 2, 2), 1);
	assert.equal(next(100, 2, 2), 0);
	assert.equal(next(1500, 2, 20), 2);
	// Faster, once there's enough buffered
	assert.equal(next(20000, 1, 2), 1);
	assert.equal(next(20000, 1, 10), 3);
	// No flipping back and forth near the limit
	assert.equal(next(3500, 2, 10), 2);
	assert.equal(next(3500, 1, 10), 1);
});
