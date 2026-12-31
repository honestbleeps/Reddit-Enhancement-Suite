/* @flow */

import $ from 'jquery';
import { debounce } from '../utils/functional';
import { Module } from '../core/module';
import * as Modules from '../core/modules';
import {
	Alert,
	Thing,
	addCSS,
	hide,
	unhide,
	CreateElement,
	isPageType,
	loggedInUser,
	watchForThings,
	watchForElements,
} from '../utils';
import { _addHeaderId } from '../utils/dom';
import { i18n } from '../environment';
import { Expando } from './showImages/expando';
import * as SubredditManager from './subredditManager';

export const module: Module<any> = new Module('betteReddit');

module.moduleName = 'betteRedditName';
module.category = 'appearanceCategory';
module.description = 'betteRedditDesc';
module.options = {
	commentsLinksNewTabs: {
		type: 'boolean',
		value: false,
		description: 'betteRedditCommentsLinksNewTabDesc',
		title: 'betteRedditCommentsLinksNewTabTitle',
	},
	fixHideLinks: {
		type: 'boolean',
		value: true,
		description: 'betteRedditFixHideLinksDesc',
		title: 'betteRedditFixHideLinksTitle',
	},
	hideLinkInstant: {
		type: 'boolean',
		value: false,
		description: 'betteRedditHideLinkInstantDesc',
		title: 'betteRedditHideLinkInstantTitle',
		dependsOn: options => options.fixHideLinks.value,
	},
	hideLinkFadeDelay: {
		type: 'text',
		value: '5000',
		description: 'betteRedditHideLinkFadeDelayDesc',
		title: 'betteRedditHideLinkFadeDelayTitle',
		advanced: true,
		dependsOn: options => options.fixHideLinks.value && !options.hideLinkInstant.value,
	},
	pinHeader: {
		type: 'enum',
		values: [{
			name: 'None',
			value: 'none',
		}, {
			name: 'Subreddit Bar only',
			value: 'sub',
		}, {
			name: 'User Bar',
			value: 'userbar',
		}, {
			name: 'Subreddit Bar and User bar',
			value: 'subanduser',
		}, {
			name: 'Full Header',
			value: 'header',
		}],
		value: 'none',
		description: 'betteRedditPinHeaderDesc',
		title: 'betteRedditPinHeaderTitle',
		bodyClass: 'pinHeader',
	},
	permanentVerticalScrollbar: {
		type: 'boolean',
		value: true,
		description: 'betteRedditPermanentVerticalScrollbarDesc',
		title: 'betteRedditPermanentVerticalScrollbarTitle',
		bodyClass: true,
	},
	showLastEditedTimestamp: {
		type: 'boolean',
		value: true,
		description: 'betteRedditShowLastEditedTimestampDesc',
		title: 'betteRedditShowLastEditedTimestampTitle',
		bodyClass: true,
	},
	scoreHiddenTimeLeft: {
		type: 'boolean',
		value: true,
		description: 'betteRedditScoreHiddenTimeLeftDesc',
		title: 'betteRedditScoreHiddenTimeLeftTitle',
	},
	showTimestampPosts: {
		type: 'boolean',
		value: false,
		description: 'betteRedditShowTimestampPostsDesc',
		title: 'betteRedditShowTimestampPostsTitle',
		bodyClass: true,
	},
	showTimestampComments: {
		type: 'boolean',
		value: false,
		description: 'betteRedditShowTimestampCommentsDesc',
		title: 'betteRedditShowTimestampCommentsTitle',
		bodyClass: true,
	},
	showTimestampSidebar: {
		type: 'boolean',
		value: false,
		description: 'betteRedditShowTimestampSidebarDesc',
		title: 'betteRedditShowTimestampSidebarTitle',
		bodyClass: true,
	},
	showTimestampWiki: {
		type: 'boolean',
		value: false,
		description: 'betteRedditShowTimestampWikiDesc',
		title: 'betteRedditShowTimestampWikiTitle',
		bodyClass: true,
	},
	showTimestampModerationLog: {
		type: 'boolean',
		value: false,
		description: 'betteRedditShowTimestampModerationLogDesc',
		title: 'betteRedditShowTimestampModerationLogTitle',
		bodyClass: true,
	},
	restoreSavedTab: {
		type: 'boolean',
		value: false,
		description: 'betteRedditRestoreSavedTabDesc',
		title: 'betteRedditRestoreSavedTabTitle',
	},
	doNoCtrlF: {
		type: 'boolean',
		value: false,
		description: 'betteRedditDoNoCtrlFDesc',
		title: 'betteRedditDoNoCtrlFTitle',
	},
	showHiddenSortOptions: {
		type: 'boolean',
		value: false,
		description: 'betteRedditShowHiddenSortOptionsDesc',
		title: 'betteRedditShowHiddenSortOptionsTitle',
		bodyClass: true,
	},
	truncateLongLinks: {
		type: 'boolean',
		value: false,
		description: 'betteRedditTruncateLongLinksDesc',
		title: 'betteRedditTruncateLongLinksTitle',
		bodyClass: true,
	},
	commentCollapseInInbox: {
		type: 'boolean',
		value: false,
		description: 'betteRedditCommentCollapseInInboxDesc',
		title: 'betteRedditCommentCollapseInInboxTitle',
		bodyClass: true,
	},
	blankPageUntilMeaningfulContent: {
		type: 'boolean',
		value: false,
		description: 'betteRedditBlankPageUntilMeaningfulContentDesc',
		title: 'betteRedditBlankPageUntilMeaningfulContentTitle',
	},
	restrictScrollEvents: {
		type: 'boolean',
		value: false,
		description: 'betteRedditRestrictScrollEventsDesc',
		title: 'betteRedditRestrictScrollEventsTitle',
		advanced: true,
	},
};

