/* @flow */

import { Module } from '../core/module';
import * as Modules from '../core/modules';
import { i18n } from '../environment';
import { DAY, downcast, string } from '../utils';
import * as Notifications from './notifications';
import { getOldRedditUrl } from './oldRedditRedirect';

export const module: Module<any> = new Module('newRedditNotice');

module.moduleName = 'newRedditNoticeName';
module.category = 'coreCategory';
module.description = 'newRedditNoticeDesc';
module.keywords = ['old reddit', 'new reddit', 'redesign'];
module.include = ['d2x'];

module.go = () => {
	// Don't suggest switching on pages which old Reddit doesn't have
	if (!getOldRedditUrl(location.href)) return;

	const message = string.html`
		<div class="res-newRedditNotice">
			<p>${i18n('newRedditNoticeText')}</p>
			<p>${i18n('newRedditNoticeLogin')}</p>
			<button type="button" class="res-newRedditNotice-always">${i18n('newRedditNoticeAlways')}</button>
			<button type="button" class="res-newRedditNotice-once">${i18n('newRedditNoticeOnce')}</button>
			<button type="button" class="res-newRedditNotice-hide">${i18n('newRedditNoticeHide')}</button>
		</div>
	`;

	const { close } = Notifications.showNotification({
		moduleID: module.moduleID,
		notificationID: 'notice',
		header: i18n('newRedditNoticeHeader'),
		message,
		closeDelay: Infinity,
		cooldown: DAY,
		noDisable: true,
	});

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
	location.assign(getOldRedditUrl(location.href) || 'https://old.reddit.com/');
}
