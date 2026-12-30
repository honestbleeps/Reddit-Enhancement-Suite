/* @flow */

import assert from 'node:assert/strict';
import test from 'node:test';

import {
	regexes,
	execRegexes,
	isEmptyLink,
} from '../location.js';

function testMatches(name, regex, matches) {
	test(name, () => {
		for (const m of matches) {
			const [str, ...captureGroups] = [].concat(m);
			assert.match(str, regex); // for better error reporting when tests fail
			assert.deepEqual(regex.exec(str).slice(1), captureGroups, str);
		}
	});
}

function testExecMatches(name, execRegex, matches) {
	test(name, () => {
		for (const m of matches) {
			const [str, ...captureGroups] = [].concat(m);
			// TODO: better error reporting when tests fail
			assert.deepEqual(execRegex(str).slice(1), captureGroups, str);
		}
	});
}

function testDoesntMatch(name, regex, strings) {
	test(name, () => {
		for (const str of strings) {
			assert.equal(regex.test(str), false);
		}
	});
}

testMatches('frontpage', regexes.frontpage, [
	'/',
	'/hot',
	'/new',
	'/rising',
	'/controversial',
	'/top',
]);

testMatches('comments regex', regexes.comments, [
	['/r/aww/comments/4ooe2m/', 'aww', undefined, '4ooe2m'],
	['/r/aww/comments/4ooe2m', 'aww', undefined, '4ooe2m'],
	['/user/Shitty_Watercolour/comments/63tmon/', undefined, 'user/Shitty_Watercolour', '63tmon'],
	['/user/Shitty_Watercolour/comments/63tmon', undefined, 'user/Shitty_Watercolour', '63tmon'],
	['/comments/4ooe2m/', undefined, undefined, '4ooe2m'],
	['/comments/4ooe2m', undefined, undefined, '4ooe2m'],
	['/r/softwaregore/comments/5j23v3/handling_of_unicode_characters_ดดด/', 'softwaregore', undefined, '5j23v3'],
]);

testExecMatches('comments execRegex', execRegexes.comments, [
	['/r/aww/comments/4ooe2m/', 'aww', '4ooe2m'],
	['/r/aww/comments/4ooe2m', 'aww', '4ooe2m'],
	['/user/Shitty_Watercolour/comments/63tmon/', 'u_Shitty_Watercolour', '63tmon'],
	['/user/Shitty_Watercolour/comments/63tmon', 'u_Shitty_Watercolour', '63tmon'],
	['/comments/4ooe2m/', undefined, '4ooe2m'],
	['/comments/4ooe2m', undefined, '4ooe2m'],
	['/r/softwaregore/comments/5j23v3/handling_of_unicode_characters_ดดด/', 'softwaregore', '5j23v3'],
]);

testDoesntMatch('comments regex shouldn\'t match', regexes.comments, [
	'/comments/',
	'/comments',
	'/r/reddit.com/comments',
]);

testMatches('commentsLinklist regex', regexes.commentsLinklist, [
	['/r/aww/comments', 'r/aww/'],
	['/r/aww/comments/', 'r/aww/'],
	['/user/Shitty_Watercolour/comments/', 'user/Shitty_Watercolour/'],
	['/user/Shitty_Watercolour/comments', 'user/Shitty_Watercolour/'],
	['/r/enhancement+resissues/comments', 'r/enhancement+resissues/'],
	['/comments', undefined],
]);

testDoesntMatch('commentsLinklist regex shouldn\'t match', regexes.commentsLinklist, [
	'/r/aww/comments/4ooe2m/',
	'/comments/4ooe2m',
	'/user/Shitty_Watercolour/comments/63tmon/',
]);

testMatches('inbox regex', regexes.inbox, [
	['/message/inbox', undefined],
	['/message/unread/', undefined],
	['/message/messages/5lohsg', undefined],
	['/message/moderator', undefined],
	['/r/restests/message/moderator/', 'restests'],
	['/r/restests/message/moderator/inbox', 'restests'],
]);

