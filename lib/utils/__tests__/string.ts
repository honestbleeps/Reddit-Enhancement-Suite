import assert from 'node:assert/strict';
import test from 'node:test';

import { areSimilar, editDistance, encode, safe, toFilename } from '../string.ts';

test('encode', () => {
	assert.equal(
		encode`https://example.com?url=${'https://reddit.com/r/resissues+enhancement'}`,
		'https://example.com?url=https%3A%2F%2Freddit.com%2Fr%2Fresissues%2Benhancement',
	);
});

test('safe', () => {
	assert.deepEqual(
		safe('foo'),
		{ __safe__: 'foo' },
	);
});

test('editDistance', () => {
	assert.equal(editDistance('', ''), 0);
	assert.equal(editDistance('', 'abc'), 3);
	assert.equal(editDistance('kitten', 'sitting'), 3);
	assert.equal(editDistance('flaw', 'lawn'), 2);
});

test('areSimilar', () => {
	assert.equal(areSimilar('A photo of my cat sleeping', 'A photo of my cat sleeping.'), true);
	assert.equal(areSimilar('A photo of my cat', 'A photo of my dog'), false);
});

test('toFilename', () => {
	assert.equal(toFilename('Top 10 photos of 2026 #1'), 'Top 10 photos of 2026 #1');
	assert.equal(toFilename('What? A/B "test": <1>'), 'What AB test 1');
	assert.equal(toFilename('Good morning 😀 👩‍👩‍👧 ❤️'), 'Good morning');
	assert.equal(toFilename('🏴󠁧󠁢󠁥󠁮󠁧󠁿🇬🇧😀'), '');
	assert.equal(toFilename('...hidden'), 'hidden');
	assert.equal(toFilename('a'.repeat(300)).length, 200);
	assert.equal(toFilename('é'.repeat(300)), 'é'.repeat(100));
	assert.equal(toFilename(`a${'é'.repeat(300)}`), `a${'é'.repeat(99)}`);
});
