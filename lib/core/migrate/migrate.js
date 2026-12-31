/* @flow */

import { mapKeys, uniqBy } from '../../utils/functional';
import * as Storage from '../../environment/foreground/storage';
import { forEachSeq } from '../../utils/array';
import { execRegexes } from '../../utils/location';
import * as Modules from '../modules/storage';
import * as Options from '../options/storage';
import * as Migrators from './migrators';

const migrations = [
	{
		versionNumber: 'legacyMigrators',
		async go() {
			// userbarHider.beforeLoad()
			await Migrators.moveStorageToOption('RESmodules.styleTweaks.userbarState', 'userbarHider', 'userbarState');

			// commentTools.migrateData()
			const macroVersion = await Storage.get('RESmodules.commentTools.macroDataVersion');
			if (macroVersion === null || macroVersion === 0) {
				// In this case it is unmigrated or uncreated
				const previewOptions = await Storage.get('RESoptions.commentPreview');
				if (previewOptions !== null) {
					if (typeof previewOptions.commentingAs !== 'undefined') {
						await Migrators.forceUpdateOption('commentTools', 'commentingAs', previewOptions.commentingAs.value);
					}
					if (typeof previewOptions.keyboardShortcuts !== 'undefined') {
						await Migrators.forceUpdateOption('commentTools', 'keyboardShortcuts', previewOptions.keyboardShortcuts.value);
					}
					if (typeof previewOptions.subredditAutocomplete !== 'undefined') {
						await Migrators.forceUpdateOption('commentTools', 'subredditAutocomplete', previewOptions.subredditAutocomplete.value);
					}
					if (typeof previewOptions.macros !== 'undefined') {
						previewOptions.macros.value.forEach(macro => {
							while (macro.length < 4) {
								macro.push('');
							}
						});
						await Migrators.forceUpdateOption('commentTools', 'macros', previewOptions.macros.value);
					}
				}
			}
			if (macroVersion === 1) {
				await Migrators.forceUpdateOption('commentTools', 'macros', (macros: any) =>
					(macros || []).map(macro => {
						while (macro.length < 4) {
							macro.push('');
						}
						return macro;
					}),
				);
			}

			// saveComments.loadSavedComments()
			const storedComments = await Storage.get('RESmodules.saveComments.savedComments');
			if (Array.isArray(storedComments)) {
				const newFormat = {};
				for (const storedComment of storedComments) {
					const urlSplit = storedComment.href.split('/');
					const thisID = urlSplit[urlSplit.length - 1];
					newFormat[thisID] = storedComment;
				}
				Storage.set('RESmodules.saveComments.savedComments', newFormat);
			}
		},
	}, {
		versionNumber: '4.5.0.0',
		async go() {
			await Migrators.moveOption('betteReddit', 'searchSubredditByDefault', 'searchHelper', 'searchSubredditByDefault');

			await Migrators.moveOption('styleTweaks', 'lightSwitch', 'nightMode', 'nightSwitch');
			await Migrators.moveOption('styleTweaks', 'lightOrDark', 'nightMode', 'nightModeOn', (value: unknown) => (value === 'dark'));
			await Migrators.moveOption('styleTweaks', 'useSubredditStyleInDarkMode', 'nightMode', 'useSubredditStyles');

			await Migrators.moveStorageToOption('RESmodules.styleTweaks.nightModeWhitelist', 'nightMode', 'subredditStylesWhitelist', (value: ?string) => {
				try {
					return JSON.parse(value || '').join(',');
				} catch (e) {
					return '';
				}
			});

			try {
				const userTags = await Storage.get('RESmodules.userTagger.tags') || {};
				updateTagStorageCaseInsensitive(userTags);
			} catch (e) {
				console.error('Could not migrate user tags, please post this error to /r/RESissues', e);
			}

			// check for /r/ hack from when reddit changed its format and broke RES filters
			await Migrators.forceUpdateOption('filteReddit', 'subreddits', (subreddits: any) =>
				(subreddits || []).map(subreddit => {
					const check = subreddit[0];
					if (check.startsWith('/r/')) {
						subreddit[0] = check.substr(3);
					}
					return subreddit;
				}),
			);

			function updateTagStorageCaseInsensitive(tags: { [key: string]: any, ... }) {
				const usernames = Object.keys(tags);

				for (const username of usernames) {
					const lower = username.toLowerCase();
					if (lower === username) continue;

					const destination = tags[lower] = tags[lower] || {};
					const source = tags[username];

					if (source.votes) {
						destination.votes = (parseInt(destination.votes, 10) || 0) + (parseInt(source.votes, 10) || 0);
					}
					if (source.color && (!destination.color || destination.color === 'none')) {
						destination.color = source.color;
					}

					if (source.tag) {
						destination.tag = destination.tag ? `${destination.tag} | ` : '';
						destination.tag += source.tag;
					}

					if (source.ignore) {
						destination.ignore = source.ignore;
					}

					if (source.link) {
						if (destination.link) {
							destination.tag = destination.tag ? `${destination.tag} | ` : '';
							destination.tag += source.link;
						} else {
							destination.link = source.link;
						}
					}

					delete tags[username]; // safe because of "lower === username.toLowerCase" guard above
				}

				Storage.set('RESmodules.userTagger.tags', tags);
				Storage.set('RESmodules.userTagger.casefix', true);
			}
		},
	}, {
		versionNumber: '4.5.0.2',
		async go() {
			await Migrators.updateOption('keyboardNav', 'imageMoveUp', [38, false, false, true, false], [38, false, true, false, false]);
			await Migrators.updateOption('keyboardNav', 'imageMoveDown', [40, false, false, true, false], [40, false, true, false, false]);
			await Migrators.updateOption('keyboardNav', 'imageMoveLeft', [37, false, false, true, false], [37, false, true, false, false]);
			await Migrators.updateOption('keyboardNav', 'imageMoveRight', [39, false, false, true, false], [39, false, true, false, false]);
		},
	}, {
		versionNumber: '4.5.0.3',
		go() {
			// Token migration for the benefit of developers or people running bleeding-edge
		},
	}, {
		versionNumber: '4.5.1',
		async go() {
			await Migrators.forceUpdateOption('voteEnhancements', 'colorCommentScore', (value: unknown) => {
				// v4.5.0.2 (fresh installs) onwards have the correct default value
				if (typeof value === 'string') {
					return value;
				}

				// 4.5.0.1 migration
				return value ? 'automatic' : 'none';
			});

			const notificationsOptions = await Options.loadRaw('notifications');
			const sticky = notificationsOptions && notificationsOptions.sticky.value;
			const keyNavOptions = await Options.loadRaw('keyboardNav');
			const fg = keyNavOptions && keyNavOptions.focusFGColorNight.value;
			const bg = keyNavOptions && keyNavOptions.focusBGColorNight.value;
			const test = document.createElement('div');

			// perNotification may have only been present in dev releases, but check for it and update as it's
			// no longer a valid option.
			if (sticky === 'perNotification') {
				await Migrators.forceUpdateOption('notifications', 'sticky', 'notificationType');
			}

			// If night mode focus foreground color === night mode focus background color,
			// force them back to new defaults.
			//
			// Since it may be rgba or hex and we're not sure, let's do something clever to
			// make sure we can compare the colors.
			test.style.color = fg || '';
			test.style.backgroundColor = bg || '';
			const fgCalculated = test.style.color;
			const bgCalculated = test.style.backgroundColor;
			if ((fg === bg) || (fgCalculated === bgCalculated)) {
				await Migrators.forceUpdateOption('keyboardNav', 'focusBGColorNight', '#373737');
				await Migrators.forceUpdateOption('keyboardNav', 'focusFGColorNight', '#DDDDDD');
			}

			// Show all options for all users
			await Migrators.moveOption('settingsNavigation', 'showAdvancedOptions', 'settingsNavigation', 'showAllOptions', true);
			await Migrators.moveOption('settingsNavigation', 'showAdvancedOptionsAlert', 'settingsNavigation', 'showAllOptionsAlert');
		},
	}, {
		versionNumber: '4.5.3',
		async go() {
			await Migrators.updateOption('searchHelper', 'addSubmitButton', true, false);
			await Migrators.moveOption('keyboardNav', 'save', 'keyboardNav', 'savePost');
			await Migrators.moveOption('keyboardNav', 'save', 'keyboardNav', 'saveRES');
		},
	}, {
		versionNumber: '4.5.4',
		async go() {
			await Migrators.forceUpdateOption('filteReddit', 'keywords', (values: any) => {
				for (const value of values || []) {
					if (value && value[3] === 'undefined') {
						value[3] = '';
					}
				}

				return values;
			});
			await Migrators.updateOption('quickMessage', 'quickModeratorMessage', false, true);
		},
	}, {
		versionNumber: '4.5.5',
		async go() {
			const keyNavOptions = await Options.loadRaw('keyboardNav');
			if (keyNavOptions && keyNavOptions.scrollTop && keyNavOptions.scrollTop.value) {
				await Migrators.updateOption('keyboardNav', 'scrollStyle', 'directional', 'top');
			}
			await Migrators.moveOption('betteReddit', 'uncheckSendRepliesToInbox', 'submitHelper', 'uncheckSendRepliesToInbox');
			await Migrators.moveOption('keyboardNav', 'openBigEditor', 'commentPreview', 'openBigEditor');
			await Migrators.moveOption('keyboardNav', 'autoSelectOnScroll', 'selectedEntry', 'autoSelectOnScroll');
			await Migrators.moveOption('keyboardNav', 'clickFocus', 'selectedEntry', 'selectOnClick');
			await Migrators.moveOption('keyboardNav', 'addFocusBGColor', 'selectedEntry', 'addFocusBGColor');
			await Migrators.moveOption('keyboardNav', 'focusBGColor', 'selectedEntry', 'focusBGColor');
			await Migrators.moveOption('keyboardNav', 'focusBGColorNight', 'selectedEntry', 'focusBGColorNight');
			await Migrators.moveOption('keyboardNav', 'focusFGColorNight', 'selectedEntry', 'focusFGColorNight');
			await Migrators.moveOption('keyboardNav', 'addFocusBorder', 'selectedEntry', 'addFocusBorder');
			await Migrators.moveOption('keyboardNav', 'focusBorder', 'selectedEntry', 'focusBorder');
			await Migrators.moveOption('keyboardNav', 'focusBorderNight', 'selectedEntry', 'focusBorderNight');

			function updateFadeSpeed(value: ?number) {
				if (value === undefined || value === null || isNaN(value) || value < 0 || value > 1) {
					return '0.7';
				} else {
					return (1 - value).toFixed(2);
				}
			}

			await Migrators.forceUpdateOption('hover', 'fadeSpeed', updateFadeSpeed);
			await Migrators.forceUpdateOption('showParent', 'fadeSpeed', updateFadeSpeed);
			await Migrators.forceUpdateOption('subredditInfo', 'fadeSpeed', updateFadeSpeed);
			await Migrators.forceUpdateOption('userTagger', 'fadeSpeed', updateFadeSpeed);

			await Migrators.forceUpdateOption('commentTools', 'macros', (value: any) =>
				[
					['reddiquette', '[reddiquette](https://support.reddithelp.com/hc/articles/205926439-Reddiquette) '],
					['Promote RES', '[Reddit Enhancement Suite](https://redditenhancementsuite.com "also /r/Enhancement") '],
					['Current timestamp', '{{now}} '],
					...(value || []),
				],
			);

			await Migrators.moveOption('betteReddit', 'showUnreadCount', 'orangered', 'showUnreadCount');
			await Migrators.moveOption('betteReddit', 'retroUnreadCount', 'orangered', 'retroUnreadCount');
			await Migrators.moveOption('betteReddit', 'showUnreadCountInFavicon', 'orangered', 'showUnreadCountInFavicon');
			await Migrators.moveOption('betteReddit', 'unreadLinksToInbox', 'orangered', 'unreadLinksToInbox');
			await Migrators.moveOption('betteReddit', 'hideModMail', 'orangered', 'hideModMail');

			await Migrators.moveOption('quickMessage', 'quickModeratorMessage', 'quickMessage', 'handleSideLinks');

			await Migrators.updateOption('showKarma', 'useCommas', false, true);

			await Migrators.moveOption('keyboardNav', 'moveDown', 'keyboardNav', 'moveDownComment');
			await Migrators.moveOption('keyboardNav', 'moveUp', 'keyboardNav', 'moveUpComment');

			await Migrators.moveOption('userTagger', 'hoverInfo', 'userInfo', 'hoverInfo');
			await Migrators.moveOption('userTagger', 'useQuickMessage', 'userInfo', 'useQuickMessage');
			await Migrators.moveOption('userTagger', 'hoverDelay', 'userInfo', 'hoverDelay');
			await Migrators.moveOption('userTagger', 'fadeDelay', 'userInfo', 'fadeDelay');
			await Migrators.moveOption('userTagger', 'fadeSpeed', 'userInfo', 'fadeSpeed');
			await Migrators.moveOption('userTagger', 'gildComments', 'userInfo', 'gildComments');
			await Migrators.moveOption('userTagger', 'highlightButton', 'userInfo', 'highlightButton');
			await Migrators.moveOption('userTagger', 'highlightColor', 'userInfo', 'highlightColor');
			await Migrators.moveOption('userTagger', 'highlightColorHover', 'userInfo', 'highlightColorHover');
			await Migrators.moveOption('userTagger', 'USDateFormat', 'userInfo', 'USDateFormat');

			await Migrators.forceUpdateOption('notifications', 'notificationTypes', (rows: Array<Array<string>>) =>
				uniqBy(rows, ([modId, notificationId]) => `${modId}###${notificationId}`),
			);
		},
	}, {
		versionNumber: '4.7.0-scrubCaches',
		async go() {
			// Trailing '.' on some keys is important
			const cacheKeyParts = [
				'RESmodules.neverEndingReddit.lastPage',
				'RESmodules.neverEndingReddit.lastVisibleIndex',
				'RESUtils.cache',
				'RESUtils.moderatedSubCache',
				'RESUtils.sendFromCache',
				'RESUtils.userInfoCache',
				'RESmodules.keyboardNavLastIndex',
				'RESmodules.selectedThing.lastSelectedCache',
				'TBCache.', // may have been copied from foreground
				'Toolbox.',
				'RESmodules.betteReddit.msgCount.lastCheck',
				'RESmodules.subredditManager.subreddits.',
				'RESmodules.subredditManager.mySubredditList',
			];

			await (await Storage.keys())
				.filter(key => cacheKeyParts.some(part => key.includes(part)))
				.map(key => Storage.delete(key));
		},
	}, {
		versionNumber: '4.7.0-voteWeight',
		async go() {
			await Migrators.moveOption('userTagger', 'colorUser', 'userTagger', 'trackVoteWeight');
		},
	}, {
		versionNumber: '4.7.0-commentStyle',
		async go() {
			await Migrators.moveOption('styleTweaks', 'commentBoxes', 'commentStyle', 'commentBoxes');
			await Migrators.moveOption('styleTweaks', 'commentRounded', 'commentStyle', 'commentRounded');
			await Migrators.moveOption('styleTweaks', 'commentHoverBorder', 'commentStyle', 'commentHoverBorder');
			await Migrators.moveOption('styleTweaks', 'commentIndent', 'commentStyle', 'commentIndent');
			await Migrators.moveOption('styleTweaks', 'continuity', 'commentStyle', 'continuity');
		},
	}, {
		versionNumber: '4.7.0-keyboardNav-scrollStyle-better-name',
		async go() {
			await Migrators.moveOption('keyboardNav', 'scrollStyle', 'keyboardNav', 'linearScrollStyle');
		},
	}, {
		versionNumber: '4.7.0-hideLEC',
		async go() {
			await Migrators.updateOption('singleClick', 'hideLEC', false, true);
		},
	}, {
		versionNumber: '4.7.0-showImages-siteModuleIDs',
		async go() {
			await Migrators.moveOption('showImages', 'display uploadly', 'showImages', 'display_uploadly');
			await Migrators.moveOption('showImages', 'display eroshare', 'showImages', 'display_eroshare');
			await Migrators.moveOption('showImages', 'display iLoopit - gif maker', 'showImages', 'display_iloopit');
			await Migrators.moveOption('showImages', 'display Coub', 'showImages', 'display_coub');
			await Migrators.moveOption('showImages', 'display LiveCap', 'showImages', 'display_livecap');
			await Migrators.moveOption('showImages', 'display twitter', 'showImages', 'display_twitter');
			await Migrators.moveOption('showImages', 'display futurism', 'showImages', 'display_futurism');
			await Migrators.moveOption('showImages', 'display gfycat', 'showImages', 'display_gfycat');
			await Migrators.moveOption('showImages', 'display gifyoutube', 'showImages', 'display_gifs');
			await Migrators.moveOption('showImages', 'display vidble', 'showImages', 'display_vidble');
			await Migrators.moveOption('showImages', 'display fitbamob', 'showImages', 'display_fitbamob');
			await Migrators.moveOption('showImages', 'display giflike', 'showImages', 'display_giflike');
			await Migrators.moveOption('showImages', 'display CtrlV.in', 'showImages', 'display_ctrlv');
			await Migrators.moveOption('showImages', 'display snag.gy', 'showImages', 'display_snag');
			await Migrators.moveOption('showImages', 'display picshd', 'showImages', 'display_picshd');
			await Migrators.moveOption('showImages', 'display min.us', 'showImages', 'display_minus');
			await Migrators.moveOption('showImages', 'display fiveHundredPx', 'showImages', 'display_fiveHundredPx');
			await Migrators.moveOption('showImages', 'display flickr', 'showImages', 'display_flickr');
			await Migrators.moveOption('showImages', 'display steam', 'showImages', 'display_steam');
			await Migrators.moveOption('showImages', 'display deviantART', 'showImages', 'display_deviantart');
			await Migrators.moveOption('showImages', 'display tumblr', 'showImages', 'display_tumblr');
			await Migrators.moveOption('showImages', 'display memecrunch', 'showImages', 'display_memecrunch');
			await Migrators.moveOption('showImages', 'display imgflip', 'showImages', 'display_imgflip');
			await Migrators.moveOption('showImages', 'display livememe', 'showImages', 'display_livememe');
			await Migrators.moveOption('showImages', 'display makeameme', 'showImages', 'display_makeameme');
			await Migrators.moveOption('showImages', 'display memegen', 'showImages', 'display_memegen');
			await Migrators.moveOption('showImages', 'display redditbooru', 'showImages', 'display_redditbooru');
			await Migrators.moveOption('showImages', 'display youtube', 'showImages', 'display_youtube');
			await Migrators.moveOption('showImages', 'display vimeo', 'showImages', 'display_vimeo');
			await Migrators.moveOption('showImages', 'display soundcloud', 'showImages', 'display_soundcloud');
			await Migrators.moveOption('showImages', 'display clyp', 'showImages', 'display_clyp');
			await Migrators.moveOption('showImages', 'display memedad', 'showImages', 'display_memedad');
			await Migrators.moveOption('showImages', 'display ridewithgps', 'showImages', 'display_ridewithgps');
			await Migrators.moveOption('showImages', 'display photobucket', 'showImages', 'display_photobucket');
			await Migrators.moveOption('showImages', 'display giphy', 'showImages', 'display_giphy');
			await Migrators.moveOption('showImages', 'display streamable', 'showImages', 'display_streamable');
			await Migrators.moveOption('showImages', 'display qwipit', 'showImages', 'display_qwipit');
			await Migrators.moveOption('showImages', 'display radd.it', 'showImages', 'display_raddit');
			await Migrators.moveOption('showImages', 'display pastebin', 'showImages', 'display_pastebin');
			await Migrators.moveOption('showImages', 'display github gists', 'showImages', 'display_github');
			await Migrators.moveOption('showImages', 'display Microsoft OneDrive', 'showImages', 'display_onedrive');
			await Migrators.moveOption('showImages', 'display Oddshot', 'showImages', 'display_oddshot');
			await Migrators.moveOption('showImages', 'display Miiverse', 'showImages', 'display_miiverse');
			await Migrators.moveOption('showImages', 'display swirl', 'showImages', 'display_swirl');
		},
	}, {
		versionNumber: '4.7.1-changeDefaultImageMaxSizeRetry',
		async go() {
			await Migrators.updateOption('showImages', 'maxWidth', 640, '100%');
			await Migrators.updateOption('showImages', 'maxHeight', 480, '80%');
			await Migrators.updateOption('showImages', 'maxWidth', '640', '100%');
			await Migrators.updateOption('showImages', 'maxHeight', '480', '80%');
		},
	}, {
		versionNumber: '4.7.4-galleryFilmstripGranularity',
		async go() {
			await Migrators.moveOption('showImages', 'dontLoadAlbumsBiggerThan', 'showImages', 'filmstripLoadIncrement');
		},
	}, {
		versionNumber: '4.7.8-ner-hide-dupes',
		async go() {
			await Migrators.updateOption('neverEndingReddit', 'hideDupes', 'fade', 'hide');
		},
	}, {
		versionNumber: '5.0.1-disable-redditmedia-lookup',
		async go() {
			await Migrators.forceUpdateOption('showImages', 'expandoCommentRedirects', 'nothing');
		},
	}, {
		versionNumber: '5.0.2-reenable-redditmedia-expando',
		async go() {
			await Migrators.updateOption('showImages', 'expandoCommentRedirects', 'nothing', 'expando');
		},
	}, {
		versionNumber: '5.1.1-remove-multiredditnavbar-sectionlinks-workaround',
		async go() {
			await Migrators.forceUpdateOption('multiredditNavbar', 'sectionLinks', (sectionLinks: ?Array<Array<string>>) => {
				if (!sectionLinks) return;
				for (const row of sectionLinks) {
					row[1] = row[1].replace(/^\.\.\//, './');
				}
			});
		},
	}, {
		versionNumber: '5.3.1-enable-hardIgnore',
		async go() {
			await Migrators.forceUpdateOption('userTagger', 'hardIgnore', true);
		},
	}, {
		versionNumber: '5.3.5-remove-updates-css',
		async go() {
			await Migrators.forceUpdateOption('stylesheet', 'loadStylesheets', (rows: ?Array<Array<string>>) =>
				rows && rows.filter(row => row[0] !== 'https://cdn.redditenhancementsuite.com/updates.css'),
			);

			const hideFloatingPauseButton = 'res-neverEndingReddit-hideFloatingPauseButton';
			await Migrators.moveOption('stylesheet', 'bodyClasses', 'neverEndingReddit', 'showPauseButton', (rows: ?Array<Array<string>>) =>
				!!rows && rows.every(row => row[0] !== hideFloatingPauseButton),
			);
			await Migrators.forceUpdateOption('stylesheet', 'bodyClasses', (rows: ?Array<Array<string>>) =>
				rows && rows.filter(row => row[0] !== hideFloatingPauseButton),
			);

			let shouldHideTagline = false;
			await Migrators.forceUpdateOption('stylesheet', 'bodyClasses', (rows: ?Array<Array<string>>) => {
				if (!rows) return [];
				const filteredRows = rows.filter(row => row[0] !== 'res-hide-tagline-frontpage');
				shouldHideTagline = filteredRows.length < rows.length;
				return filteredRows;
			});
			if (shouldHideTagline) {
				Migrators.forceUpdateOption('stylesheet', 'snippets', (rows: ?Array<Array<string>>) => [
					...(rows || []),
					[
						'/* migrated from res-hide-tagline-frontpage */ .front-page .tagline { display: none; }',
						'everywhere',
					],
				]);
			}
		},
	}, {
		versionNumber: '5.3.6-enable-hideUnvotable',
		async go() {
			await Migrators.forceUpdateOption('styleTweaks', 'hideUnvotable', true);
		},
	}, {
		versionNumber: '5.3.7-automaticNightMode-to-enum',
		async go() {
			await Migrators.forceUpdateOption('nightMode', 'automaticNightMode', (value: unknown) => (value === true) ? 'user' : 'none');
		},
	}, {
		versionNumber: '5.5.0-commentLinks-rename',
		async go() {
			await Migrators.moveOption('keyboardNav', 'commentsLinkNumbers', 'keyboardNav', 'linkNumbers');
			await Migrators.moveOption('keyboardNav', 'commentsLinkNumberPosition', 'keyboardNav', 'linkNumberPosition');
			await Migrators.moveOption('keyboardNav', 'commentsLinkToggleExpando', 'keyboardNav', 'linkToggleExpando');
			await Migrators.moveOption('keyboardNav', 'commentsLinkNewTab', 'keyboardNav', 'linkNewTab');
		},
	}, {
		versionNumber: '5.5.1-maxSize-to-string',
		async go() {
			const toString = (x: unknown) => (x ? String(x) : '');
			await Migrators.forceUpdateOption('showImages', 'maxWidth', toString);
			await Migrators.forceUpdateOption('showImages', 'maxHeight', toString);
		},
	}, {
		versionNumber: '5.5.3-disable-userbarHider',
		async go() {
			const notificationsOptions = await Options.loadRaw('notifications');
			if (!notificationsOptions ||
				!notificationsOptions.notificationTypes ||
				!notificationsOptions.notificationTypes.value ||
				!notificationsOptions.notificationTypes.value.some(([modId, notificationId]) => modId === 'userbarHider' && notificationId === 'userbarState')) {
				// user has never toggled userbarHider, disable it
				Modules.setEnabled('userbarHider', false);
			}
		},
	}, {
		versionNumber: '5.5.11-update-notifications',
		async go() {
			await Migrators.updateOption('onboarding', 'updateNotification', 'releaseNotes', 'notification');
		},
	}, {
		versionNumber: '5.6.1-shard-tags',
		async go() {
			const tags = await Storage.get('RESmodules.userTagger.tags') || {};
			const remappedTags = mapKeys(tags, (v, k) => `tag.${k.toLowerCase()}`);
			await Storage.setMultiple(remappedTags);
		},
	}, {
		versionNumber: '5.6.2-remove-old-tags',
		async go() {
			await Storage.delete('RESmodules.userTagger.tags');
		},
	}, {
		versionNumber: '5.7.0-keyboardNav-showImages-decoupling',
		async go() {
			await Migrators.moveOption('keyboardNav', 'mediaBrowseMode', 'showImages', 'mediaBrowse');
		},
	}, {
		versionNumber: '5.7.1-shard-newCommentCount',
		async go() {
			const entries = await Storage.get('RESmodules.newCommentCount.counts') || {};
			const remappedEntries = mapKeys(entries, (v, k) => `newCommentCount.${k}`);
			await Storage.setMultiple(remappedEntries);
			await Storage.delete('RESmodules.newCommentCount.counts');
		},
	}, {
		versionNumber: '5.7.3-commandLine-menu-opening',
		async go() {
			await Migrators.moveOption('commandLine', 'launchFromMenuButton', 'RESMenu', 'gearIconClickAction', (launchFromMenu: unknown) =>
				launchFromMenu ? 'openCommandLine' : 'toggleMenuNoHover',
			);
		},
	}, {
		versionNumber: '5.7.4-shard-commentHidePersistor',
		async go() {
			const { hiddenThings } = await Storage.get('RESmodules.commentHidePersistor.hidePersistor') || {};
			if (!hiddenThings) return;
			const remappedEntries = Object.entries(hiddenThings).reduce((acc, [k, v]) => {
				const page = (execRegexes.comments(k) || [])[2];
				const collapsedThings = v.reduce((acc, k) => { acc[k] = true; return acc; }, {});
				if (page && v.length) acc[`commentHidePersistor.${page}`] = { updateTime: Date.now(), collapsedThings };
				return acc;
			}, ({} as { [key: string]: unknown }));
			await Storage.setMultiple(remappedEntries);
			await Storage.delete('RESmodules.commentHidePersistor.hidePersistor');
		},
	}, {
		versionNumber: '5.8.2-unshard-newCommentCount-subscriptions',
		async go() {
			const subscriptions: { [key: string]: unknown } = {};
			for (const [key, val] of Object.entries(await Storage.getAll())) {
				if (!key.startsWith('newCommentCount.')) continue;
				if ((val as any).subscriptionDate) subscriptions[key] = val;
				// don't bother deleting it; it's still valid for comment count storage
				// and it'll eventually be pruned as with any count
			}
			Storage.set('RESmodules.newCommentCount.subscriptions', subscriptions);
		},
	}, {
		versionNumber: '5.9.1-userTagger-refresh',
		async go() {
			let tags = await Storage.wrapPrefix('tag.', (): any => ({})).getAll();
			for (const tag of Object.values(tags)) {
				if (tag.votes > 0) tag.votesUp = tag.votes;
				if (tag.votes < 0) tag.votesDown = -tag.votes;
				Reflect.deleteProperty(tag, 'votes');
				if (tag.tag) tag.text = tag.tag;
				Reflect.deleteProperty(tag, 'tag');
				if (tag.ignore) tag.ignored = tag.ignore;
				Reflect.deleteProperty(tag, 'ignore');
			}
			tags = mapKeys(tags, (v, k) => `tag.${k}`); // Restore prefix
			await Storage.setMultiple(tags);
		},
	}, {
		versionNumber: '5.9.1-selectedEntry',
		async go() {
			await Migrators.moveOption('selectedEntry', 'addFocusBGColor', 'selectedEntry', 'setColors');
			await Migrators.moveOption('selectedEntry', 'focusBGColor', 'selectedEntry', 'backgroundColor');
			await Migrators.moveOption('selectedEntry', 'focusBGColorNight', 'selectedEntry', 'backgroundColorNight');
			await Migrators.moveOption('selectedEntry', 'focusFGColorNight', 'selectedEntry', 'textColorNight');
			await Migrators.moveOption('selectedEntry', 'addFocusBorder', 'selectedEntry', 'addOutline');
			await Migrators.moveOption('selectedEntry', 'focusBorder', 'selectedEntry', 'outlineStyle');
			await Migrators.moveOption('selectedEntry', 'focusBorderNight', 'selectedEntry', 'outlineStyleNight');

			if ((await Storage.get('RES.modulePrefs') || { selectedEntry: true }).selectedEntry === false) {
				await Options.set('selectedEntry', 'setColors', false);
				await Options.set('selectedEntry', 'addLine', true);
			}
		},
	}, {
		versionNumber: '5.9-no-option-spaces',
		async go() {
			await Migrators.moveOption('showImages', 'prefer RES albums', 'showImages', 'preferResAlbums');
		},
	}, {
		versionNumber: '5.9.2-numbers-to-strings',
		async go() {
			function stringify(x: unknown) {
				if (typeof x === 'number') return x.toString();
				return x;
			}

			await Migrators.forceUpdateOption('betteReddit', 'hideLinkFadeDelay', stringify);
			await Migrators.forceUpdateOption('commentDepth', 'defaultCommentDepth', stringify);
			await Migrators.forceUpdateOption('commentDepth', 'defaultMinimumComments', stringify);
			await Migrators.forceUpdateOption('commentStyle', 'commentIndent', stringify);
			await Migrators.forceUpdateOption('context', 'defaultContext', stringify);
			await Migrators.forceUpdateOption('dashboard', 'defaultPosts', stringify);
			await Migrators.forceUpdateOption('dashboard', 'tagsPerPage', stringify);
			await Migrators.forceUpdateOption('hover', 'openDelay', stringify);
			await Migrators.forceUpdateOption('hover', 'fadeDelay', stringify);
			await Migrators.forceUpdateOption('hover', 'fadeSpeed', stringify);
			await Migrators.forceUpdateOption('hover', 'width', stringify);
			await Migrators.forceUpdateOption('messageMenu', 'hoverDelay', stringify);
			await Migrators.forceUpdateOption('messageMenu', 'fadeDelay', stringify);
			await Migrators.forceUpdateOption('messageMenu', 'fadeSpeed', stringify);
			await Migrators.forceUpdateOption('multiredditNavbar', 'hoverDelay', stringify);
			await Migrators.forceUpdateOption('multiredditNavbar', 'fadeDelay', stringify);
			await Migrators.forceUpdateOption('multiredditNavbar', 'fadeSpeed', stringify);
			await Migrators.forceUpdateOption('neverEndingReddit', 'pauseAfterEvery', stringify);
			await Migrators.forceUpdateOption('newCommentCount', 'cleanComments', stringify);
			await Migrators.forceUpdateOption('newCommentCount', 'subscriptionLength', stringify);
			await Migrators.forceUpdateOption('nightMode', 'nightModeOverrideHours', stringify);
			await Migrators.forceUpdateOption('notifications', 'closeDelay', stringify);
			await Migrators.forceUpdateOption('notifications', 'fadeOutLength', stringify);
			await Migrators.forceUpdateOption('profileNavigator', 'hoverDelay', stringify);
			await Migrators.forceUpdateOption('profileNavigator', 'fadeDelay', stringify);
			await Migrators.forceUpdateOption('profileNavigator', 'fadeSpeed', stringify);
			await Migrators.forceUpdateOption('showImages', 'browsePreloadCount', stringify);
			await Migrators.forceUpdateOption('showImages', 'galleryPreloadCount', stringify);
			await Migrators.forceUpdateOption('showImages', 'bufferScreens', stringify);
			await Migrators.forceUpdateOption('showImages', 'selfTextMaxHeight', stringify);
			await Migrators.forceUpdateOption('showImages', 'commentMaxHeight', stringify);
			await Migrators.forceUpdateOption('showImages', 'filmstripLoadIncrement', stringify);
			await Migrators.forceUpdateOption('showImages', 'useSlideshowWhenLargerThan', stringify);
			await Migrators.forceUpdateOption('showImages', 'maxSimultaneousPlaying', stringify);
			await Migrators.forceUpdateOption('showParent', 'hoverDelay', stringify);
			await Migrators.forceUpdateOption('showParent', 'fadeDelay', stringify);
			await Migrators.forceUpdateOption('showParent', 'fadeSpeed', stringify);
			await Migrators.forceUpdateOption('styleTweaks', 'highlightTopLevelSize', stringify);
			await Migrators.forceUpdateOption('subredditInfo', 'hoverDelay', stringify);
			await Migrators.forceUpdateOption('subredditInfo', 'fadeDelay', stringify);
			await Migrators.forceUpdateOption('subredditInfo', 'fadeSpeed', stringify);
			await Migrators.forceUpdateOption('subredditManager', 'shortcutDropdownDelay', stringify);
			await Migrators.forceUpdateOption('subredditManager', 'shortcutEditDropdownDelay', stringify);
			await Migrators.forceUpdateOption('userInfo', 'hoverDelay', stringify);
			await Migrators.forceUpdateOption('userInfo', 'fadeDelay', stringify);
			await Migrators.forceUpdateOption('userInfo', 'fadeSpeed', stringify);
		},
	}, {
		versionNumber: '5.9-filteReddit-customFilter',
		async go() {
			function convertPatt(type: string, patt: unknown, key: 'criterion' | 'patt'): { [key: string]: string } | void {
				if (typeof patt !== 'string' || !patt.length || (/^\/(.*)\/([gim]+)?$/).test(patt)) return;
				if (type === 'postTitle') {
					return { [key]: `/${patt}/i` };
				} else if (['subreddit', 'domain', 'userFlair', 'linkFlair', 'username'].includes(type)) {
					return { [key]: `/^(${patt})\$/i` };
				}
			}

			const entries: { [key: string]: { filters: { [key: string]: unknown }, visible: unknown } } = {};
			const f = await Storage.wrapPrefix('RESmodules.filteReddit.', (): any => ({})).getAll();
			for (const [k, v] of Object.entries(f)) {
				if (typeof v === 'boolean') continue; // `filterlineVisibility` entries
				const visible = f[`filterlineVisibility.${k}`] || false;
				const entry = entries[`filterline.${k}`] = { filters: {}, visible };
				for (const [id, { criterion, state, key }] of Object.entries(v.filters || {})) {
					const type = key;
					// $FlowFixMe[cannot-spread-indexer] `convertPatt` returns at most a single `criterion` key
					entry.filters[id] = { type, state, criterion, ...convertPatt(type, criterion, 'criterion') };
				}
			}
			await Storage.setMultiple(entries);

			const { customFilters } = await Options.loadRaw('filteReddit') || {};
			if (customFilters) {
				for (const { body } of (customFilters.value || [])) {
					body.of.forEach(function traverseAndUpdate(v) {
						if (v.type === 'group') v.of.forEach(traverseAndUpdate);
						// $FlowFixMe[unsafe-object-assign] `v` is mutated in place
						else Object.assign(v, convertPatt(v.type, v.patt, 'patt'));
					});
				}
				await Options.set('filteReddit', 'customFiltersP', customFilters.value);
			}
		},
	}, {
		versionNumber: '5.11.1-settingsConsole-builder-tweak',
		async go() {
			const { customFiltersP, customFiltersC } = await Options.loadRaw('filteReddit') || {};
			let i = Date.now();
			for (const v of [...((customFiltersP && customFiltersP.value) || []), ...((customFiltersC && customFiltersC.value) || [])]) {
				const { body: { name }, ondemand } = v;
				v.opts = { ondemand, name };
				v.id = `customFilter-${String(i++)}`;
				// The trash values will be ignored by the builder, so no need to remove them
			}
			if (customFiltersP)	await Options.set('filteReddit', 'customFiltersP', customFiltersP.value);
			if (customFiltersC)	await Options.set('filteReddit', 'customFiltersC', customFiltersC.value);
		},
	}, {
		versionNumber: '5.13.3-userTagger-ignored-to-filteReddit',
		async go() {
			const ignoredUsers = Object.entries(await Storage.wrapPrefix('tag.', (): any => ({})).getAll())
				.filter(([, { ignored }]) => ignored)
				.map(([username]) => [username]);
			await Options.set('filteReddit', 'users', ignoredUsers);
		},
	}, {
		versionNumber: '5.13.3-filterline-effects-and-clean',
		async go() {
			function migrateFilters(filters: { [key: string]: any } = {}) {
				for (const [id, filter] of Object.entries(filters)) {
					if (!filter || typeof filter !== 'object') {
						delete filters[id];
						continue;
					}
					filter.effects = { hide: filter.state !== null, ...filter.sideEffects };
					if (filter.state === null) filter.state = true;
				}
			}

			let f = Storage.wrapPrefix('RESmodules.filteReddit.', (): any => ({}));
			for (const [k, v] of Object.entries(await f.getAll())) {
				if (k.startsWith('commentDefault') || k.startsWith('postDefault')) {
					migrateFilters(v);
					await f.set(k, v); // eslint-disable-line no-await-in-loop
				} else {
					await f.delete(k); // eslint-disable-line no-await-in-loop
				}
			}

			f = Storage.wrapPrefix('filterline.', (): any => ({}));
			for (const [k, v] of Object.entries(await f.getAll())) {
				if (v) {
					// This migration may already have been invoked for this filterline in a previous (failed) migration
					if (v.effects) continue;
					migrateFilters(v.filters);
					v.lastUsed = Date.now();
					await f.set(k, v); // eslint-disable-line no-await-in-loop
				} else {
					await f.delete(k); // eslint-disable-line no-await-in-loop
				}
			}
		},
	}, {
		versionNumber: '5.14.1-filteReddit-user-hardIgnore',
		async go() { /* Moved to next migration since option was deleted */ },
	}, {
		versionNumber: '5.14.2-filteReddit-user-hide-soft',
		async go() { /* Moved to later migration since option was heavily adjust */ },
	}, {
		versionNumber: '5.14.2-filteReddit-migration-repair',
		async go() {
			// Due to uncareful (and slow) migration in 5.14.0, filterlines migrated may have been
			// started over multiple times, resulting in filters erronously activating.
			// This tries to undo that by detecting whether all filters have been enabled,
			// and setting `hide` back to false if that's the case
			function migrateRepair(filters: Array<[string, any]>): ?true {
				const allHidden = filters.every(([, filter]) => filter.effects && Object.keys(filter.effects).length === 1 && filter.effects.hide);
				if (allHidden) {
					for (const [id, filter] of filters) {
						if (['users', 'subreddits', 'keywords', 'domains', 'flair'].includes(id)) continue;
						filter.effects = { hide: false };
					}
					return true;
				}
			}

			let f = Storage.wrapPrefix('RESmodules.filteReddit.', (): any => ({}));
			for (const [k, v] of Object.entries(await f.getAll())) {
				if (migrateRepair(Object.entries(v))) await f.set(k, v); // eslint-disable-line no-await-in-loop
			}

			f = Storage.wrapPrefix('filterline.', (): any => ({}));
			for (const [k, v] of Object.entries(await f.getAll())) {
				const filters = v && v.filters && Object.entries(v.filters);
				if (filters && filters.length) {
					if (migrateRepair(filters)) await f.set(k, v); // eslint-disable-line no-await-in-loop
				} else {
					await f.delete(k); // eslint-disable-line no-await-in-loop
				}
			}
		},
	}, {
		versionNumber: '5.14.3-filteReddit-user-action-collapse',
		async go() {
			const hardIgnoreOption = await Options.get('userTagger', 'hardIgnore') ||
				await Options.get('filteReddit', 'hardIgnoreUsers');

			let hardIgnore = hardIgnoreOption ? hardIgnoreOption.value : true;

			// The usersMatchAction option may have been manually set to placeholder after 5.14
			const usersMatchAction = await Options.get('filteReddit', 'usersMatchAction');
			if (usersMatchAction && usersMatchAction.value === 'placeholder') hardIgnore = false;

			await Options.set('filteReddit', 'usersMatchAction', hardIgnore ? 'hide' : 'placeholder');
		},
	}, {
		versionNumber: '5.14.4-new-module-subredditStyleToggle',
		async go() {
			await Migrators.moveOption('styleTweaks', 'subredditStyleBrowserToolbarButton', 'subredditStyleToggle', 'browserToolbarButton');
			await Migrators.moveOption('styleTweaks', 'subredditStyleCheckbox', 'subredditStyleToggle', 'checkbox');
			const ignored = await Storage.get('RESmodules.styleTweaks.ignoredSubredditStyles');
			if (ignored) {
				await Storage.set('RESmodules.subredditStyleToggle.ignored', ignored);
				await Storage.delete('RESmodules.styleTweaks.ignoredSubredditStyles');
			}
		},
	}, {
		versionNumber: '5.14.4-prune-interface',
		async go() {
			await Migrators.updateOption('newCommentCount', 'cleanComments', '7', '30');
			await Storage.delete('RESmodules.readComments.lastClean');
			await Storage.delete('RESmodules.newCommentCount.lastClean');
			await Storage.delete('RESmodules.commentHidePersistor.lastClean');
		},
	}, {
		versionNumber: '5.17.0-hover-instances-id',
		async go() {
			const instances = {};
			for (const instance of await Options.getValue('hover', 'instances') || []) {
				const id = instance[0] = instance[0].replace(/(dropdownList|infocard)\./, '');
				if (!id || instances[id]) continue;
				instances[id] = instance;
			}

			await Options.set('hover', 'instances', Object.values(instances));
		},
	}, {
		versionNumber: '5.17.0-notifications',
		async go() {
			Storage.delete('RESmodules.notifications.recent');

			const instances: { [key: string]: [string, unknown, unknown] } = {};
			for (const instance of await Options.getValue('notifications', 'notificationTypes') || []) {
				const id = `${instance[0]}-${instance[1]}`;
				// $FlowFixMe[constant-condition] defensive check kept from the original migration
				if (!id || instances[id]) continue;
				instances[id] = [id, instance[2], instance[3]];
			}

			await Options.set('notifications', 'notificationTypes', Object.values(instances));
		},
	}, {
		versionNumber: '5.17.0-firstRun-to-last',
		async go() {
			const firstRunStorage = Storage.wrapPrefix('RES.firstRun.', () => (null as null | boolean));
			const versions = Object.keys(await firstRunStorage.getAll());
			versions.sort((a, b) => a.localeCompare(b, undefined, { numerical: true }));
			await Storage.set('highestVersion', versions.slice(-1)[0] || null); await firstRunStorage.deleteMultiple(versions);
		},
	}, {
		versionNumber: '5.24.9-disable-accountSwitcher',
		async go() {
			await Modules.setEnabled('accountSwitcher', false);
		},
	},{
		versionNumber: '5.24.10-reenable-accountSwitcher',
		async go() {
			await Modules.setEnabled('accountSwitcher', true);
		},
	}, {
		versionNumber: '5.26.1-remove-noParticipation',
		async go() {
			await Options.storage.delete('noParticipation');
			await Modules.storage.delete('noParticipation');

			const isNoParticipationNotification = (id: unknown) => typeof id === 'string' && id.startsWith('noParticipation-');

			const notificationTypes = await Options.getValue('notifications', 'notificationTypes');
			if (Array.isArray(notificationTypes) && notificationTypes.some(([id]) => isNoParticipationNotification(id))) {
				await Options.set('notifications', 'notificationTypes', notificationTypes.filter(([id]) => !isNoParticipationNotification(id)));
			}

			const lastShown = Storage.wrapBlob('notifications.lastShown', (): number => 0);
			const lastShownIds = Object.keys(await lastShown.getAll()).filter(isNoParticipationNotification);
			if (lastShownIds.length) await lastShown.deleteMultiple(lastShownIds);
		},
	}, {
		versionNumber: '5.26.4-remove-quickMessage',
		async go() {
			await Options.storage.delete('quickMessage');
			await Modules.storage.delete('quickMessage');

			const lastSentAs = Storage.wrapPrefix('RESmodules.quickMessage.lastSentAs.', () => null);
			const lastSentAsKeys = Object.keys(await lastSentAs.getAll());
			if (lastSentAsKeys.length) await lastSentAs.deleteMultiple(lastSentAsKeys);

			for (const moduleId of ['userInfo', 'messageMenu']) {
				const options = await Options.storage.getNullable(moduleId); // eslint-disable-line no-await-in-loop
				if (options && Object.hasOwn(options, 'useQuickMessage')) {
					const { useQuickMessage, ...rest } = options;
					await Options.storage.set(moduleId, rest); // eslint-disable-line no-await-in-loop
				}
			}

			const isQuickMessageNotification = (id: unknown) => typeof id === 'string' && id.startsWith('quickMessage-');

			const notificationTypes = await Options.getValue('notifications', 'notificationTypes');
			if (Array.isArray(notificationTypes) && notificationTypes.some(([id]) => isQuickMessageNotification(id))) {
				await Options.set('notifications', 'notificationTypes', notificationTypes.filter(([id]) => !isQuickMessageNotification(id)));
			}

			const lastShown = Storage.wrapBlob('notifications.lastShown', (): number => 0);
			const lastShownIds = Object.keys(await lastShown.getAll()).filter(isQuickMessageNotification);
			if (lastShownIds.length) await lastShown.deleteMultiple(lastShownIds);
		},
	},

]; // ^^ Add new migrations ^^

const _migrationsToRun = getMigrationsToRun();

export async function migrate() {
	const migrations = await _migrationsToRun;
	if (!migrations.length) return;

	await forEachSeq(migrations, async currentMigration => {
		console.log('Migratating', currentMigration.versionNumber);
		await currentMigration.go();
		// Checkpoint, in case the next migration crashes
		Storage.set('RESOptionsVersion', currentMigration.versionNumber);
	});

	console.log('All remaining migrations completed.');
}

async function getMigrationsToRun() {
	const lastMigratedVersion = await getLastMigratedVersion();

	// false specifically; we want to run all migrations on `null`
	if (lastMigratedVersion === false) {
		// Set the migrated version to the current latest migration,
		// in case the above loop didn't run (i.e. on first install)
		Storage.set('RESOptionsVersion', migrations.slice(-1)[0].versionNumber);
		return [];
	}

	return migrations.slice(migrations.findLastIndex(({ versionNumber }) => versionNumber === lastMigratedVersion) + 1);
}

// Returns a string like "4.5.0.1" (the last migration run),
// null (run all migrations), or false (do not run migrations)
async function getLastMigratedVersion(): Promise<string | null | false> {
	const RESOptionsVersion = await Storage.get('RESOptionsVersion');

	if (typeof RESOptionsVersion === 'undefined') {
		// Error occured sometime in the past, abort
		console.warn('RESOptionsVersion was undefined');
		return false;
	} else if (RESOptionsVersion !== null) {
		// Migration has run before; verify/sanitize the version number
		if ((/^\d$/).test(RESOptionsVersion)) {
			// Legacy format: integer number
			const legacyOptionVersionMapping = ['4.5.0.0', '4.5.0.1'];
			return legacyOptionVersionMapping[RESOptionsVersion - 1];
		} else if (!migrations.map(m => m.versionNumber).includes(RESOptionsVersion)) {
			// Abort, abort! Probably downgraded
			console.warn(`Couldn't find a migration matching RESOptionsVersion = ${RESOptionsVersion}`);
			return false;
		} else {
			// RESOptionsVersion is a valid migration version number
			return RESOptionsVersion;
		}
	} else if (await Storage.has('RES.firstRun.4.5.0.2')) {
		// 4.5.0.2 bug: RESOptionsVersion was not set on fresh installs.
		return '4.5.0.2';
	} else if (
		await Storage.has('RES.firstRun.4.3.2.1') ||
		await Storage.has('RES.firstRun.4.3.1.2') ||
		await Storage.has('RES.firstRun.4.3.0.3') ||
		await Storage.has('RES.firstRun.4.2.0.2') ||
		await Storage.has('RES.firstRun.4.1.5')
	) {
		// Upgraded from old version to a version which supports migrations; run all migrations
		return null;
	} else {
		// New install, no migrations necessary
		return false;
	}
}
