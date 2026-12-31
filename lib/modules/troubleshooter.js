/* @flow */

import { CACHED_LANG_KEY, CACHED_MESSAGES_KEY, CACHED_MESSAGES_TOKEN_KEY } from '../constants/localStorage';
import { RES_DISABLED_HASH } from '../constants/urlHashes';
import { Module } from '../core/module';
import { Alert } from '../utils';
import { Session, Storage, XhrCache, context, i18n, isPrivateBrowsing, multicast } from '../environment';
import * as Notifications from './notifications';
import * as UserTagger from './userTagger';

export const module: Module<any> = new Module('troubleshooter');

module.moduleName = 'troubleshooterName';
module.alwaysEnabled = true;
module.sort = -7;
module.description = 'troubleshooterDesc';
module.category = 'aboutCategory';
module.worksOnNewReddit = true;
module.options = {
	clearCache: {
		title: 'troubleshooterClearCacheTitle',
		type: 'button',
		text: 'troubleshooterClearLabel',
		callback: clearCache,
		description: 'troubleshooterClearCacheDesc',
	},
	clearTags: {
		title: 'troubleshooterClearTagsTitle',
		type: 'button',
		text: 'troubleshooterClearLabel',
		callback: clearTags,
		description: 'troubleshooterClearTagsDesc',
	},
	resetToFactory: {
		title: 'troubleshooterResetToFactoryTitle',
		type: 'button',
		text: 'troubleshooterResetLabel',
		callback: resetToFactory,
		description: 'troubleshooterResetToFactoryDesc',
	},
	disableRES: {
		title: 'troubleshooterDisableRESTitle',
		type: 'button',
		text: 'troubleshooterDisableLabel',
		callback() {
			const url = new URL(context.pathname, context.origin);
			url.hash = RES_DISABLED_HASH;
			// $FlowFixMe[incompatible-use] window.top is always present in a browsing context
			window.top.location.href = url.href;
		},
		description: 'troubleshooterDisableRESDesc',
	},
	breakpoint: {
		title: 'troubleshooterBreakpointTitle',
		type: 'button',
		text: 'troubleshooterBreakpointLabel',
		callback() {
			debugger; // eslint-disable-line no-debugger
		},
		description: 'troubleshooterBreakpointDesc',
	},
	testEnvironment: {
		title: 'troubleshooterTestEnvironmentTitle',
		type: 'button',
		text: 'troubleshooterTestEnvironmentLabel',
		callback: testEnvironment,
		description: 'troubleshooterTestEnvironmentDesc',
	},
	testNotifications: {
		title: 'troubleshooterTestNotificationsTitle',
		type: 'button',
		text: 'troubleshooterTestNotificationsLabel',
		callback: testNotifications,
		description: 'troubleshooterTestNotificationsDesc',
	},
};

function clearCache() {
	XhrCache.clear();
	Session.clear();
	localStorage.removeItem(CACHED_LANG_KEY);
	localStorage.removeItem(CACHED_MESSAGES_TOKEN_KEY);
	localStorage.removeItem(CACHED_MESSAGES_KEY);
	Notifications.showNotification(i18n('troubleshooterCachesCleared'), 2500);
}

async function clearTags() {
	const confirm = window.confirm(i18n('troubleshooterAreYouPositive'));
	if (confirm) {
		const toDelete = (await UserTagger.Tag.getStored())
			.filter(({ text, votesUp = 0, votesDown = 0 }) => !text && votesUp <= 1 && votesDown <= 1);
		for (const tag of toDelete) tag.delete();
		Notifications.showNotification(i18n('troubleshooterEntriesRemoved', toDelete.length), 2500);
	} else {
		Notifications.showNotification(i18n('troubleshooterNoActionTaken'), 2500);
	}
}

