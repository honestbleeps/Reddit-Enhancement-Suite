import { isLastNodeInDOM } from './dom';
import { downcast } from './downcast';
import { Thing } from './Thing';

// Set by Reddit (seen on saved pages, December 2026)
const POST = 'shreddit-post';

/**
 * A post on the current Reddit site ("shreddit"), where nearly everything about a post is in the attributes of its element.
 * Only what filters need is supported; `Thing.from` never returns these, so modules made for old Reddit don't encounter them.
 */
export class ShredditPost extends Thing {
	constructor(post: HTMLElement) {
		// In feeds, the wrapper is what must be hidden in order to not leave a gap
		super(undefined, post.closest('article') || post, post);
	}

	_get(name: string): string { return this.entry.getAttribute(name) || ''; }

	_getNumber(name: string): number | null | undefined {
		const number = parseInt(this._get(name), 10);
		return isNaN(number) ? undefined : number;
	}

	_getLink(name: string): HTMLAnchorElement | null | undefined {
		const href = this._get(name);
		if (!href) return;
		const a = document.createElement('a');
		a.href = href;
		return a;
	}

	isPost(): boolean { return true; }
	isComment(): boolean { return false; }
	isSelfPost(): boolean { return this._get('post-type') === 'text'; }
	isLinkPost(): boolean { return !this.isSelfPost(); }

	getFullname(): string { return this._get('id'); }
	getTitle(): string { return this._get('post-title'); }
	getTitleElement(): HTMLAnchorElement | null | undefined { return (this.entry.querySelector('a[slot="title"]') as any); }
	getTextBody(): HTMLElement | null | undefined { return this.entry.querySelector<HTMLElement>('[slot="text-body"]'); }
	getPostLink(): HTMLAnchorElement { return (this._getLink('content-href') as any); }
	getPostUrl(): string { return this.getPostLink().href; }
	getCommentsLink(): HTMLAnchorElement | null | undefined { return this._getLink('permalink'); }
	getCommentPermalink(): HTMLAnchorElement | null | undefined { return this.getCommentsLink(); }
	getAuthor(): string | null | undefined { return this._get('author') || undefined; }
	getSubreddit(): string | null | undefined { return this._get('subreddit-name') || undefined; }
	getPostDomain(): string { return this._get('domain') || 'reddit.com'; }
	getScore(): number | null | undefined { return this._getNumber('score'); }
	getCommentCount(): number | null | undefined { return this._getNumber('comment-count'); }
	getPostFlairElement(): HTMLElement | null | undefined { return this.entry.querySelector<HTMLElement>('shreddit-post-flair'); }
	getPostFlairText(): string { return super.getPostFlairText().trim(); }

	getTimestamp(): Date | null | undefined {
		// E.g. `2026-12-29T14:38:28.683000+0000`, which isn't in the format that all browsers must support
		const date = new Date(this._get('created-timestamp').replace(/(\.\d{3})\d*/, '$1').replace(/([+-]\d\d)(\d\d)$/, '$1:$2'));
		return isNaN(date.getTime()) ? undefined : date;
	}

	isNSFW(): boolean { return this.entry.hasAttribute('nsfw'); }
	isSpoiler(): boolean { return this.entry.hasAttribute('spoiler'); }
	isLocked(): boolean { return this.entry.hasAttribute('locked'); }

	_isVoted(direction: 'upvote' | 'downvote'): boolean {
		const button = this.entry.shadowRoot && this.entry.shadowRoot.querySelector(`button[${direction}]`);
		return !!button && button.getAttribute('aria-pressed') === 'true';
	}

	isUpvoted(): boolean { return this._isVoted('upvote'); }
	isDownvoted(): boolean { return this._isVoted('downvote'); }
	isUnvoted(): boolean { return !this.isUpvoted() && !this.isDownvoted(); }

	// Whether the page is about this post, as opposed to listing it
	isOwnPage(): boolean {
		const id = this.getFullname().replace(/^t3_/, '');
		return !!id && location.pathname.split('/').includes(id) && location.pathname.includes('/comments/');
	}
}

/**
 * Reddit changes page without reloading, so `onPage` is called each time the path changes; before `onPost` is called for the new posts.
 */
export function watchForShredditPosts({ onPost, onGone, onPage }: {
	onPost: (post: ShredditPost) => void,
	onGone: (post: ShredditPost) => void,
	onPage: () => void,
}) {
	const known: Map<Element, { id: string, post: ShredditPost }> = new Map();
	const elements = document.getElementsByTagName(POST);
	let path = location.pathname;

	function scan() {
		if (path !== location.pathname) {
			path = location.pathname;
			onPage();
		}

		for (const [element, { id, post }] of known) {
			// The page may use the same element for another post
			if (element.isConnected && element.id === id && post.element.contains(element)) continue;
			known.delete(element);
			onGone(post);
		}

		for (const element of elements) {
			if (known.has(element)) continue;
			// Wait until the browser has read all of the post
			if (document.readyState === 'loading' && isLastNodeInDOM(element)) continue;
			const post = new ShredditPost(downcast(element, HTMLElement));
			known.set(element, { id: element.id, post });
			onPost(post);
		}
	}

	// The callback runs before the new posts are painted
	new MutationObserver(scan).observe(document, { childList: true, subtree: true, attributes: true, attributeFilter: ['permalink'] });
	document.addEventListener('DOMContentLoaded', scan);
	window.addEventListener('popstate', scan);
	scan();
}
