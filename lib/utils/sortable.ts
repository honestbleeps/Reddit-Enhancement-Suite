/*
 * Lets users reorder the children of an element by dragging their handles.
 *
 * The dragged item itself is moved while dragging, so its place in the list is always where it will be dropped.
 * Pointer events are used instead of native drag and drop since the latter doesn't work with touch.
 */

type SortableOptions = {
	handle: string, // selector of the part of the item that starts the drag
	group?: string, // items may be moved between lists that have the same group
};

type Rect = { top: number, bottom: number, height: number };

const DRAG_THRESHOLD = 4; // px the pointer must move before the press becomes a drag, so that handles may be clicked
const SCROLL_EDGE = 40; // px from the edge of the scrollable area where automatic scrolling starts
const SCROLL_SPEED = 12; // px per frame

const lists: WeakMap<Element, SortableOptions> = new WeakMap();

export function makeSortable(list: HTMLElement, options: SortableOptions): void {
	lists.set(list, options);

	list.addEventListener('pointerdown', (e: PointerEvent) => {
		if (e.button !== 0 || !e.isPrimary) return;
		const handle = (e.target as any).closest(options.handle);
		if (!handle) return;
		const item = findItem(handle);
		// The handle may belong to an item in a list nested inside this one
		if (item && item.parentElement === list) startDrag(list, item, options, e);
	});
}

function findItem(ele?: Element | null): HTMLElement | null | undefined {
	while (ele && ele.parentElement) {
		if (lists.has(ele.parentElement)) return (ele as any);
		ele = ele.parentElement;
	}
}

// Whether the item should be moved to the other side of the sibling the pointer is above.
// Moving it as soon as the pointer enters makes items of different heights flicker back and forth,
// so wait until the pointer will be inside the item after the move
export function shouldPassSibling(y: number, item: Rect, sibling: Rect, movingDown: boolean): boolean {
	const middle = sibling.top + sibling.height / 2;
	return movingDown ?
		y > Math.max(middle, sibling.bottom - item.height) :
		y < Math.min(middle, sibling.top + item.height);
}

function place(item: HTMLElement, from: HTMLElement, { group }: SortableOptions, x: number, y: number) {
	const accepts = (list: Element) => {
		const options = lists.get(list);
		return !!options && (list === from || (!!group && options.group === group));
	};

	const hovered = item.ownerDocument.elementFromPoint(x, y);
	if (!hovered || item.contains(hovered)) return;

	let target: Element = hovered;
	let list = target.parentElement;
	while (list && !accepts(target) && !accepts(list)) {
		target = list;
		list = target.parentElement;
	}

	if (accepts(target)) {
		// Between items, or in the empty space of a list
		const last = target.lastElementChild;
		if (!last || last !== item && y > last.getBoundingClientRect().bottom) target.appendChild(item);
		return;
	}

	if (!list) return;

	const rect = target.getBoundingClientRect();
	if (list === item.parentElement) {
		const movingDown = !!(item.compareDocumentPosition(target) & Node.DOCUMENT_POSITION_FOLLOWING);
		if (!shouldPassSibling(y, item.getBoundingClientRect(), rect, movingDown)) return;
		if (movingDown) target.after(item);
		else target.before(item);
	} else if (y > rect.top + rect.height / 2) {
		target.after(item);
	} else {
		target.before(item);
	}
}

function findScroller(ele: HTMLElement): HTMLElement {
	const root: HTMLElement = ((ele.ownerDocument.scrollingElement || ele.ownerDocument.documentElement) as any);
	let parent = ele.parentElement;
	while (parent && parent !== root) {
		if (parent.scrollHeight > parent.clientHeight && /auto|scroll/.test(getComputedStyle(parent).overflowY)) return parent;
		parent = parent.parentElement;
	}
	return root;
}

function scrollNearEdge(scroller: HTMLElement, y: number): boolean {
	const isRoot = scroller === scroller.ownerDocument.scrollingElement;
	const { top, bottom } = isRoot ? { top: 0, bottom: window.innerHeight } : scroller.getBoundingClientRect();
	const before = scroller.scrollTop;
	if (y < top + SCROLL_EDGE) scroller.scrollTop -= SCROLL_SPEED;
	else if (y > bottom - SCROLL_EDGE) scroller.scrollTop += SCROLL_SPEED;
	return scroller.scrollTop !== before;
}

function startDrag(from: HTMLElement, item: HTMLElement, options: SortableOptions, down: PointerEvent) {
	const document = item.ownerDocument;
	const listeners = new AbortController();
	const { signal } = listeners;
	const originalNext = item.nextSibling;
	const originalOrder = Array.from(from.children);
	const scroller = findScroller(from);
	let { clientX: x, clientY: y } = down;
	let dragging = false;
	let frame!: number;

	const scroll = () => {
		if (scrollNearEdge(scroller, y)) place(item, from, options, x, y);
		frame = requestAnimationFrame(scroll);
	};

	const finish = (cancelled: boolean) => {
		listeners.abort();
		if (!dragging) return;

		cancelAnimationFrame(frame);
		item.classList.remove('res-sortable-dragged');
		document.documentElement?.classList.remove('res-sortable-dragging');

		if (cancelled) {
			from.insertBefore(item, originalNext);
			return;
		}

		// Releasing the pointer above e.g. a link in the handle should not activate it
		const suppressClick = (e: MouseEvent) => {
			e.preventDefault();
			e.stopPropagation();
		};
		document.addEventListener('click', suppressClick, true);
		setTimeout(() => document.removeEventListener('click', suppressClick, true));

		const to = item.parentElement;
		if (to && (to !== from || originalOrder.some((v, i) => v !== from.children[i]))) {
			for (const list of new Set([from, to])) list.dispatchEvent(new Event('change', { bubbles: true }));
		}
	};

	document.addEventListener('pointermove', (e: PointerEvent) => {
		if (e.pointerId !== down.pointerId) return;
		({ clientX: x, clientY: y } = e);

		if (!dragging) {
			if (Math.hypot(x - down.clientX, y - down.clientY) < DRAG_THRESHOLD) return;
			dragging = true;
			item.classList.add('res-sortable-dragged');
			document.documentElement?.classList.add('res-sortable-dragging');
			frame = requestAnimationFrame(scroll);
		}

		place(item, from, options, x, y);
	}, { signal });
	document.addEventListener('pointerup', (e: PointerEvent) => {
		if (e.pointerId === down.pointerId) finish(false);
	}, { signal });
	document.addEventListener('pointercancel', (e: PointerEvent) => {
		if (e.pointerId === down.pointerId) finish(true);
	}, { signal });

	// Avoid selecting text, or dragging links and images natively
	for (const type of ['selectstart', 'dragstart']) {
		document.addEventListener(type, (e: Event) => { e.preventDefault(); }, { signal });
	}
}