testMatches('profile regex', regexes.profile, [
	['/user/-test-', '-test-', undefined],
	['/user/example/', 'example', undefined],
	['/user/example/submitted', 'example', 'submitted'],
	['/user/example/comments/', 'example', 'comments'],
]);

testDoesntMatch('profile regex doesn\'t match', regexes.profile, [
	'/user/example/m/res',
]);


testMatches('profileCommentsPage regex', regexes.profileCommentsPage, [
	['/user/Shitty_Watercolour/comments/60p3ai/hey_reddit_im_painting_your_favourite_comments/', 'Shitty_Watercolour', '60p3ai'],
	['/user/Shitty_Watercolour/comments/63tmon', 'Shitty_Watercolour', '63tmon'],
]);

testDoesntMatch('profileCommentsPage regex doesn\'t match', regexes.profileCommentsPage, [
	'/user/example/comments',
	'/user/example/comments/',
]);

testMatches('profile2x regex', regexes.profile2x, [
	['/user/example', 'example', undefined],
	['/user/example/', 'example', undefined],
	['/user/example/posts', 'example', 'posts'],
	['/user/example/posts/', 'example', 'posts'],
	['/user/example/comments', 'example', 'comments'],
	['/user/example/comments/', 'example', 'comments'],
]);

testDoesntMatch('profile2x regex doesn\'t match', regexes.profile2x, [
	'/user/example/m/res',
]);

testMatches('submit page regex', regexes.submit, [
	['/submit', undefined],
	['/submit/', undefined],
	['/r/enhancement/submit', 'enhancement'],
	['/r/enhancement+resissues/submit/', 'enhancement+resissues'],
	['/r/reddit.com/submit', 'reddit.com'],
]);

testMatches('prefs regex', regexes.prefs, [
	'/prefs',
	'/prefs/apps',
]);

testMatches('account activity regex', regexes.account, [
	'/account-activity',
	'/account-activity/',
]);

testMatches('wiki regex', regexes.wiki, [
	['/wiki', undefined],
	['/wiki/', undefined],
	['/r/enhancement/wiki/', 'enhancement'],
	['/r/enhancement/wiki/index', 'enhancement'],
	['/r/reddit.com/wiki/index', 'reddit.com'],
]);

testMatches('stylesheet regex', regexes.stylesheet, [
	['/r/enhancement/about/stylesheet', 'enhancement'],
	['/r/enhancement/about/stylesheet/', 'enhancement'],
	['/r/reddit.com/about/stylesheet/', 'reddit.com'],
]);

testMatches('search regex', regexes.search, [
	'/search',
	'/search/',
	'/r/enhancement+resissues/search',
	'/r/reddit.com/search',
	'/r/reddit.com/search',
	'/user/example/m/res/search',
	'/me/m/res/search',
	'/domain/i.redd.it/search',
	'/domain/imgur.com/search',
]);

testMatches('comment permalink regex', regexes.commentPermalink, [
	['/r/aww/comments/4ooe2m/fetch_its_happening/d4eajbv', 'aww', '4ooe2m', 'd4eajbv'],
	['/r/aww/comments/4ooe2m/fetch_its_happening/d4eajbv/', 'aww', '4ooe2m', 'd4eajbv'],
	['/r/aww/comments/4ooe2m//d4eajbv', 'aww', '4ooe2m', 'd4eajbv'],
	['/comments/4ooe2m/fetch_its_happening/d4eajbv', undefined, '4ooe2m', 'd4eajbv'],
	['/comments/4ooe2m//d4eajbv', undefined, '4ooe2m', 'd4eajbv'],
	['/r/reddit.com/comments/kfwcq/hey_guys_and_gals_just_remember_everythings_going/c35ip60', 'reddit.com', 'kfwcq', 'c35ip60'],
	['/r/softwaregore/comments/5j23v3/handling_of_unicode_characters_ดดด/dbdnst0/', 'softwaregore', '5j23v3', 'dbdnst0'],
]);

testDoesntMatch('comment permalink regex doesn\'t match', regexes.commentPermalink, [
	'/comments',
	'/r/aww/comments/4ooe2m/',
	'/comments/4ooe2m',
]);

