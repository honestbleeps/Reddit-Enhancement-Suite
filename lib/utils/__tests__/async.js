/* @flow */

import assert from 'node:assert/strict';
import test from 'node:test';

import {
	asyncFlow,
	batch,
	fastAsync,
	keyedMutex,
	mutex,
	reifyPromise,
	waitFor,
} from '../async.js';

function sleep(ms) {
	return new Promise(r => { setTimeout(r, ms); });
}

test('waitFor - basic', async () => {
	const unique = {};
	assert.equal(await waitFor(() => unique), unique);
});

test('waitFor - repeats', async t => {
	t.plan(3);

	let i = 3;
	await waitFor(() => {
		t.assert.ok(true);
		return --i ? null : {};
	});
});

test('waitFor - fast path', async t => {
	t.plan(1);
	let pass = true;
	sleep(5).then(() => {
		pass = false;
	});
	// should not repeat
	await waitFor(() => true, 100).then(() => {
		t.assert.strictEqual(pass, true);
	});
});

test('batch - basic', async () => {
	const process = batch(xs => Promise.resolve(xs.map(x => 2 ** x)), { delay: 1 });
	assert.deepEqual(await Promise.all([process(1), process(2), process(3)]), [2, 4, 8]);
});

test('batch - erroring all', async () => {
	const process = batch(() => Promise.reject(new Error('foo')), { delay: 1 });
	const a = process(1);
	const b = process(2);
	const c = process(3);
	const [errA, errB, errC] = await Promise.all([a, b, c].map(promise => promise.then(() => assert.fail('should reject'), e => e)));
	assert.match(errA.message, /foo/);
	assert.equal(errA, errB, 'rejected with the same error');
	assert.equal(errB, errC, 'rejected with the same error');
});

test('batch - erroring one', async () => {
	const process = batch(xs => Promise.resolve(xs), { delay: 1 });
	assert.equal(await process(1), 1);
	await assert.rejects(process(new Error('foo')), { message: /foo/ });
});

test('batch - fast path', async t => {
	t.plan(1);
	let pass = true;
	sleep(1).then(() => {
		pass = false;
	});
	const process = batch(() => {
		t.assert.strictEqual(pass, true);
	}, { size: 2, delay: 100 });
	process(1);
	await process(2);
});

test('fastAsync - sync', () => {
	assert.equal(fastAsync(function*(a, b, c) {
		return (yield a) + (yield b) + (yield c);
	})(1, 2, 3), 6);
});

test('fastAsync - async', async () => {
	assert.equal(await fastAsync(function*(a, b, c) {
		return (yield a) + (yield b) + (yield c);
	})(Promise.resolve(1), Promise.resolve(2), Promise.resolve(3)), 6);
});

test('fastAsync - mixed (a)sync', async t => {
	t.plan(3);
	const resolved = Promise.resolve();
	await resolved;

	await fastAsync(function*() {
		t.assert.strictEqual(yield Promise.resolve(1), 1);

		let pass = true;
		resolved.then(() => {
			pass = false;
		});

		t.assert.strictEqual((yield 1) + (yield 2), 3);

		t.assert.strictEqual(pass, true, 'yielding non-promises is synchronous');
	})();
});

test('fastAsync - sync throw', () => {
	assert.throws(fastAsync(function*() {
		yield 1;
		throw new Error('foo');
	}), { message: /foo/ });
});

test('fastAsync - async throw', async () => {
	await assert.rejects(fastAsync(function*() {
		yield Promise.resolve();
		throw new Error('foo');
	})(), { message: /foo/ });
});

test('fastAsync - sync rejection', async () => {
	await assert.rejects(fastAsync(function*() {
		yield Promise.reject(new Error('foo'));
		return Promise.resolve();
	})(), { message: /foo/ });
});

test('fastAsync - async rejection', async () => {
	await assert.rejects(fastAsync(function*() {
		yield Promise.resolve();
		yield Promise.reject(new Error('foo'));
		return Promise.resolve();
	})(), { message: /foo/ });
});

test('fastAsync - handle rejection', async t => {
	t.plan(1);
	await fastAsync(function*() {
		try {
			yield Promise.reject(new Error('foo'));
		} catch (e) {
			t.assert.strictEqual(e.message, 'foo');
		}
	})();
});

test('fastAsync - preserves reciever', t => {
	t.plan(2);
	const obj = {
		t: fastAsync(function*() {
			t.assert.strictEqual(this, obj);
			yield 1;
			t.assert.strictEqual(this, obj);
		}),
	};
	obj.t();
});

test('asyncFlow - all sync', () => {
	assert.equal(asyncFlow(
		x => x + 3,
		y => y + 5,
	)(1), 9);
});

test('asyncFlow - all async', async t => {
	t.plan(4);
	t.assert.strictEqual(await asyncFlow(
		async x => { // eslint-disable-line require-await
			t.assert.strictEqual(x, 1);
			return x + 3;
		},
		y => {
			t.assert.strictEqual(y, 4);
			return Promise.resolve(y + 5);
		},
		z => {
			t.assert.strictEqual(z, 9);
			return Promise.resolve(z + 4);
		},
	)(1), 13);
});

test('asyncFlow - sync throw', () => {
	assert.throws(asyncFlow(
		() => 5,
		() => { throw new Error('foo'); },
		() => { assert.fail(); return Promise.resolve(); },
	), { message: /foo/ });
});

test('asyncFlow - async throw', async () => {
	await assert.rejects(asyncFlow(
		() => Promise.resolve(5),
		() => { throw new Error('foo'); },
		() => { assert.fail(); return Promise.resolve(); },
	)(), { message: /foo/ });
});

test('asyncFlow - reject', async () => {
	await assert.rejects(asyncFlow(
		() => Promise.resolve(),
		() => Promise.reject(new Error('foo')),
		() => { assert.fail(); return Promise.resolve(); },
	)(), { message: /foo/ });
});

test('reifyPromise', async () => {
	const x = reifyPromise(Promise.resolve(1));
	assert.equal(x.get() instanceof Promise, true);
	await sleep(1);
	assert.equal(x.get(), 1);
});

test('keyedMutex', async () => {
	const progress = [];
	const fn = keyedMutex(async (key, x) => {
		progress.push(x);
		await sleep(1);
		progress.push(x + 1);
	});
	fn('abc', 1);
	await fn('abc', 10);
	assert.deepEqual(progress, [1, 2, 10, 11]);

	assert.equal(keyedMutex(() => {})(), undefined, 'tolerates returning undefined');
});

test('keyedMutex - multiple keys', async () => {
	const progress = [];
	const fn = keyedMutex(async (key, x) => {
		progress.push(key);
		await Promise.resolve();
		progress.push(x);
	});
	fn(1, 2);
	await fn(10, 11);
	assert.deepEqual(progress, [1, 10, 2, 11]);
});

test('mutex', async () => {
	const progress = [];
	const fn = mutex(async x => {
		progress.push(x);
		await sleep(1);
		progress.push(x + 1);
	});
	fn(1);
	await fn(10);
	assert.deepEqual(progress, [1, 2, 10, 11]);

	assert.equal(mutex(() => {})(), undefined, 'tolerates returning undefined');
});
