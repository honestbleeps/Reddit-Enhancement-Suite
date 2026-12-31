import {
	loggedInUser,
	loggedInUserHash,
} from '../../utils/user';
import { isAppType } from '../../utils/currentLocation';
import { contentStart } from '../../utils/pagePhases';
import { isRedditOrigin } from './messageOrigins';

export const data: {
	userHash: string | null | undefined,
	username: string | null | undefined,
	origin: string,
	pathname: string,
	newReddit: boolean, // whether RES is running on, or its settings console was opened from, new Reddit
	newRedditDark: boolean, // new Reddit's own dark mode; only updated when opening the settings console
} = {
	userHash: null,
	username: null,
	origin: 'https://www.reddit.com',
	pathname: location.pathname,
	newReddit: false,
	newRedditDark: false,
};

if (location.protocol.startsWith('http')) {
	data.origin = location.origin;

	contentStart.then(() => {
		data.newReddit = isAppType('d2x');
		data.username = loggedInUser();
		loggedInUserHash().then(hash => { data.userHash = hash; });
	});
}

let parentOrigin!: string;

export function retrieveFromParent(): Promise<void> {
	if (window === window.parent) return Promise.resolve();

	return new Promise<void>(resolve => {
		window.addEventListener('message', function receiveContext(event: MessageEvent) {
			if (event.source !== window.parent || !isRedditOrigin(event.origin)) return;

			const message: any = event.data;
			const context = message && message.context;
			if (!context ||
				context.origin !== event.origin ||
				typeof context.pathname !== 'string' ||
				(context.username !== null && typeof context.username !== 'undefined' && typeof context.username !== 'string') ||
				(context.userHash !== null && typeof context.userHash !== 'undefined' && typeof context.userHash !== 'string')) return;

			window.removeEventListener('message', receiveContext);
			parentOrigin = event.origin;
			data.origin = context.origin;
			data.pathname = context.pathname;
			data.username = context.username;
			data.userHash = context.userHash;
			data.newReddit = context.newReddit === true;
			data.newRedditDark = context.newRedditDark === true;
			resolve();
		});
	});
}

export function getParentOrigin(): string {
	if (window === window.parent) return location.origin;
	if (parentOrigin) return parentOrigin;

	const ancestorOrigins = (location as any).ancestorOrigins;
	const discoveredOrigin = ancestorOrigins && ancestorOrigins[0] ||
		(document.referrer && new URL(document.referrer).origin);
	if (!isRedditOrigin(discoveredOrigin)) throw new Error('Could not determine parent origin.');

	return discoveredOrigin;
}

export function isMessageFromParent(event: MessageEvent): boolean {
	return event.source === window.parent && event.origin === getParentOrigin();
}

export function isMessageFromCurrentWindow(event: MessageEvent): boolean {
	return event.source === window && event.origin === location.origin;
}

export function postMessageToParent(message: any): void {
	window.parent.postMessage(message, getParentOrigin());
}
