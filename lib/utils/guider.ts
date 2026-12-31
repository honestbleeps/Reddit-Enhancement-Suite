import * as string from './string';

/*
 * A box with a title, content and buttons, which may point at another element. Only one is shown at a time.
 */

// `belowLeft` and `belowRight` align with that side of the element pointed at
export type GuiderPosition = 'right' | 'belowLeft' | 'belowCenter' | 'belowRight';

type GuiderOptions = {
	id?: string,
	className?: string,
	title: string,
	content: HTMLElement,
	buttons?: ReadonlyArray<{ readonly name: string, readonly onclick?: () => unknown }>, // buttons without `onclick` close the guider
	footer?: HTMLElement, // shown beside the buttons
	attachTo?: HTMLElement | null | undefined,
	position?: GuiderPosition, // relative to `attachTo`; otherwise it is centered in the window
	closeButton?: boolean, // display a button in the corner, and close on escape
	onHide?: () => void, // invoked no matter why the guider disappears
	onClose?: () => void, // invoked only when the user closes the guider
};

export type Guider = { show: () => void, hide: () => void };

const ARROW_SIZE = 42; // also defined in `_guider.scss`
const GAP = 0.9 * ARROW_SIZE;

let hideCurrent: (() => void) | null | undefined;

export function createGuider({
	id = '',
	className = '',
	title,
	content,
	buttons = [],
	footer,
	attachTo,
	position,
	closeButton = false,
	onHide,
	onClose,
}: GuiderOptions): Guider {
	const element = string.html`
		<div class="guider ${className}">
			<div class="guiders_content">
				<h1 class="guiders_title">${title}</h1>
				${closeButton && string._html`<div class="guiders_close"><div class="guiders_x_button" role="button" title="Close"></div></div>`}
				<div class="guiders_description"></div>
				<div class="guiders_buttons_container"></div>
			</div>
			<div class="guiders_arrow"></div>
		</div>
	`;
	if (id) element.id = id;

	const find = (selector: string): HTMLElement => (element.querySelector(selector) as any);

	find('.guiders_description').append(content);

	const buttonContainer = find('.guiders_buttons_container');
	// The buttons float to the right, so the last must be added first
	for (const { name, onclick } of [...buttons].reverse()) {
		const button = document.createElement('a');
		button.className = 'guiders_button';
		button.setAttribute('role', 'button');
		button.tabIndex = 0;
		button.textContent = name;
		button.addEventListener('click', () => { if (onclick) onclick(); else close(); });
		button.addEventListener('keydown', (e: KeyboardEvent) => {
			if (e.key !== 'Enter') return;
			e.preventDefault();
			e.stopPropagation();
			button.click();
		});
		buttonContainer.append(button);
	}
	if (footer) buttonContainer.append(footer);
	if (!buttonContainer.firstChild) buttonContainer.remove();

	if (closeButton) find('.guiders_x_button').addEventListener('click', () => close());

	let listeners: AbortController | null | undefined;

	function show() {
		if (listeners) return;
		if (hideCurrent) hideCurrent();
		hideCurrent = hide;

		listeners = new AbortController();
		const { signal } = listeners;
		window.addEventListener('resize', reposition, { signal });
		if (closeButton) {
			document.addEventListener('keydown', (e: KeyboardEvent) => {
				if (e.key !== 'Escape') return;
				e.preventDefault();
				close();
			}, { signal });
		}

		document.body?.append(element);
		reposition();
	}

	function hide() {
		if (!listeners) return;
		listeners.abort();
		listeners = null;
		hideCurrent = null;
		element.remove();
		if (onHide) onHide();
	}

	function close() {
		hide();
		if (onClose) onClose();
	}

	function reposition() {
		const { offsetWidth: width, offsetHeight: height } = element;

		if (!attachTo || !position) {
			element.style.position = 'fixed';
			element.style.top = `${(window.innerHeight - height) / 3}px`;
			element.style.left = `${(window.innerWidth - width) / 2}px`;
			return;
		}

		const target = attachTo.getBoundingClientRect();
		const top = position === 'right' ? target.top + (target.height - height) / 2 : target.bottom + GAP;
		const left = {
			right: target.right + GAP,
			belowLeft: target.left,
			belowCenter: target.left + (target.width - width) / 2,
			belowRight: target.right - width,
		}[position];

		// Follow the scroll position of the element
		const isFixed = getComputedStyle(attachTo).position === 'fixed';
		element.style.position = isFixed ? 'fixed' : 'absolute';
		const parent = element.offsetParent;
		const container: HTMLElement = ((parent && getComputedStyle(parent).position !== 'static' ? parent : document.documentElement) as any);
		const origin = isFixed ? { top: 0, left: 0 } : container.getBoundingClientRect();
		element.style.top = `${top - origin.top}px`;
		element.style.left = `${left - origin.left}px`;

		const arrow = find('.guiders_arrow');
		arrow.classList.add(position === 'right' ? 'guiders_arrow_left' : 'guiders_arrow_up');
		if (position === 'right') arrow.style.top = `${(height - ARROW_SIZE) / 2}px`;
		else if (position === 'belowLeft') arrow.style.left = `${ARROW_SIZE / 2}px`;
		else if (position === 'belowCenter') arrow.style.left = `${(width - ARROW_SIZE) / 2}px`;
		else arrow.style.right = `${ARROW_SIZE / 2}px`;
	}

	return { show, hide };
}
