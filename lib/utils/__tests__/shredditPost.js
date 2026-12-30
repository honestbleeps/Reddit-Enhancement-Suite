/* @flow */

import assert from 'node:assert/strict';
import test from 'node:test';

import { loadModule } from '../../environment/foreground/__tests__/helpers/loadModule.js';

async function createPost(attributes, pathname = '/r/example/') {
	const { ShredditPost } = await loadModule(new URL('../shredditPost.js', import.meta.url), {
		'./dom': 'export const isLastNodeInDOM = () => false;',
		'./flow': 'export const downcast = value => value;',
		'./Thing': 'export class Thing { constructor(token, element, entry) { this.element = element; this.entry = entry; } }',
	}, { location: { pathname } });
	const element = {
		closest: () => null,
		getAttribute: name => attributes[name] ?? null,
		hasAttribute: name => Object.hasOwn(attributes, name),
	};
	return new ShredditPost(element);
}

test('reads what filters need from the attributes of a post', async () => {
	const post = await createPost({
		id: 't3_abc123',
		author: 'someone',
		'comment-count': '3',
		'created-timestamp': '2026-12-29T14:38:28.683000+0000',
		domain: 'self.example',
		'post-title': 'A title',
		'post-type': 'text',
		score: '0',
		'subreddit-name': 'example',
		nsfw: '',
	});
	assert.equal(post.getAuthor(), 'someone');
	assert.equal(post.getCommentCount(), 3);
	assert.equal(post.getPostDomain(), 'self.example');
	assert.equal(post.getScore(), 0);
	assert.equal(post.getSubreddit(), 'example');
	assert.equal(post.getTimestamp().toISOString(), '2026-12-29T14:38:28.683Z');
	assert.equal(post.getTitle(), 'A title');
	assert.equal(post.isSelfPost(), true);
	assert.equal(post.isLinkPost(), false);
	assert.equal(post.isNSFW(), true);
	assert.equal(post.isSpoiler(), false);
});

test('missing numbers and dates are not mistaken for values', async () => {
	const post = await createPost({});
	assert.equal(post.getScore(), undefined);
	assert.equal(post.getCommentCount(), undefined);
	assert.equal(post.getTimestamp(), undefined);
});

test('a post is only on its own page when the address has its id', async () => {
	assert.equal((await createPost({ id: 't3_abc123' }, '/r/example/comments/abc123/a_title/')).isOwnPage(), true);
	assert.equal((await createPost({ id: 't3_abc123' }, '/r/example/comments/zzz999/a_title/')).isOwnPage(), false);
	assert.equal((await createPost({ id: 't3_abc123' }, '/r/abc123/')).isOwnPage(), false);
});