testMatches('duplicate regex', regexes.duplicates, [
	['/r/aww/duplicates/400e2m', '400e2m'],
]);

testMatches('subreddit regex', regexes.subreddit, [
	['/r/Enhancement', 'Enhancement'],
	['/r/Enhancement/', 'Enhancement'],
	['/r/reddit.com', 'reddit.com'],
	['/r/enhancement+resissues', 'enhancement+resissues'],
	['/r/de', 'de'], // short (< 3 char) subreddit names
]);

testMatches('subreddit about page regex', regexes.subredditAbout, [
	['/r/enhancement/about/stylesheet', 'enhancement'],
	['/r/enhancement/about/stylesheet/', 'enhancement'],
	['/r/reddit.com/about/rules/', 'reddit.com'],
]);

testDoesntMatch('subreddit about page regex doesn\'t match', regexes.subredditAbout, [
	'/r/restests/about/modqueue',
	'/r/restests/about/reports',
	'/r/restests/about/spam',
	'/r/restests/about/unmoderated',
	'/r/restests/about/edited',
]);

testMatches('modqueue regex', regexes.modqueue, [
	['/r/restests/about/modqueue', 'restests'],
	['/r/restests/about/modqueue/', 'restests'],
	['/r/reddit.com/about/modqueue', 'reddit.com'],
	['/r/restests/about/reports', 'restests'],
	['/r/restests/about/spam', 'restests'],
	['/r/restests/about/unmoderated', 'restests'],
	['/r/restests/about/edited', 'restests'],
	['/r/restests+enhancement/about/edited', 'restests+enhancement'],
]);

testMatches('multireddit regex', regexes.multireddit, [
	['/user/example/m/res', 'user/example/m/res'],
	['/user/example/m/res/new', 'user/example/m/res'],
	['/me/m/res', 'me/m/res'],
	['/me/m/res/new', 'me/m/res'],
	['/me/f/all', 'me/f/all'],
	['/me/f/all/new', 'me/f/all'],
]);

testMatches('domain regex', regexes.domain, [
	['/domain/youtube.com', 'youtube.com'],
	['/domain/imgur.com/', 'imgur.com'],
]);

testMatches('compose message regex', regexes.composeMessage, [
	['/message/compose', undefined],
	['/message/compose/', undefined],
	['/r/restests/message/compose', 'restests'],
	['/r/restests+enhancement/message/compose', 'restests+enhancement'],
	['/r/reddit.com/message/compose', 'reddit.com'],
]);

testMatches('live threads regex', regexes.liveThread, [
	['/live/xfnm2cpgtxgc', 'xfnm2cpgtxgc'],
	['/live/xfnm2cpgtxgc/', 'xfnm2cpgtxgc'],
	['/live/xfnm2cpgtxgc/updates/b35a0734-6357-11e6-9c60-0e77456c95c3', 'xfnm2cpgtxgc'],
	['/live/xfnm2cpgtxgc/updates/b35a0734-6357-11e6-9c60-0e77456c95c3/', 'xfnm2cpgtxgc'],
	['/live/createpgtxgc', 'createpgtxgc'],
]);

testDoesntMatch('liveThread regex doesn\'t match', regexes.liveThread, [
	'/live',
	'/live/',
	'/live/create',
	'/live/create/',
]);

test('isEmptyLink', () => {
	const link = (href: ?string): any => ({ getAttribute: () => href });
	assert.equal(isEmptyLink(link(null)), true);
	assert.equal(isEmptyLink(link('#')), true);
	assert.equal(isEmptyLink(link('javascript:void(0)')), true); // eslint-disable-line no-script-url
	assert.equal(isEmptyLink(link('JavaScript:void(0)')), true); // eslint-disable-line no-script-url
	assert.equal(isEmptyLink(link('data:text/html,foo')), true);
	assert.equal(isEmptyLink(link('VBScript:foo')), true);
	assert.equal(isEmptyLink(link('https://www.reddit.com/')), false);
	assert.equal(isEmptyLink(link('/r/RESissues')), false);
	assert.equal(isEmptyLink(link('#foo')), false);
	assert.equal(isEmptyLink(link('')), false);
});
