import { VISITED_LINKS_PREFIX } from '../constants/storageKeys';
import { Module } from '../core/module';
import { Storage, addURLToHistory, isPrivateBrowsing, isURLVisited } from '../environment';
import { DAY, maybePruneOldEntries, watchForThings } from '../utils';
import { memoize } from '../utils/functional';
import type { Thing } from '../utils/Thing';

export const module: Module<any> = new Module('visitedLinks');

module.moduleName = 'visitedLinksName';
module.category = 'coreCategory';
module.description = 'visitedLinksDesc';
module.hidden = true;
module.alwaysEnabled = true;

const KEEP_DAYS = 30;

// Since Chrome 136, `:visited` only matches links which were clicked on the same site, which leaves out
// visits made by an extension (`history.addUrl` and `tabs.create`).
// So RES keeps its own list of those visits, and colors the posts using the class old Reddit's stylesheet has for this.
// Posts are not checked against the whole browser history, as the class is readable by the page.
const entryStorage = Storage.wrapPrefix(VISITED_LINKS_PREFIX, (): { updateTime: number } => {
	throw new Error('Default value should never be retrieved');
}, undefined, true);

// The same link may have been posted several times
const postsByUrl: Map<string, Thing[]> = new Map();

module.beforeLoad = () => {
	watchForThings(['post'], thing => {
		const url = getUrl(thing);
		postsByUrl.set(url, [...(postsByUrl.get(url) || []), thing]);
		restoreVisited(thing, url);
	}, { immediate: true });
};

module.afterLoad = () => {
	maybePruneOldEntries('visitedLinks', entryStorage, KEEP_DAYS);
};

// Memoized since the link may later be rewritten, e.g. by the `expandoCommentRedirects` option
const getUrl: (thing: Thing) => string = memoize((thing: Thing): string => {
	const link = thing.getPostLink();
	// Reddit replaces `href` with a tracking URL while the link is being clicked
	return new URL(link.getAttribute('data-href-url') || link.href, location.href).href;
});

async function restoreVisited(thing: Thing, url: string) {
	const entry = await entryStorage.getNullable(url);
	if (!entry || (Date.now() - entry.updateTime) > KEEP_DAYS * DAY) return;
	// Clearing the browser history should also reset the link
	if (await isURLVisited(url)) thing.element.classList.add('visited');
}

/*
 * Colors the post as visited if any of the URLs is what its title links to.
 */
export function markVisited(thing: Thing | null | undefined, ...urls: string[]) {
	if (isPrivateBrowsing()) return;
	if (!thing || !thing.isPost()) return;

	const url = getUrl(thing);
	urls = urls.map(v => new URL(v, location.href).href);
	if (!urls.includes(url) && !urls.includes(thing.getPostLink().href)) return;

	entryStorage.set(url, { updateTime: Date.now() });

	for (const { element } of postsByUrl.get(url) || [thing]) element.classList.add('visited');
}

/*
 * As `markVisited`, for links whose content was seen without the browser navigating to them.
 */
export function addVisit(thing: Thing | null | undefined, link: HTMLAnchorElement) {
	addURLToHistory(link.href);
	if (thing && thing.isPost() && link === thing.getPostLink() && getUrl(thing) !== link.href) {
		addURLToHistory(getUrl(thing));
	}
	markVisited(thing, link.href);
}
