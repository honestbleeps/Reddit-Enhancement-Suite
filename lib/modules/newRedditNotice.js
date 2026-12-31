/* @flow */

import { Module } from '../core/module';
import * as Modules from '../core/modules';
import { Storage, i18n } from '../environment';
import { DAY, downcast, string } from '../utils';
import * as Notifications from './notifications';
import { getOldRedditUrl } from './oldRedditRedirect';
import * as SettingsNavigation from './settingsNavigation';

export const module: Module<any> = new Module('newRedditNotice');

module.moduleName = 'newRedditNoticeName';
module.category = 'coreCategory';
module.worksOnNewReddit = true;
module.description = 'newRedditNoticeDesc';
module.keywords = ['old reddit', 'new reddit', 'redesign'];
module.include = ['d2x'];

const closedAt = Storage.wrap('RESmodules.newRedditNotice.closedAt', 0);

module.go = async () => {
	// Don't suggest switching on pages which old Reddit doesn't have
	if (!getOldRedditUrl(location.href)) return;

	// Wait a day after the notice was closed, not after it was shown: Reddit may first load
	// a short-lived page to check for bots, and showing the notice there shouldn't count
	if (Date.now() - await closedAt.get() < DAY) return;

	// Leave out what isn't a feature for browsing, and the redirect since that has its own button
	const features = Modules.listed().filter(({ moduleID, category }) =>
		!['aboutCategory', 'coreCategory'].includes(category) && moduleID !== 'oldRedditRedirect');

	const message = string.html`
		<div class="res-newRedditNotice">
			<p>${i18n('newRedditNoticeText')}</p>
			<ul>${features.map(({ moduleID }) => string._html`<li>${string.safe(SettingsNavigation.makeUrlHashLink(moduleID))}</li>`)}</ul>
			<p>${i18n('newRedditNoticeLogin')}</p>
			<button type="button" class="res-newRedditNotice-always">${i18n('newRedditNoticeAlways')}</button>
			<button type="button" class="res-newRedditNotice-once">${i18n('newRedditNoticeOnce')}</button>
			<button type="button" class="res-newRedditNotice-hide">${i18n('newRedditNoticeHide')}</button>
		</div>
	`;

	const { element, close } = Notifications.showNotification({
		moduleID: module.moduleID,
		notificationID: 'notice',
		header: i18n('newRedditNoticeHeader'),
		message,
		closeDelay: Infinity,
		noDisable: true,
	});

	downcast(element.querySelector<Element>('.RESCloseButton'), HTMLElement).addEventListener('click', () => { closedAt.set(Date.now()); });

	const onClick = (name: string, callback: () => unknown) => {
		downcast(message.querySelector<Element>(`.res-newRedditNotice-${name}`), HTMLButtonElement).addEventListener('click', callback);
	};

	onClick('always', async () => {
		await Modules.setEnabled('oldRedditRedirect', true);
		openOldReddit();
	});
	onClick('once', openOldReddit);
	onClick('hide', () => {
		Modules.setEnabled(module.moduleID, false);
		close();
	});
};

function openOldReddit() {
	// New Reddit navigates without reloading, so the page may have changed since the notice was shown
	const url = new URL(getOldRedditUrl(location.href) || 'https://old.reddit.com/');
	// Left in the address by Reddit's bot check
	for (const param of ['solution', 'js_challenge', 'jsc_token', 'jsc_orig_r']) url.searchParams.delete(param);
	location.assign(url.href);
}
