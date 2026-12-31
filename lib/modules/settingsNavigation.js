/* @flow */

import { RES_SETTINGS_HASH } from '../constants/urlHashes';
import { context, isOptionsPage, getOptionsURL, i18n, openNewTab } from '../environment';
import { addToShredditUserMenu, downcast, isAppType, string } from '../utils';
import { Module } from '../core/module';
import * as Modules from '../core/modules';
import * as Menu from '../modules/menu';
import * as CommandLine from '../modules/commandLine';

export const module: Module<any> = new Module('settingsNavigation');

module.moduleName = 'settingsNavName';
module.category = 'coreCategory';
module.description = 'settingsNavDesc';
module.hidden = true;
module.alwaysEnabled = true;
module.options = {
	showAllOptions: {
		title: 'settingsNavigationShowAllOptionsTitle',
		type: 'boolean',
		value: true,
		description: 'settingsNavigationShowAllOptionsDesc',
		noconfig: true,
	},
};

module.beforeLoad = () => {
	Menu.addMenuItem(
		() => string.html`<div id="SettingsConsole">
			${i18n('RESSettingsConsole')}
			<span module="search" class="RESMenuItemButton res-icon" title="search settings">\uF094</span>
		</div>`,
		e => open(downcast(e.target, HTMLElement).getAttribute('module') || undefined),
		-10,
	);

	CommandLine.registerCommand(/^set(?:t?ings?)?$/, 'settings [words to search for]- search RES settings console',
		(command, val) => `Search RES settings ${val && val.length ? ` for: ${val}` : ''}`,
		(command, val) => open('search', val),
	);
};

module.contentStart = () => {
	if (isAppType('d2x')) {
		addToShredditUserMenu({
			id: 'res-settings-menu-item',
			text: 'RES Settings',
			href: makeUrlHash(),
			onClick: () => { open(); },
		});
	}

	function findModules(val: string) {
		return Modules.listed()
			.map(v => v.moduleID)
			.filter(id => id.toLowerCase().match(val.toLowerCase()))
			.sort();
	}

	CommandLine.registerCommand(/^mod(?:ule?)?$/, 'module [name of module] - open module settings',
		(command, val) => {
			const matches = findModules(val);
			return matches.length ? `Open module ${matches[0]}` : 'Could not find any matching module.';
		},
		(command, val) => open(findModules(val)[0]),
	);

	window.addEventListener('popstate', () => { update(); });
	update();

	// Open settings links (regardless of hostname)
	document.body.addEventListener('click', (e: MouseEvent) => {
		if (e.ctrlKey) return; // Except when intentionally opened in a new tab
		const url = e.target instanceof HTMLAnchorElement && new URL(e.target.href, location.origin);
		if (url && isSettingsUrl(url.href)) {
			update(url);
			e.stopImmediatePropagation();
			e.preventDefault();
		}
	}, true);
};

export function makeUrlHashLink(moduleID: string, optionKey?: string, displayText?: string, cssClass?: string): string {
	const mod = Modules.getUnchecked(moduleID);
	if (!displayText) {
		if (mod && optionKey) {
			displayText = i18n(mod.options[optionKey].title);
		} else if (mod) {
			displayText = i18n(mod.moduleName);
		} else {
			displayText = 'Settings';
		}
	}

	const titleParts = ['RES Settings'];
	if (mod) {
		titleParts.push(i18n(mod.moduleName));
	}
	if (optionKey) {
		titleParts.push(optionKey);
	}
	const title = titleParts.join(' &gt; ');

	const hash = makeUrlHash(moduleID, optionKey);
	return `<a class="${cssClass || ''}" href="${hash}" title="${title}">${displayText}</a>`;
}

export function parseHash(hash: string): { moduleID: string | undefined, optionKey: string | undefined } {
	const params = hash.match(/\/(?:\w|\s|%20)+/g);
	return {
		moduleID: params && params[0] && params[0].substring(1).replaceAll('%20', ' ') || undefined,
		optionKey: params && params[1] && params[1].substring(1).replaceAll('%20', ' ') || undefined,
	};
}

