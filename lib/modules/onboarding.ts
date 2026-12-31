import { Module } from '../core/module';
import * as Metadata from '../core/metadata';
import { Storage, openNewTab, i18n } from '../environment';
import * as Notifications from './notifications';

export const module: Module<any> = new Module('onboarding');

module.moduleName = 'onboardingName';
module.category = 'aboutCategory';
module.worksOnNewReddit = true;
module.description = 'onboardingDesc';
module.alwaysEnabled = true;

module.options = {
	updateNotification: {
		title: 'onboardingUpdateNotificationName',
		description: 'onboardingUpdateNotificationDescription',
		type: 'enum',
		value: 'notification',
		values: [{
			name: 'onboardingUpdateNotifictionReleaseNotes',
			value: 'releaseNotes',
		}, {
			name: 'onboardingUpdateNotifictionNotification',
			value: 'notification',
		}, {
			name: 'onboardingUpdateNotifictionNothing',
			value: 'nothing',
		}],
	},
	patchUpdateNotification: {
		title: 'onboardingPatchUpdateNotificationName',
		description: 'onboardingPatchUpdateNotificationDescription',
		type: 'enum',
		value: 'notification',
		values: [{
			name: 'onboardingUpdateNotifictionReleaseNotes',
			value: 'releaseNotes',
		}, {
			name: 'onboardingUpdateNotifictionNotification',
			value: 'notification',
		}, {
			name: 'onboardingUpdateNotifictionNothing',
			value: 'none',
		}],
	},
	betaUpdateNotification: {
		title: 'onboardingBetaUpdateNotificationName',
		description: 'onboardingBetaUpdateNotificationDescription',
		type: 'enum',
		value: 'releaseNotes',
		values: [{
			name: 'onboardingUpdateNotifictionReleaseNotes',
			value: 'releaseNotes',
		}, {
			name: 'onboardingUpdateNotifictionNotification',
			value: 'notification',
		}, {
			name: 'onboardingUpdateNotifictionNothing',
			value: 'none',
		}],
	},
};

const highestVersionStorage = Storage.wrap('highestVersion', (null as string | null | undefined));

// Returns null if `to` isn't newer than `from`
function getUpdateType(from: string, to: string): 'major' | 'minor' | 'patch' | null {
	const older = from.split('.').map(Number);
	const newer = to.split('.').map(Number);
	const index = newer.findIndex((v, i) => v !== older[i]);
	if (index === -1 || !(newer[index] > older[index])) return null;
	return index === 0 ? 'major' : index === 1 ? 'minor' : 'patch';
}

module.go = async () => {
	const highestVersion = await highestVersionStorage.get();

	if (!highestVersion) {
		highestVersionStorage.set(Metadata.version);
		return;
	}

	const diff = getUpdateType(highestVersion, Metadata.version);
	if (!diff) return;

	let notificationOption;
	if (Metadata.isBeta) notificationOption = 'betaUpdateNotification';
	else if (diff === 'patch') notificationOption = 'patchUpdateNotification';
	else if (diff === 'major' || diff === 'minor') notificationOption = 'updateNotification';
	const infoType = notificationOption && module.options[notificationOption].value;

	if (infoType === 'releaseNotes') {
		openNewTab(Metadata.updatedURL, false);
	} else if (infoType === 'notification') {
		Notifications.showNotification({
			moduleID: module.moduleID,
			notificationID: diff,
			message: `
				${i18n('onboardingUpgradeMessage', Metadata.version)}
				<p><a class="RESNotificationButtonBlue" href="${Metadata.updatedURL}" target="_blank">
					${i18n('onboardingUpgradeCta')}
				</a></p>
			`.trim(),
			closeDelay: 15000,
		});
	} else {
		console.log(`RES upgraded to v${Metadata.version}.`);
	}

	highestVersionStorage.set(Metadata.version);
};