module.exclude = [
	'd2x',
];

module.beforeLoad = () => {
	if (module.options.blankPageUntilMeaningfulContent.value) {
		document.documentElement.classList.add('res-hide-body');
	}

	if (module.options.commentsLinksNewTabs.value) {
		watchForThings(['comment'], comment => {
			const body = comment.getTextBody();
			if (body) for (const link of body.querySelectorAll('a')) commentsLinksNewTabs((link as any));
		});
	}

	if (module.options.fixHideLinks.value) {
		watchForThings(['post'], fixHideLinks);
	}

	if (module.options.doNoCtrlF.value) {
		watchForElements(['page'], '.side a.reddit-comment-link', applyNoCtrlF);
		watchForThings(null, thing => {
			for (const link of thing.entry.querySelectorAll<HTMLElement>('ul.flat-list.buttons li a')) applyNoCtrlF(link);
		});
	}

	switch (module.options.pinHeader.value) {
		case 'userbar':
			_addHeaderId('header-bottom-right', true);
			break;
		case 'sub':
			_addHeaderId('sr-header-area');
			break;
		case 'subanduser':
			_addHeaderId('sr-header-area');
			_addHeaderId('header-bottom-right', true);
			break;
		case 'header':
			_addHeaderId('header');
			break;
		case 'none':
		default:
			break;
	}

	if (module.options.restrictScrollEvents.value) {
		const scr = document.createElement('script');
		scr.innerHTML = `{
			// Prevents overzealous Reddit scroll listeners from constantly mutating the DOM while scrolling
			let debounce, lastEvent;
			window.addEventListener('scroll', e => {
				// Note that '_.debounce' uses Reddit's instance of Lodash
				if (!debounce) debounce = _.debounce(e => window.dispatchEvent(e), 300);
				if (e === lastEvent) return;
				lastEvent = e;
				debounce(e);
				e.stopImmediatePropagation();
			}, true);
		}`;
		document.documentElement.append(scr);
	}
};