export function makeUrlHash(moduleID?: string, optionKey?: string): string {
	const hashComponents = [RES_SETTINGS_HASH];

	if (moduleID) {
		hashComponents.push(moduleID);
	}

	if (moduleID && optionKey) {
		hashComponents.push(optionKey);
	}

	return hashComponents.join('/');
}

export function isSettingsUrl(href: string): boolean {
	const { origin, hash } = new URL(href, location.origin);

	const sameSite = origin === getOptionsURL().origin ||
		origin.split('.').slice(-2).join('.') === context.origin.split('.').slice(-2).join('.');
	if (!sameSite) return false;

	return hash.startsWith(RES_SETTINGS_HASH) ||
		hash.startsWith('#!settings'); /* legacy */
}

export function setHash(hash: string) {
	if (window.top === window) {
		if (parseHash(location.hash).moduleID === parseHash(hash).moduleID) {
			history.replaceState(null, '', hash);
		} else {
			history.pushState(null, '', hash);
		}
	} else {
		window.parent.postMessage({ hash }, context.origin);
	}
}

let iframe: ?HTMLIFrameElement;
let embedTimeout: number | undefined;

function clearEmbedTimeout() {
	clearTimeout(embedTimeout);
	embedTimeout = undefined;
}

export function update(url: { href: string, hash: string, ... } = location) {
	if (isSettingsUrl(url.href)) {
		const { moduleID, optionKey } = parseHash(url.hash);
		open(moduleID, optionKey);
	} else if (iframe) {
		// $FlowFixMe[incompatible-use] the iframe is attached to the document, so it has a contentWindow
		iframe.contentWindow.postMessage({ close: true }, getOptionsURL().origin);
	}
}

function listener({ origin, source, data }: MessageEvent) {
	if (!iframe || source !== iframe.contentWindow || origin !== getOptionsURL().origin) return;
	if (!data || typeof data !== 'object') return;
	const { failedToLoad, loadSuccess, hash, closing } = (data as any);
	if (loadSuccess) clearEmbedTimeout();
	if (failedToLoad) handleEmbedFailure();
	if (hash) setHash(hash);
	if (closing) close();
}

function handleEmbedFailure() {
	console.warn('Embed failed. Opening RES settings console in new tab');
	if (iframe) openNewTab(iframe.src, true);
	close();
}

export function open(moduleID?: string, optionKey?: string) {
	if (iframe || isOptionsPage()) {
		const target = iframe && iframe.contentWindow || window;
		target.postMessage({ load: { moduleID, optionKey } }, iframe ? getOptionsURL().origin : location.origin);
	} else {
		iframe = document.createElement('iframe');
		iframe.id = 'console-container';
		iframe.src = getOptionsURL(makeUrlHash(moduleID, optionKey)).href;

		// $FlowFixMe[incompatible-type] iframe was assigned a new element above
		const frame: HTMLIFrameElement = iframe;
		window.addEventListener('message', listener);
		frame.addEventListener('load', () => {
			if (iframe !== frame) return;
			clearEmbedTimeout();
			embedTimeout = setTimeout(() => {
				if (iframe === frame) handleEmbedFailure();
			}, 3000);
			context.newRedditDark = isAppType('d2x') && document.documentElement.classList.contains('theme-dark');
			// $FlowFixMe[incompatible-use] the iframe has loaded, so it has a contentWindow
			frame.contentWindow.postMessage({ context }, getOptionsURL().origin);
		});

		// $FlowFixMe[incompatible-type] iframe was assigned a new element above
		document.body.append(iframe);
		document.body.classList.add('res-console-open');
	}
}

export function close() {
	if (isOptionsPage()) {
		window.parent.postMessage({ closing: true }, context.origin);
		window.close();
	} else {
		clearEmbedTimeout();
		window.removeEventListener('message', listener);
		if (!iframe) return;
		iframe.remove();
		iframe = null;
		document.body.classList.remove('res-console-open');
		if (isSettingsUrl(location.href)) history.pushState(null, '', location.pathname + location.search);
	}
}