function resetToFactory() {
	const confirm = window.prompt(i18n('troubleshooterThisWillKillYourSettings', 'trash'));
	if (confirm === 'trash' || confirm === '"trash"') {
		clearCache();
		Storage.clear();
		Notifications.showNotification(i18n('troubleshooterSettingsReset'), 2500);
	} else {
		Notifications.showNotification(i18n('troubleshooterNoActionTaken'), 2500);
	}
}

function testNotifications() {
	Notifications.showNotification({
		moduleID: module.moduleID,
		header: 'Template test',
		message: '<p>Hello, FakeUsername</p>',
	});
}

const testMulticast = multicast((val: number) => {
	Alert.open(`Multicast: ${val}`);
}, { name: 'testMulticast', local: false, crossContext: false });

async function testEnvironment() {
	const testKey = '__test__';
	const rows = [];

	try {
		let rand;

		rows.push(`Private browsing: ${String(isPrivateBrowsing())}`, '');

		rand = Math.random();
		rows.push(`Sending multicast: ${rand}`, '');
		testMulticast(rand);

		rand = Math.random();
		rows.push(`Storage.set(): ${rand}`);
		Storage.set(testKey, rand);
		rows.push(`Storage.get(): ${(await Storage.get(testKey) as any)}`);
		rows.push(`Storage.has(): ${(await Storage.has(testKey) as any)}`);
		rows.push('Storage.delete()');
		Storage.delete(testKey);
		rows.push(`Storage.get(): ${(await Storage.get(testKey) as any)}`);
		rows.push(`Storage.has(): ${(await Storage.has(testKey) as any)}`, '');

		rand = Math.random();
		rows.push(`Session.set(): ${rand}`);
		Session.set(testKey, rand);
		rows.push(`Session.get(): ${(await Session.get(testKey) as any)}`);
		rows.push(`Session.has(): ${(await Session.has(testKey) as any)}`);
		rows.push('Session.delete()');
		Session.delete(testKey);
		rows.push(`Session.get(): ${(await Session.get(testKey) as any)}`);
		rows.push(`Session.has(): ${(await Session.has(testKey) as any)}`, '');

		rand = Math.random();
		const wrapped = Storage.wrap(testKey, ('default' as string | number));
		rows.push(`wrapped.set(): ${rand}`);
		wrapped.set(rand);
		rows.push(`wrapped.get(): ${(await wrapped.get() as any)}`);
		rows.push(`wrapped.has(): ${(await wrapped.has() as any)}`);
		rows.push('wrapped.delete()');
		wrapped.delete();
		rows.push(`wrapped.get(): ${(await wrapped.get() as any)}`);
		rows.push(`wrapped.has(): ${(await wrapped.has() as any)}`, '');

		rand = Math.random();
		const domain = Storage.wrapPrefix(testKey, () => ('default' as string | number));
		rows.push(`prefix.set(): ${rand}`);
		domain.set('1', rand);
		rows.push(`prefix.get(): ${(await domain.get('1') as any)}`);
		rows.push(`prefix.has(): ${(await domain.has('1') as any)}`);
		rows.push('prefix.delete()');
		domain.delete('1');
		rows.push(`prefix.get(): ${(await domain.get('1') as any)}`);
		rows.push(`prefix.has(): ${(await domain.has('1') as any)}`, '');

		rand = Math.random();
		const blob = Storage.wrapBlob(testKey, () => ('default' as string | number));
		rows.push(`blob.set(): ${rand}`);
		blob.set('1', rand);
		rows.push(`blob.get(): ${(await blob.get('1') as any)}`);
		rows.push(`blob.has(): ${(await blob.has('1') as any)}`);
		rows.push('blob.delete()');
		blob.delete('1');
		rows.push(`blob.get(): ${(await blob.get('1') as any)}`);
		rows.push(`blob.has(): ${(await blob.has('1') as any)}`, '');
	} catch (e) {
		rows.push('', `Errored: ${e}`);
		console.error(e);
	}

	Alert.open(rows.join('<br>'));
}
