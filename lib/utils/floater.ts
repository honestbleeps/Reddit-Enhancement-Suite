import { memoize } from './functional';
import { getD2xBodyOffset, getHeaderOffset } from './dom';
import * as PagePhases from './pagePhases';
import { frameThrottle } from './async';
import { isAppType } from './currentLocation';
import { downcast } from './downcast';
import { html } from './string';

type ContainerName = 'inNavbar' | 'userMenu' | 'belowFixedNavbar' | 'visibleAfterScroll' | 'tabMenu' | 'inert';

class Container {
	static isAvailable(): boolean { return true; }
	static fallback: ContainerName | null | undefined;
	static phase: Promise<any> = PagePhases.loadComplete;
	static useList: boolean = true;

	element: HTMLElement = document.createElement('div');
	list: HTMLElement = html`<ul class="res-floater-list"></ul>`;

	constructor() {
		if ((this.constructor as any).useList) this.element.append(this.list);
		(this.constructor as any).phase.then(() => this.go());
	}

	go() {}

	add(element: HTMLElement, { separate, order }: { separate: boolean, order: number }) {
		if (separate || !(this.constructor as any).useList) {
			element.style.order = String(order);
			this.element.append(element);
		} else {
			if (element instanceof HTMLLIElement) {
				this.list.append(element);
			} else {
				const li = html`<li style="order: ${order}"></li>`;
				li.append(element);
				this.list.append(li);
			}
		}
	}
}

const containers = {
	inNavbar: class extends Container {
		static isAvailable(): boolean { return isAppType('d2x') && !!document.querySelector('.header-user-dropdown'); }
		static fallback: ContainerName | null | undefined = 'userMenu';
		static phase: Promise<any> = PagePhases.contentStart;

		go() {
			this.element.classList.add('res-floater-inNavbar');
			document.body.append(this.element);
			this.updateHeaderWidth();
		}

		add(element: any, opts: any) {
			super.add(element, opts);
			this.updateHeaderWidth();
		}

		updateHeaderWidth: (...args: any) => Promise<void> = frameThrottle(() => {
			const { width } = this.element.getBoundingClientRect();
			const headerButton = downcast(document.querySelector<Element>('.header-user-dropdown'), HTMLElement);
			headerButton.style.marginRight = `${width}px`;
		});
	},

	userMenu: class extends Container {
		static isAvailable(): boolean { return isAppType('r2'); }
		static phase: Promise<any> = PagePhases.contentStart;
		static useList = false;

		go() {
			const element = downcast(document.body.querySelector<Element>('#header-bottom-right ul'), HTMLElement);
			// Items may have been added already
			element.append(...this.element.children);
			this.element = element;
		}

		add(element: HTMLElement) {
			this.element.append(html`<span class="separator">|</span>`, element);
		}
	},

	belowFixedNavbar: class extends Container {
		static isAvailable(): boolean { return isAppType('d2x'); }

		go() {
			this.element.classList.add('res-floater-belowNavbar');
			this.element.style.top = `${5 + getD2xBodyOffset()}px`;
			document.body.append(this.element);
		}
	},

	visibleAfterScroll: class extends Container {
		static isAvailable(): boolean { return !isAppType('d2x'); }
		static fallback: ContainerName | null | undefined = 'belowFixedNavbar';

		go() {
			this.element.classList.add('res-floater-visibleAfterScroll');
			document.body.append(this.element);
			this.element.style.top = `${8 + getHeaderOffset(true)}px`;

			if (!document.querySelector('#RESPinnedHeaderSpacer')) { // No need to hide the floater if whole header is pinned
				this.element.hidden = true;
				new IntersectionObserver(entries => {
					this.element.hidden = entries[0].isIntersecting;
				}).observe(downcast(document.querySelector<Element>('#header'), HTMLElement));
			}
		}
	},

	tabMenu: class extends Container {
		static isAvailable(): boolean { return isAppType('r2'); }
		static fallback: ContainerName | null | undefined = 'belowFixedNavbar';
		static phase: Promise<any> = PagePhases.contentStart;
		static useList = false;

		go() {
			let menu = document.querySelector<HTMLElement>('#header-bottom-left ul.tabmenu');
			if (menu) {
				/* no-op */
			} else if (document.querySelector('#header-bottom-left')) {
				menu = html`<ul class="tabmenu" />`;
				downcast(document.querySelector<Element>('#header-bottom-left'), HTMLElement).append(menu);
			} else {
				if (process.env.NODE_ENV === 'development') {
					console.warn('Could not find tab menu');
				}

				return;
			}

			// Items may have been added already
			menu.append(...this.element.children);
			this.element = menu;
		}
	},

	inert: Container,
};

const getContainer: (name: any) => Container = memoize((name: keyof typeof containers) => {
	let container;
	if (containers[name].isAvailable()) {
		container = new containers[name]();
	} else if (containers[name].fallback) {
		container = getContainer(containers[name].fallback);
		// If a stack trace overflow gets thrown from here, check
		// container[name].fallback for circular dependencies.
	}

	if (container) {
		return container;
	} else {
		const InertContainer = containers.inert;
		return new InertContainer();
	}
});

export function addFloater(
	element: HTMLElement,
	{
		container: containerName = (['inNavbar', 'belowFixedNavbar', 'visibleAfterScroll'] as Array<ContainerName>).find(name => containers[name].isAvailable()) || 'inert',
		separate = false,
		order = 0,
	}: {
		container?: keyof typeof containers,
		separate?: boolean,
		order?: number,
	} = {},
) {
	// These are designed for old Reddit; modules must find another way to show themselves on the current site
	if (isAppType('d2x')) return;

	getContainer(containerName).add(element, { separate, order });
}
