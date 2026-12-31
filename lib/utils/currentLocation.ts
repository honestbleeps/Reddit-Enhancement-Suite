import { once, memoize } from './functional';
import type { Memoized } from './functional';
import { waitForEvent } from './dom';
import { appPageTypes, regexes } from './location';
import type { AppType, PageType } from './location';

export function matchesPageLocation(includes: Array<PageType | AppType | RegExp>, excludes: Array<PageType | AppType | RegExp> = []): boolean {
	const isString = (x: string | RegExp): boolean => typeof x === 'string';
	const [includeStrings, includeRegExps]: any = [includes.filter(isString), includes.filter(x => !isString(x))];
	const [excludeStrings, excludeRegExps]: any = [excludes.filter(isString), excludes.filter(x => !isString(x))];

	return (
		!excludes.length ||
		!(isPageType(...excludeStrings) || isAppType(...excludeStrings) || matchesPageRegex(...excludeRegExps))
	) && (
		!includes.length ||
		(isPageType(...includeStrings) || isAppType(...includeStrings) || matchesPageRegex(...includeRegExps))
	);
}

export const appType: () => AppType = once((): AppType => {
	if (document.documentElement.hasAttribute('res-options')) {
		return 'options';
	}
	if (document.documentElement.getAttribute('xmlns')) {
		return 'r2';
	}
	return 'd2x';
});

export function isAppType(...types: AppType[]): boolean {
	const thisApp = appType();
	return types.some(type => type === thisApp);
}

export const pageType: Memoized<() => PageType | null | undefined> = memoize((): PageType | null | undefined => {
	waitForEvent(document, 'reddit.urlChanged').then(() => {
		pageType.cache.clear();
	});
	const spec = appPageTypes[appType()];
	return spec.pageTypes.find(pageType => regexes[pageType].test(location.pathname)) || spec.default;
});

export function matchesPageRegex(...regexps: RegExp[]): boolean {
	return regexps.some(regex => regex.test(location.pathname));
}

// Old Reddit never changes page without reloading, but the current site does
function perPage<T>(fn: () => T): () => T {
	const byPath: Memoized<(path: string) => T> = memoize(() => fn());
	const first = once(fn);
	return () => isAppType('d2x') ? byPath(location.pathname) : first();
}

export const currentSubreddit: () => string | undefined = perPage((): string | undefined => {
	const match = location.pathname.match(regexes.subreddit);
	if (match) return match[1];
});

export function isCurrentSubreddit(...subreddits: string[]): boolean {
	const sub = (currentSubreddit() || '').toLowerCase();
	if (!sub) return false;
	return subreddits.some(v => v.toLowerCase() === sub);
}

export const currentMultireddit: () => string | void = perPage((): string | void => {
	const match = location.pathname.match(regexes.multireddit);
	if (match) return match[1];
});

export function isCurrentMultireddit(...multireddits: string[]): boolean {
	const multi = (currentMultireddit() || '').toLowerCase();
	if (!multi) return false;
	return multireddits.some(v => v.toLowerCase() === multi);
}

export const currentDomain: () => string | void = perPage((): string | void => {
	const match = location.pathname.match(regexes.domain);
	if (match) return match[1];
});

export const currentUserProfile: () => string | void = perPage((): string | void => {
	const match = location.pathname.match(regexes.profile);
	if (match) return match[1];
});

export function isPageType(...types: PageType[]): boolean {
	const thisPage = pageType();
	return types.some(type => type === thisPage);
}

export const inQuarantinedSubreddit: () => boolean = once(() => document.body.classList.contains('quarantine'));
