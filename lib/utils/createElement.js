/* @flow */

import { once } from './functional';
import { i18n } from '../environment';
import type { Iteratee } from './array';
import { waitForEvent } from './dom';
import { downcast } from './flow';
import { addFloater } from './floater';
import { isCurrentSubreddit, currentSubreddit } from './currentLocation';
import * as string from './string';

export function toggleButton(
	onClick?: (enabling: boolean) => void = () => {},
	fieldID?: ?string,
	enabled?: boolean = false,
	onText?: string = i18n('toggleOn'),
	offText?: string = i18n('toggleOff'),
	isTable?: boolean = false,
	usesBatch?: boolean = false,
): HTMLElement {
	const toggle = string.html`
		<div ${fieldID && string._html`id="${fieldID}Container"`} class="toggleButton ${enabled && 'enabled'}">
			<span class="toggleThumb"></span>
			<div class="toggleLabel ${usesBatch && 'res-icon'}"
				${onText && string._html`data-enabled-text="${onText}"`}
				${offText && string._html`data-disabled-text="${offText}"`}
			></div>
			<input id="${fieldID}" name="${fieldID}" type="checkbox" ${enabled && 'checked'}
				${isTable && string._html`tableOption="true"`}
			/>
		</div>
	`;

	toggle.addEventListener('click', () => {
		const checkbox = downcast(toggle.querySelector<Element>('input[type=checkbox]'), HTMLInputElement);
		const enabling = !checkbox.checked;
		checkbox.checked = enabling;
		toggle.classList.toggle('enabled', enabling);
		onClick(enabling);
	});

	return toggle;
}

export function icon(charCode: number, tagName?: string = 'span', className?: string = '', title?: string = ''): HTMLElement {
	const icon = document.createElement(tagName);
	icon.className = className;
	icon.classList.add('res-icon');
	icon.textContent = String.fromCharCode(charCode);
	icon.setAttribute('title', title);
	return icon;
}

export function table<T>(items: T | T[], callback: Iteratee<T, string | string[] | false>): string {
	// Sanitize single item into items array
	items = [].concat(items);

	const description = [];
	description.push('<table>');

	for (const item of items.map(callback)) {
		if (typeof item === 'string') {
			description.push(item);
		} else if (item) {
			description.push(...item);
		}
	}

	description.push('</table>');

	return description.join('\n');
}

export function tabMenuItem({ text, aftercontent, className, title, checked, onChange, order }: {
	text: string,
	aftercontent?: string,
	className?: string,
	title?: string,
	checked?: boolean,
	onChange: (enabled: boolean) => any,
	order?: number,
}): HTMLElement {
	const element = string.html`
		<li class="res-tabmenu-button ${checked && 'selected'} ${className}">
			<a
				${title && string._html`title="${title}"`}
				${aftercontent && string._html`aftercontent="${aftercontent}"`}
			>${text}</a>
		</li>
	`;

	addFloater(element, { container: 'tabMenu', order });

	const a = downcast(element.querySelector('a'), HTMLAnchorElement);
	a.addEventListener('click', () => {
		checked = !checked;
		element.classList.toggle('selected', checked);
		// $FlowFixMe[incompatible-type] `checked` was just assigned a boolean; the refinement is invalidated by the call above
		onChange(checked);
	});

	return a;
}

export function undo(buttonText: string, timeout: number = 5000): Promise<void> {
	const restoreButton = string.html`<button class="res-button-undo">${buttonText}</button>`;
	let hideTimer, fadeTimer;
	const scheduleFade = () => {
		hideTimer = setTimeout(() => {
			restoreButton.classList.add('transitionToTransparent');
			restoreButton.style.transitionDuration = '2s';
			fadeTimer = setTimeout(() => { restoreButton.remove(); }, 2000);
		}, timeout);
	};
	restoreButton.addEventListener('mouseenter', () => {
		clearTimeout(hideTimer);
		clearTimeout(fadeTimer);
		restoreButton.classList.remove('transitionToTransparent');
	});
	restoreButton.addEventListener('mouseleave', scheduleFade);
	scheduleFade();
	document.body.append(restoreButton);
	return waitForEvent(restoreButton, 'click').then(() => { restoreButton.remove(); });
}

export function fancyToggleButton(text: string, title: string, getState: () => boolean, callback: (enabled: boolean) => any): HTMLSpanElement {
	const element = document.createElement('span');
	element.className = 'res-fancy-toggle-button';
	element.title = title;

	let state: boolean | void;

	const refresh = (_state: boolean) => {
		if (state === _state) return;
		state = _state;
		if (state) {
			element.textContent = `-${text}`;
			element.classList.add('remove');
		} else {
			element.textContent = `+${text}`;
			element.classList.remove('remove');
		}
	};

	element.addEventListener('click', () => {
		callback(!state);
		refresh(!state);
	});

	element.addEventListener('refresh', () => { refresh(getState()); });

	refresh(getState());

	return element;
}

export const sidebarSubscribeButtonWrappers: () => HTMLElement[] = once(() => {
	const subreddit = currentSubreddit() || '';
	return [...document.querySelectorAll('.side .subscribe-button.fancy-toggle-button')].map(subButton => {
		const thisSubredditFragment = subButton.getAttribute('data-sr_name') || subreddit;
		const isMulti = subreddit.includes('+') || isCurrentSubreddit('mod');
		const wrapper = string.html`<div subreddit="${thisSubredditFragment}" class="subButtons" style="margin: 0 !important;"></div>`;
		subButton.replaceWith(wrapper);
		wrapper.append(subButton);
		// move this wrapper to the end (after any icons that may exist...)
		if (isMulti) (wrapper.parentElement as any).append(wrapper);
		return wrapper;
	});
});