module.contentStart = () => {
	if (module.options.blankPageUntilMeaningfulContent.value) {
		document.documentElement.classList.remove('res-hide-body');
	}

	if (module.options.scoreHiddenTimeLeft.value && isPageType('comments', 'commentsLinklist')) {
		$(document.body).on('mouseenter', '.score-hidden', function(this: any) {
			const timeNode = $(this).siblings('time').get(0);
			if (timeNode) {
				if (!this.getAttribute('title').includes('revealed')) {
					const scoreHiddenDuration = parseInt(this.getAttribute('title').match(/[0-9]+/)[0], 10);
					// $FlowFixMe[incompatible-type] <time> elements always have a datetime attribute
					const postTime = new Date(timeNode.getAttribute('datetime')).getTime();
					const minutesLeft = Math.ceil((postTime + scoreHiddenDuration * 60000 - new Date().getTime()) / 60000);
					if (minutesLeft >= 1) {
						this.setAttribute('title', `score will be revealed in ${minutesLeft} minute${minutesLeft > 1 ? 's' : ''}`);
					} else {
						this.setAttribute('title', 'reload page to reveal score');
					}
				}
			}
		});
	}

	const user = loggedInUser();
	if (module.options.restoreSavedTab.value && user && document.querySelector('.with-listing-chooser:not(.profile-page)')) {
		restoreSavedTab(user);
	}

	switch (module.options.pinHeader.value) {
		case 'header':
			pinHeader();
			break;
		case 'sub':
			pinSubredditBar();
			break;
		case 'subanduser':
			pinSubredditBar();
			pinUserBar();
			break;
		case 'userbar':
			pinUserBar();
			break;
		default:
			break;
	}
};

function commentsLinksNewTabs(link: HTMLAnchorElement) {
	link.target = '_blank';
	link.rel = 'noopener noreferer';
}

function fixHideLinks(thing: Thing) {
	const orig = thing.getHideElement();
	if (!orig) return;

	const a = document.createElement('a');
	a.className = 'noCtrlF';
	a.href = 'javascript:void 0'; // eslint-disable-line no-script-url
	a.dataset.eventAction = orig.dataset.eventAction;
	a.dataset.text = i18n(
		orig.dataset.eventAction === 'hide' ?
			'betteRedditHideLinkLabel' :
			'betteRedditUnhideLinkLabel',
	);
	a.addEventListener('click', () => hideLink(a));

	orig.replaceWith(a);
}

const hideTimer: Map<HTMLElement, number> = new Map();

async function hideLink(clickedLink: HTMLElement, action: string | void = clickedLink.dataset.eventAction) {
	const timeout = module.options.hideLinkInstant.value ?
		null :
		parseInt(module.options.hideLinkFadeDelay.value, 10);

	const thing = Thing.checkedFrom(clickedLink);

	if (action === 'hide') {
		// Native expandos does not know that the post is being hidden, so collapse them manually
		const expando = Expando.getEntryExpandoFrom(thing);
		if (expando && expando.types.includes('native')) expando.collapse();

		if (timeout === null) {
			if (!isPageType('comments')) $(thing.element).hide();
		} else {
			hideTimer.set(clickedLink, setTimeout(() => {
				if (clickedLink.dataset.eventAction === action) return; // It may have been unhidden
				$(thing.element).fadeOut(300);
			}, timeout));
		}
	}

	try {
		if (action === 'hide') await hide(thing);
		else await unhide(thing);
	} catch (e) {
		Alert.open(i18n(action === 'hide' ? 'betteRedditHideSubmissionError' : 'betteRedditUnhideSubmissionError'));
		$(thing.element).show();
		throw e;
	}
}

