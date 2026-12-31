/* @flow */

import assert from 'node:assert/strict';
import test from 'node:test';

import { loadModule } from '../../environment/foreground/__tests__/helpers/loadModule.js';

const DAY = 24 * 60 * 60 * 1000;
const IMAGE = 'https://i.redd.it/image.png';

function createPost(href, { trackingUrl } = {}) {
	const classes = new Set();
	const link = { href: trackingUrl || href, getAttribute: () => (trackingUrl ? href : null) };
	return {
		link,
		isPost: () => true,
		getPostLink: () => link,
		element: { classList: { add: v => classes.add(v) } },
		isVisited: () => classes.has('visited'),
	};
}

async function load({ posts, stored = {}, history = [], isPrivate = false }) {
	const state = { stored, history, isPrivate, watcher: () => {} };
	const exports = await loadModule(new URL('../visitedLinks.js', import.meta.url), {
		'../core/module': 'export class Module {}',
		'../environment': `
			const state = globalThis.__visitedLinksTest;
			export const Storage = {
				wrapPrefix: () => ({
					getNullable: async key => state.stored[key] || null,
					set: (key, value) => { state.stored[key] = value; },
				}),
			};
			export const addURLToHistory = url => { if (!state.isPrivate) state.history.push(url); };
			export const isPrivateBrowsing = () => state.isPrivate;
			export const isURLVisited = async url => state.history.includes(url);
		`,
		'../utils': `
			export const DAY = ${DAY};
			export const maybePruneOldEntries = () => {};
			export const watchForThings = (types, callback) => { globalThis.__visitedLinksTest.watcher = callback; };
		`,
	}, { __visitedLinksTest: state, location: { href: 'https://old.reddit.com/' } });
	exports.module.beforeLoad();
	for (const post of posts) state.watcher(post);
	await new Promise(res => { setTimeout(res); });
	return { ...exports, ...state };
}

test('expanding a post marks every post with the same link, and records the visit', async () => {
	const posts = [createPost(IMAGE), createPost(IMAGE), createPost('https://example.com/')];
	const { addVisit, stored, history } = await load({ posts });
	addVisit(posts[0], posts[0].link);
	assert.deepEqual(posts.map(v => v.isVisited()), [true, true, false]);
	assert.deepEqual(Object.keys(stored), [IMAGE]);
	assert.deepEqual(history, [IMAGE]);
});

test('uses the real link when Reddit or RES has rewritten it', async () => {
	const post = createPost(IMAGE, { trackingUrl: 'https://out.reddit.com/abc' });
	const { addVisit, stored, history } = await load({ posts: [post] });
	post.link.href = 'https://example.com/rewritten';
	addVisit(post, post.link);
	assert.equal(post.isVisited(), true);
	assert.deepEqual(Object.keys(stored), [IMAGE]);
	assert.ok(history.includes(IMAGE));
});

test('a link inside a post does not mark the post', async () => {
	const post = createPost('https://old.reddit.com/r/a/comments/b/');
	const { addVisit, stored, history } = await load({ posts: [post] });
	addVisit(post, createPost(IMAGE).link);
	assert.equal(post.isVisited(), false);
	assert.deepEqual(stored, {});
	assert.deepEqual(history, [IMAGE]);
});

test('relative links match', async () => {
	const post = createPost('https://old.reddit.com/r/a/comments/b/');
	const { markVisited } = await load({ posts: [post] });
	markVisited(post, '/r/a/comments/b/');
	assert.equal(post.isVisited(), true);
});

test('restores only recent visits recorded by RES which are still in the history', async () => {
	const names = ['restored', 'expired', 'cleared', 'unrecorded'];
	const urls = names.map(v => `https://example.com/${v}`);
	const posts = urls.map(v => createPost(v));
	const recent = { updateTime: Date.now() - DAY };
	await load({
		posts,
		stored: { [urls[0]]: recent, [urls[1]]: { updateTime: Date.now() - 31 * DAY }, [urls[2]]: recent },
		history: [urls[0], urls[1], urls[3]],
	});
	assert.deepEqual(posts.map(v => v.isVisited()), [true, false, false, false]);
});

test('records nothing in private browsing', async () => {
	const post = createPost(IMAGE);
	const { addVisit, stored, history } = await load({ posts: [post], isPrivate: true });
	addVisit(post, post.link);
	assert.equal(post.isVisited(), false);
	assert.deepEqual(stored, {});
	assert.deepEqual(history, []);
});
