import { html } from './string';

// Reddit uses the same menu for both: under the profile picture when logged in, and under "…" when logged out.
// It's filled in the first time that it's opened.
const MENU = 'user-drawer-content';
const MENU_BUTTON = 'expand-user-drawer-button';

const getIcon = () => html`
	<span style="display: flex"><svg fill="none" height="20" width="20" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" viewBox="0 0 20 20" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
		<path d="M2 5h9M16 5h2M2 10h2M9 10h9M2 15h7M14 15h4"></path><circle cx="13.5" cy="5" r="2.2"></circle><circle cx="6.5" cy="10" r="2.2"></circle><circle cx="11.5" cy="15" r="2.2"></circle>
	</svg></span>
`;

const getTexts = (element: Node): Array<Node> => [...element.childNodes].flatMap(node =>
	node.nodeType === Node.TEXT_NODE ? (node.textContent || '').trim() ? [node] : [] : getTexts(node),
);

// Copy the look of one of Reddit's items, without what makes it act as that item
function createItem(like: HTMLAnchorElement, id: string, text: string, href: string): HTMLElement {
	const link: HTMLAnchorElement = (like.cloneNode(true) as any);
	for (const element of [link, ...link.querySelectorAll<HTMLElement>('*')]) {
		for (const name of element.getAttributeNames()) {
			if (!['class', 'style', 'rpl', 'role', 'slot', 'tabindex'].includes(name) && !element.closest('svg')) element.removeAttribute(name);
		}
	}
	link.href = href;

	const [icon, ...otherIcons] = [...link.querySelectorAll('svg')];
	if (icon) icon.replaceWith(getIcon());
	for (const other of otherIcons) other.remove();

	const [label, ...details] = getTexts(link);
	if (label) label.textContent = text;
	else link.append(text);
	for (const detail of details) detail.textContent = '';

	const item = document.createElement('li');
	const likeItem = like.closest('li');
	if (likeItem) {
		item.className = likeItem.className;
		item.setAttribute('role', likeItem.getAttribute('role') || 'presentation');
	}
	item.id = id;
	item.append(link);
	return item;
}

/**
 * Adds an item below Reddit's own "Settings" when logged in, or last when logged out (as there is no "Settings" then).
 */
export function addToShredditUserMenu({ id, text, href, onClick }: { id: string, text: string, href: string, onClick: () => void }) {
	let placedAfter: HTMLElement | null | undefined;

	function place() {
		const menu = document.getElementById(MENU);
		if (!menu) return;

		const links = [...menu.querySelectorAll<HTMLAnchorElement>('a[href]')].filter(a => !a.closest(`#${id}`) && getTexts(a).length);
		const like = links.find(a => (/^\/settings\/?$/).test(new URL(a.href, location.origin).pathname)) || links.at(-1);
		if (!like) return;

		const existing = document.getElementById(id);
		if (existing) {
			if (placedAfter === like) return;
			existing.remove();
		}

		// Links may be in wrappers, e.g. for lists and for Reddit's statistics
		let sibling: HTMLElement = like;
		while (sibling.parentElement && sibling.parentElement !== menu && sibling.parentElement.childElementCount === 1) sibling = sibling.parentElement;
		sibling.after(createItem(like, id, text, href));
		placedAfter = like;
	}

	new MutationObserver(place).observe(document.documentElement, { childList: true, subtree: true });
	place();

	// Listen on `window` in order to be ahead of Reddit's own navigation
	window.addEventListener('click', (e: MouseEvent) => {
		if (e.ctrlKey || e.metaKey || e.shiftKey) return; // Opens in a new tab or window
		if (!(e.target instanceof Element && e.target.closest(`#${id}`))) return;
		e.preventDefault();
		e.stopImmediatePropagation();

		const button = document.getElementById(MENU_BUTTON);
		if (button && button.getAttribute('aria-expanded') === 'true') button.click();
		onClick();
	}, true);
}