function pinSubredditBar() {
	// Make the subreddit bar at the top of the page a fixed element
	// The subreddit manager code changes the document's structure
	const sm = Modules.isRunning(SubredditManager);

	const sb = document.getElementById('sr-header-area');
	if (!sb) {
		return; // reddit is under heavy load
	}
	const header = document.getElementById('header');

	// add a dummy <div> inside the header to replace the subreddit bar (for spacing)
	const spacer = document.createElement('div');
	// null parameter is necessary for FF3.6 compatibility.
	spacer.style.paddingTop = window.getComputedStyle(sb, null).paddingTop;
	spacer.style.paddingBottom = window.getComputedStyle(sb, null).paddingBottom;

	// HACK: for some reason, if the SM is enabled, the SB gets squeezed horizontally,
	//       and takes up three rows of vertical space (even at low horizontal resolution).
	if (sm) {
		spacer.style.height = `${parseInt(window.getComputedStyle(sb, null).height, 10) / 3 - 3}px`;
	} else {
		spacer.style.height = window.getComputedStyle(sb, null).height;
	}

	// add the spacer; take the subreddit bar out of the header and put it above
	// $FlowFixMe[incompatible-use] #header exists when #sr-header-area does
	header.insertBefore(spacer, sb);
	document.body.insertBefore(sb, header);

	// make it fixed
	addCSS(`
		#header-bottom-left {
			margin-top: 19px;
		}

		div#sr-header-area {
			position: fixed;
			z-index: 10000 !important;
			left: 0;
			right: 0;
		}
	`);
	pinCommonElements(sm);
}

function pinUserBar() {
	const header = document.getElementById('header-bottom-left');
	const userbar = document.getElementById('header-bottom-right');

	window.addEventListener('scroll', debounce(() => {
		// $FlowFixMe[incompatible-use] #header-bottom-left is assumed to exist
		if (header.getBoundingClientRect().top > 0) {
			// $FlowFixMe[incompatible-use] #header-bottom-right is assumed to exist
			userbar.classList.remove('res-floating-userbar');
		} else {
			// $FlowFixMe[incompatible-use] #header-bottom-right is assumed to exist
			userbar.classList.add('res-floating-userbar');
		}
	}, 300));

	pinCommonElements();
}

/*
 * Modify the header so that its position is fixed to the top.
 */
function pinHeader() {
	const sm = Modules.isRunning(SubredditManager);

	const header = document.getElementById('header');

	if (!header) {
		console.error('No element found with ID "header".');
		return;
	}

	const headerHeight = $('#header').outerHeight(true);

	// Add fixed positioning to all relevant elements.
	addCSS(`
		#header,
		#RESAccountSwitcherDropdown {
			position: fixed;
		}
	`);
	pinCommonElements(sm);

	// Ensure the header remains in its original position at the top of the page.
	// We can't change the z-index because themes often rely on it being a certain value.
	addCSS(`
		#header {
			top: 0;
			left: 0;
			right: 0;
			bottom: auto;
		}
	`);

	// Spacer height should be equal to header (including padding, margins, etc).
	$('<div>', {
		id: 'RESPinnedHeaderSpacer',
		height: headerHeight,
	}).insertBefore(header);
}

function pinCommonElements(sm?: boolean) {
	// pin the elements common to both pinHeader() and pinSubredditBar()
	if (sm) {
		// RES's subreddit menu
		addCSS(`
			#RESSubredditGroupDropdown,
			#srList,
			#RESShortcutsAddFormContainer,
			#editShortcutDialog {
				position: fixed !important;
			}
		`);
	} else {
		addCSS(`
			#sr-more-link {
				position: fixed;
			}
		`);
	}
}

function restoreSavedTab(user: string) {
	CreateElement.tabMenuItem({
		text: 'saved',
		onChange: () => { location.href = `/user/${user}/saved/`; },
	});
}

function applyNoCtrlF(element: HTMLElement) {
	if (element.classList.contains('noCtrlF')) return;

	element.classList.add('noCtrlF');
	element.dataset.text = element.textContent;
	element.textContent = '';
}
