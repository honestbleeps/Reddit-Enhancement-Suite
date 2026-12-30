/* @flow */

import assert from 'node:assert/strict';
import test from 'node:test';

import { generateState, isExpectedRedirect, validateAuthResponse } from '../authFlow.js';

const redirectUri = 'https://redditenhancementsuite.com/oauth';

test('generateState creates random 256-bit hex values', () => {
	const first = generateState();
	const second = generateState();

	assert.match(first, /^[0-9a-f]{64}$/);
	assert.notEqual(first, second);
});

test('isExpectedRedirect requires the exact redirect origin and path', () => {
	assert.equal(isExpectedRedirect(`${redirectUri}#access_token=token`, redirectUri), true);
	assert.equal(isExpectedRedirect(`${redirectUri}/other#access_token=token`, redirectUri), false);
	assert.equal(isExpectedRedirect('https://redditenhancementsuite.com.evil.example/oauth#access_token=token', redirectUri), false);
});

test('validateAuthResponse accepts a matching state', () => {
	const responseUrl = `${redirectUri}#access_token=token&state=expected`;
	assert.equal(validateAuthResponse(responseUrl, redirectUri, 'expected'), responseUrl);
});

test('validateAuthResponse rejects missing or mismatched state', () => {
	assert.throws(
		() => validateAuthResponse(`${redirectUri}#access_token=token`, redirectUri, 'expected'),
		{ message: 'Authorization response state did not match.' },
	);
	assert.throws(
		() => validateAuthResponse(`${redirectUri}#access_token=token&state=other`, redirectUri, 'expected'),
		{ message: 'Authorization response state did not match.' },
	);
});
