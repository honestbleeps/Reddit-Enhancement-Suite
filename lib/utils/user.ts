import { once } from './functional';
import { ajax } from '../environment';
import type { CurrentRedditUser, RedditAccount } from '../types/reddit';
import { MINUTE } from './time';
import { regexes } from './location';
import { isAppType } from './currentLocation';
import * as string from './string';

export const isLoggedIn: () => boolean | void = once(() => {
	if (loggedInUser()) {
		return true;
	} else if (document.querySelector('header a[href^="/message/inbox"]')) {
		return true;
	}
});

export const loggedInUser: () => string | undefined = once((): string | undefined => documentLoggedInUser(document));

export const documentLoggedInUser = (document: Document | Element): string | undefined => {
	if (isAppType('d2x')) {
		// The first text node in the user button contains the username
		const findFirstTextNode = (e: Element): Array<ChildNode> => [...e.childNodes].filter(v => v.nodeType === 3).concat(...[...e.children].map(findFirstTextNode));
		const button = document.querySelector('#USER_DROPDOWN_ID > *');
		const username = button && findFirstTextNode(button)[0];
		return (username && username.textContent) as string | undefined;
	}

	const link: HTMLAnchorElement | null | undefined = (document.querySelector('#header-bottom-right > span.user > a') as any);
	if (!link || link.classList.contains('login-required')) return;
	const profile = regexes.profile.exec(link.pathname);
	if (profile) {
		return profile[1];
	}
};

export const isModeratorAnywhere: () => boolean = once((): boolean => !!(document.getElementById('modmail') || document.querySelector<Element>('[href="/r/mod/"]')));

export const loggedInUserHash: () => Promise<string | null | undefined> = once(async (): Promise<string | null | undefined> => {
	const hashEle = document.querySelector('[name=uh]');
	if (hashEle instanceof HTMLInputElement) {
		return hashEle.value;
	}

	const userInfo = await loggedInUserInfo();
	return userInfo && userInfo.data && userInfo.data.modhash;
});

export const loggedInUserInfo: () => Promise<CurrentRedditUser | undefined> = once((): Promise<CurrentRedditUser | undefined> =>
	!isLoggedIn() ? Promise.resolve(undefined) : (ajax({ url: '/api/me.json', type: 'json' }) as Promise<any>)
		.then(data => data.data && data.data.modhash ? data : undefined));

const usernameRE = /(?:u|user)\/([\w\-]{3,20}(?![\w\-]))/;

export const usernameSelector: string = [
	'.contents .author',
	'p.tagline a.author',
	'#friend-table span.user a',
	'.sidecontentbox .author',
	'div.md a[href^="/u/"]:not([href*="/m/"])',
	'div.md a[href*="reddit.com/u/"]:not([href*="/m/"])',
	'.usertable a.author',
	'.parent > a.author',
	'.usertable span.user a',
	'div.wiki-page-content .author',
	'.Post__authorLink', // Newish profile page
].join(', ');

export function getUsernameFromLink(element: HTMLElement): string | null | undefined {
	if (!(element instanceof HTMLAnchorElement)) return;

	const { href, origin } = element;

	// The link should refer to this site
	if (!location.origin.endsWith(origin.split('.').slice(-2).join('.'))) return;

	const [, username] = href.match(usernameRE) || [];
	if (username) return username;
}

export function getUserInfo(username: string | null | undefined = loggedInUser()): Promise<RedditAccount> {
	if (!username) {
		return Promise.reject(new Error('getUserInfo: null/undefined username'));
	}

	return ajax({
		url: string.encode`/user/${username}/about.json`,
		type: 'json',
		cacheFor: 10 * MINUTE,
	}) as Promise<any>;
}
