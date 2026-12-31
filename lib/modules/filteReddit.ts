import { memoize, once, sortBy, isEmpty, groupBy, pull } from '../utils/functional';
import { markdown } from 'snudown-js';
import { Module } from '../core/module';
import * as Options from '../core/options';
import {
	BodyClasses,
	SelectedThing,
	batch,
	currentDomain,
	currentSubreddit,
	currentUserProfile,
	fullLocation,
	CreateElement,
	extendDeep,
	indexOptionTable,
	isCurrentMultireddit,
	isCurrentSubreddit,
	isAppType,
	isPageType,
	mutex,
	waitForDescendant,
	watchForShredditPosts,
	watchForThings,
	scrollToElement,
	string,
} from '../utils';
import { Storage, context, ajax, i18n } from '../environment';
import type { BuilderRootValue, BuilderValue } from '../core/module';
import type { ShredditPost, Thing } from '../utils';
import type { RedditListing, RedditLink } from '../types/reddit';
import * as CommandLine from './commandLine';
import * as CustomToggles from './customToggles';
import * as Notifications from './notifications';
import * as RESTips from './RESTips';
import type { Tip } from './RESTips';
import * as Cases from './filteReddit/cases';
import { Case } from './filteReddit/Case';
import { Filterline } from './filteReddit/Filterline';
import { ExternalFilter } from './filteReddit/ExternalFilter';
import type { Filter as BaseFilter } from './filteReddit/Filter';

export const module: Module<any> = new Module('filteReddit');

module.moduleName = 'filteRedditName';
module.category = 'subredditsCategory';
module.worksOnNewReddit = true;
module.description = 'filteRedditDesc';
module.keywords = ['filterreddit'];
module.options = {
	hideUntilProcessed: {
		type: 'boolean',
		value: true,
		description: 'filteRedditHideUntilProcessedDesc',
		title: 'filteRedditHideUntilProcessedTitle',
		advanced: true,
		oldRedditOnly: true,
	},
	NSFWfilter: {
		type: 'boolean',
		value: false,
		description: 'filteRedditNSFWfilterDesc',
		title: 'filteRedditNSFWfilterTitle',
	},
	allowNSFW: {
		type: 'table',
		addRowText: 'filteRedditAddSubreddits',
		description: 'filteRedditAllowNSFWDesc',
		title: 'filteRedditAllowNSFWTitle',
		fields: [{
			key: 'subreddits',
			name: 'filteRedditSubreddits',
			type: 'list',
			listType: 'subreddits',
		}, {
			key: 'where',
			name: 'filteRedditAllowNSFWWhere',
			type: 'enum',
			values: [{
				name: 'filteRedditEverywhere',
				value: 'everywhere',
			}, {
				name: 'filteRedditAllowNSFWWhenBrowsingSubreddit',
				value: 'visit',
			}],
			value: 'everywhere',
		}],
		value: ([] as Array<[string, 'everywhere' | 'visit']>),
	},
	NSFWQuickToggle: {
		type: 'boolean',
		value: true,
		description: 'filteRedditNSFWQuickToggleDesc',
		title: 'filteRedditNSFWQuickToggleTitle',
		advanced: true,
		oldRedditOnly: true,
	},
	showFilterline: {
		type: 'boolean',
		value: false,
		description: 'filteRedditShowFilterlineDesc',
		title: 'filteRedditShowFilterlineTitle',
		oldRedditOnly: true,
	},
	excludeOwnPosts: {
		type: 'boolean',
		value: true,
		description: 'filteRedditExcludeOwnPostsDesc',
		title: 'filteRedditExcludeOwnPostsTitle',
	},
	excludeModqueue: {
		type: 'boolean',
		value: true,
		description: 'filteRedditExcludeModqueueDesc',
		title: 'filteRedditExcludeModqueueTitle',
		oldRedditOnly: true,
	},
	excludeUserPages: {
		type: 'boolean',
		value: false,
		description: 'filteRedditExcludeUserPagesDesc',
		title: 'filteRedditExcludeUserPagesTitle',
	},
	keywords: {
		type: 'table',
		addRowText: 'filteRedditAddFilter',
		fields: [{
			key: 'keyword',
			name: 'filteRedditKeyword',
			type: 'text',
		}, {
			key: 'applyTo',
			name: 'filteRedditApplyTo',
			type: 'enum',
			values: [{
				name: 'filteRedditEverywhere',
				value: 'everywhere',
			}, {
				name: 'filteRedditEverywhereBut',
				value: 'exclude',
			}, {
				name: 'filteRedditOnlyOn',
				value: 'include',
			}],
			value: 'everywhere',
		}, {
			key: 'subreddits',
			name: 'subreddits',
			type: 'list',
			listType: 'subreddits',
		}, {
			key: 'unlessKeyword',
			name: 'unlessKeyword',
			type: 'text',
		}],
		value: [],
		description: 'filteRedditKeywordsDesc',
		title: 'filteRedditKeywordsTitle',
	},
	subreddits: {
		type: 'table',
		addRowText: 'filteRedditAddFilter',
		fields: [{
			key: 'subreddit',
			name: 'filteRedditSubredditsSubreddits',
			type: 'text',
		}],
		value: [],
		description: 'filteRedditSubredditsDesc',
		title: 'filteRedditSubredditsTitle',
		onChange() {
			if (module.options.useRedditFilters.value) {
				reconcileNativeFilters();
			}
		},
	},
	filterSubredditsFrom: {
		type: 'enum',
		value: 'everywhere-except-subreddit',
		values: [{
			name: 'filteRedditFilterSubredditsEverywhereButSubreddit',
			value: 'everywhere-except-subreddit',
		}, {
			name: 'filteRedditEverywhere',
			value: 'everywhere',
		}, {
			name: 'filteRedditFilterSubredditsAllPopularAndDomain',
			value: 'legacy',
		}],
		description: 'filteRedditFilterSubredditsFromDesc',
		title: 'filteRedditFilterSubredditsFromTitle',
	},
	useRedditFilters: {
		type: 'boolean',
		value: false,
		description: 'filteRedditUseRedditFiltersDesc',
		title: 'filteRedditUseRedditFiltersTitle',
		onChange() {
			if (module.options.useRedditFilters.value) {
				reconcileNativeFilters();
			}
		},
	},
	forceSyncFilters: {
		type: 'button',
		text: 'filteRedditForceSyncFiltersLabel',
		description: 'filteRedditForceSyncFiltersDesc',
		title: 'filteRedditForceSyncFiltersTitle',
		callback() {
			return reconcileNativeFilters({ warnNotLoggedIn: true });
		},
	},
	comments: {
		type: 'table',
		addRowText: 'filteRedditAddFilter',
		fields: [{
			key: 'keyword',
			name: 'filteRedditKeyword',
			type: 'text',
		}, {
			key: 'applyTo',
			name: 'filteRedditApplyTo',
			type: 'enum',
			values: [{
				name: 'filteRedditEverywhere',
				value: 'everywhere',
			}, {
				name: 'filteRedditEverywhereBut',
				value: 'exclude',
			}, {
				name: 'filteRedditOnlyOn',
				value: 'include',
			}],
			value: 'everywhere',
		}, {
			key: 'subreddits',
			name: 'subreddits',
			type: 'list',
			listType: 'subreddits',
		}],
		value: [],
		description: 'filteRedditCommentContentDesc',
		title: 'filteRedditCommentContentTitle',
		oldRedditOnly: true,
	},
	commentsHideReplies: {
		type: 'boolean',
		value: false,
		description: 'filteRedditCommentContentHideRepliesDesc',
		title: 'filteRedditCommentContentHideRepliesTitle',
		oldRedditOnly: true,
	},
	users: {
		type: 'table',
		addRowText: 'filteRedditAddFilter',
		fields: [{
			key: 'username',
			name: 'filteRedditUsername',
			type: 'text',
		}],
		value: [],
		description: 'filteRedditUsersDesc',
		title: 'filteRedditUsersTitle',
	},
	usersMatchAction: {
		type: 'enum',
		value: 'hide',
		values: [{
			name: 'Hidden',
			value: 'hide',
		}, {
			name: 'Replaced with placeholder',
			value: 'placeholder',
		}],
		description: 'filteRedditUsersMatchActionDesc',
		title: 'filteRedditUsersMatchActionTitle',
		oldRedditOnly: true,
	},
	usersMatchRepliesAction: {
		type: 'enum',
		value: 'collapse',
		values: [{
			name: 'Kept visible',
			value: '',
		}, {
			name: 'Collapsed',
			value: 'collapse',
		}, {
			name: 'Hidden',
			value: 'propagate',
		}],
		description: 'filteRedditUsersMatchRepliesActionDesc',
		title: 'filteRedditUsersMatchRepliesActionTitle',
		oldRedditOnly: true,
	},
	domains: {
		type: 'table',
		addRowText: 'filteRedditAddFilter',
		fields: [{
			key: 'keyword',
			name: 'filteRedditKeyword',
			type: 'text',
		}, {
			key: 'applyTo',
			name: 'filteRedditApplyTo',
			type: 'enum',
			values: [{
				name: 'filteRedditEverywhere',
				value: 'everywhere',
			}, {
				name: 'filteRedditEverywhereBut',
				value: 'exclude',
			}, {
				name: 'filteRedditOnlyOn',
				value: 'include',
			}],
			value: 'everywhere',
		}, {
			key: 'subreddits',
			name: 'filteRedditSubreddits',
			type: 'list',
			listType: 'subreddits',
		}],
		value: [],
		description: 'filteRedditDomainsDesc',
		title: 'filteRedditDomainsTitle',
	},
	flair: {
		type: 'table',
		addRowText: 'filteRedditAddFilter',
		fields: [{
			key: 'keyword',
			name: 'filteRedditKeyword',
			type: 'text',
		}, {
			key: 'applyTo',
			name: 'filteRedditApplyTo',
			type: 'enum',
			values: [{
				name: 'filteRedditEverywhere',
				value: 'everywhere',
			}, {
				name: 'filteRedditEverywhereBut',
				value: 'exclude',
			}, {
				name: 'filteRedditOnlyOn',
				value: 'include',
			}],
			value: 'everywhere',
		}, {
			key: 'subreddits',
			name: 'filteRedditSubreddits',
			type: 'list',
			listType: 'subreddits',
		}],
		value: [],
		description: 'filteRedditFlairDesc',
		title: 'filteRedditFlairTitle',
	},
	customFiltersP: {
		type: 'builder',
		description: 'filteRedditCustomFiltersDesc',
		title: 'filteRedditCustomFiltersPTitle',
		value: [],
		addItemText: 'filteRedditAddCustomFilter',
		defaultTemplate() {
			return {
				note: '',
				ver: 3,
				body: Cases.getConditions('group'),
				id: `customFilter-${Date.now()}`,
				opts: {
					ondemand: false,
					name: '',
				},
			};
		},
		customOptionsFields: [
			['Name: ', { type: 'text', id: 'name' }],
			[{ type: 'check', id: 'ondemand', label: 'On-demand only' }],
		],
		get cases() { Cases.populatePrimitives(); return { ...Cases.getByContext('post'), ...Cases.getByContext('browse') }; },
	},
	customFiltersC: {
		type: 'builder',
		description: 'filteRedditCustomFiltersDesc',
		title: 'filteRedditCustomFiltersCTitle',
		value: [],
		addItemText: 'filteRedditAddCustomFilter',
		defaultTemplate() {
			return {
				note: '',
				ver: 3,
				body: Cases.getConditions('group'),
				id: `customFilter-${Date.now()}`,
				opts: {
					ondemand: false,
					name: '',
					propagate: false,
				},
			};
		},
		customOptionsFields: [
			['Name: ', { type: 'text', id: 'name' }],
			[{ type: 'check', id: 'ondemand', label: 'On-demand only' }],
			[{ type: 'check', id: 'propagate', label: 'Also hide replies' }],
		],
		get cases() { Cases.populatePrimitives(); return { ...Cases.getByContext('comment'), ...Cases.getByContext('browse') }; },
		oldRedditOnly: true,
	},
};

module.include = [
	'linklist',
	'modqueue',
	'profile',
	'comments',
	'commentsLinklist',
	'search',
	'd2x',
];

const featureTips: { [key: string]: Tip } = {
	filterline: {
		message: `
RES allows you to easily apply complex filters to post listings and comments. To toggle Filterline, click on the tab.
	`,
		title: 'Filterline',
		position: 'belowCenter',
		quiet: true,
	},
	filterlineVisible: {
		// Wrap as to avoid loading markdown unnecessarily
		message: () => markdown(`
* Click once on a filter to enable it (e.g. clicking \`expando\` will only show posts with embedded media).
* Click again to only show posts which do not not match.
* A third click makes the filter inactive.
* To clear a filter, right-click on it.
* **Hover** on it to modify conditions, highlight or permanently hide all matches.

To find more filters and options, hover on icon to the left.

You can use the currently selected post as a basis for a new filter. To do this, click on **=** to the right of the filter name.

**Complex filter** creates filters which matches when \`none\`, \`one\`, \`any\`, or \`all\` of the subfilters matches. Click \`To on-demand\` to make these filters available on other pages.

**Use as default** lets you store the current filters to be used on other pages.

To see why a post is hidden, open dropdown and check **Show filter-reason**. This also gives you the opportunity to remove an external filter so that you don't have to look for it in the settings console.

You can use the command line to manipulate Filterline. Enter it by pressing the key \`f\`.
		`),
		title: 'Filterline — how to use it',
		position: 'belowLeft',
		options: [{
			moduleID: 'filteReddit',
			key: 'showFilterline',
		}],
	},
};

export type FilterStorageValues = {
	type: string,
	state: boolean,
	criterion?: string,
	name?: string,
	conditions?: {},
	effects?: {},
};

type LineState = {
	visible?: boolean,
	filters?: { [id: string]: FilterStorageValues },
	lastUsed?: number, // TODO Implement auto-pruning of unused storages (often from comment pages)
};

const pageID = fullLocation();
const filterlineStorage = Storage.wrap(`filterline.${pageID}`, ({} as LineState));
const thingType = isPageType('comments', 'commentsLinklist') ? 'comment' : 'post';
const customFilterVariant = thingType === 'post' ? 'customFiltersP' : 'customFiltersC';

const createStateFromTypes = (types: Array<string>) => (
	types.reduce((acc: { [key: string]: { type: string } }, v, i) => {
		if (v) acc[`!${i}`] = { type: v };
		return acc;
	}, {})
);

// If filterlineStorage is empty, look for default filters
export const defaultFilters: Array<{ type: string, text: string, storage: any }> = []; // Decreasing precedense
if (thingType === 'comment') {
	if (currentSubreddit()) {
		defaultFilters.push({
			type: 'subreddit',
			text: 'On this subreddit',
			storage: Storage.wrap(`RESmodules.filteReddit.commentDefault-${String(currentSubreddit())}`, (null as null | any)),
		});
	}
	defaultFilters.push({
		type: 'everywhere',
		text: 'Everywhere',
		storage: Storage.wrap('RESmodules.filteReddit.commentDefault', createStateFromTypes([
			'hasExpando',
			'score',
			'isRead',
			'postAge',
		])),
	});
} else if (thingType === 'post') {
	defaultFilters.push({
		type: 'everywhere',
		text: 'Everywhere',
		storage: Storage.wrap('RESmodules.filteReddit.postDefault', createStateFromTypes([
			'isNSFW',
			'isSpoiler',
			'isVisited',
			'commentsOpened',
			'hasExpando',
			'score',
		])),
	});
}

let nsfwToggle: any;
let filterline: Filterline;
let visible: boolean;

let _filterlineResolve: any;
export const filterlinePromise: Promise<Filterline> = new Promise(res => { _filterlineResolve = res; });
export let ensureFilterlineVisible: () => void;

const initialState = (async () => {
	const state = filterlineStorage.get();
	const _default = Promise.all(defaultFilters.map(({ storage }) => storage.get()))
		.then<any>(v => v.find(Boolean));
	let { filters, visible, lastUsed } = await state; // eslint-disable-line prefer-const
	if (!filters || !Object.values(filters).length) filters = await _default;
	return { filters, visible, lastUsed };
})();

module.beforeLoad = async () => {
	updateNsfwBodyClass(module.options.NSFWfilter.value);
	nsfwToggle = new CustomToggles.Toggle('nsfwMode', i18n('nsfwSwitchToggleText'), module.options.NSFWfilter.value);
	nsfwToggle.onToggle(() => {
		module.options.NSFWfilter.value = nsfwToggle.enabled;
		Options.save(module.options.NSFWfilter);
	});
	nsfwToggle.onStateChange(() => { updateNsfwBodyClass(nsfwToggle.enabled); });
	nsfwToggle.addCLI('nsfw');

	if (isAppType('d2x')) {
		filterShredditPosts();
		return;
	}

	watchForThings(['post'], updateNsfwThingClass, { immediate: true });

	Cases.populatePrimitives(['browse', thingType]);
	filterline = new Filterline(filterlineStorage, thingType);

	const { filters, visible: _visible, lastUsed } = await initialState;

	filterline.restoreState(filters);
	populateFromOptions();

	_filterlineResolve(filterline);

	const hideUntilProcessed = module.options.hideUntilProcessed.value && filterline.getActiveFilters().length;

	watchForThings([thingType], async thing => {
		if (!shouldFilter(thing)) return;

		if (hideUntilProcessed) thing.element.classList.add('res-thing-filter-unprocessed');
		// Encapsulate this in try ... catch since failing could cause posts to be erroneously hidden
		try { await filterline.addThing(thing); } catch (e) { console.error(e); }
		if (hideUntilProcessed) thing.element.classList.remove('res-thing-filter-unprocessed');
	}, { immediate: true, id: 'filter' });

	if (
		module.options.excludeModqueue.value && isPageType('modqueue') ||
		module.options.excludeUserPages.value && isPageType('profile')
	) filterline.togglePowered(false);

	visible = typeof _visible === 'boolean' ?
		_visible :
		module.options.showFilterline.value || filterline.getActiveFilters().some(v => !(v instanceof ExternalFilter));

	if (lastUsed) requestIdleCallback(() => { filterlineStorage.patch({ lastUsed: Date.now() }); });
};

module.contentStart = () => {
	if (!isAppType('d2x')) makeFilterlineInteractable();

	if (module.options.NSFWQuickToggle.value) {
		nsfwToggle.addMenuItem(i18n('nsfwSwitchToggleTitle'), 8);
	}

	registerSubredditFilterCommand();
};

// Conditions that depend on parts of old Reddit's pages, and would give wrong results elsewhere
const oldRedditCases = ['hasExpando', 'commentsOpened', 'newCommentCount', 'userFlair', 'userAttr', 'selector'];

// On the current site only the filters from the settings are applied, since Filterline itself is made for old Reddit
function filterShredditPosts() {
	// Never overwrite what is saved for the same page on old Reddit
	const noStorage = { get: () => Promise.resolve({}), patch: async () => {}, deletePath: async () => {}, delete: async () => {} };
	const posts: Set<ShredditPost> = new Set();

	Cases.populatePrimitives(['browse', 'post']);

	const build = () => {
		// Filters may depend on the current page, so these are replaced when it changes
		for (const [type, { variant }] of Object.entries(Cases.getByContext('post', false))) {
			if (variant !== 'basic') Cases.remove(type);
		}
		filterline = new Filterline(noStorage, 'post');
		populateFromOptions();
	};

	const clean = (post: ShredditPost) => {
		filterline.removeThing(post);
		post.setHideFilter(false);
		post.setFilterReasons([]);
		post.element.classList.remove('over18', 'allowOver18');
	};

	const apply = async (post: ShredditPost) => {
		if (
			post.isOwnPage() ||
			module.options.excludeUserPages.value && currentUserProfile()
		) return;
		updateNsfwThingClass(post);
		if (!shouldFilter(post)) return;
		try { await filterline.addThing(post); } catch (e) { console.error(e); }
	};

	build();
	_filterlineResolve(filterline);

	watchForShredditPosts({
		onPost(post) {
			posts.add(post);
			apply(post);
		},
		onGone(post) {
			posts.delete(post);
			clean(post);
		},
		onPage() {
			for (const post of posts) clean(post);
			build();
			for (const post of posts) apply(post);
		},
	});
}

const currentUsername = () => {
	if (!isAppType('d2x')) return context.username;
	const app = document.querySelector('shreddit-app');
	return app && app.getAttribute('logged-in-username');
};

const shouldFilter = (thing: Thing) => (
	!(
		module.options.excludeOwnPosts.value && currentUsername() &&
		currentUserProfile() !== currentUsername() &&
		currentUsername() === thing.getAuthor()
	)
);

function makeFilterlineInteractable() {
	const insertFilterline: () => Promise<void> = once(async () => {
		filterline.createElement();

		if (isAppType('r2')) {
			const sibling = await waitForDescendant(document.body, isPageType('comments') ? '.comments-page .nestedlisting' : '#siteTable, .search-result-listing');
			sibling.before(filterline.element);
		} else {
			filterlineTab.append(filterline.element);
		}

		RESTips.addFeatureTip('filterlineVisible', { ...featureTips.filterlineVisible, attachTo: filterline.element });
	});

	const filterlineTab: HTMLElement = CreateElement.tabMenuItem({
		text: '',
		title: 'Toggle Filterline visibility',
		className: 'res-toggle-filterline-visibility',
		checked: visible,
		onChange: async active => {
			visible = active;
			filterlineStorage.patch({ visible });

			const inserted = visible && insertFilterline();
			if (filterline.element) filterline.element.hidden = !visible;

			// It can only be scrolled to once it's on the page
			await inserted;
			if (visible) scrollToElement(filterline.element, null, { scrollStyle: 'legacy' });
		},
	});

	ensureFilterlineVisible = () => { if (!visible) filterlineTab.click(); };

	const { getTip, executeCommand } = filterline.getCLI();
	CommandLine.registerCommand(
		/(fl|filterline)/,
		'fl - modify Filterline',
		(cmd, val) => getTip(val),
		(cmd, val) => { ensureFilterlineVisible(); executeCommand(val); },
	);

	CommandLine.registerCommand(
		/fp/,
		'fp - toggle filtering',
		() => 'Toggle filtering',
		() => { ensureFilterlineVisible(); filterline.poweredElement.click(); },
	);

	RESTips.addFeatureTip('filterline', {
		...featureTips.filterline,
		attachTo: filterlineTab,
		continuation: () => {
			ensureFilterlineVisible();
			return 'filterlineVisible';
		},
	});

	if (visible) insertFilterline();
}

class ListFilter {
	externalKey: string;
	get list(): Array<any> { return module.options[this.externalKey].value; }
	filter: any;

	constructor(externalKey: keyof typeof module.options) {
		this.externalKey = (externalKey as string);
	}

	initialize(caseType: string, additionalCriteria?: any, useEffects: any = ['hide']) {
		const _listFilter = this; // eslint-disable-line consistent-this
		const sources = new Map<BuilderValue, any>();

		const getConditions = () => {
			sources.clear();
			return Cases.resolveGroup(Cases.getGroup('any', this.list.map(v => {
				const c = getStringMatchConditions(v, caseType, additionalCriteria);
				sources.set(c, v);
				return c;
			})));
		};

		this.filter = addExternalFilter(this.externalKey, i18n(module.options[this.externalKey].title), getConditions, class extends ExternalFilter {
			constructor(id: any, BaseCase: any, name: any, conditions: any, state: any, effects: any = {}) {
				const _effects = useEffects.reduce((acc: any, val: any) => {
					acc[val] = typeof effects[val] === 'boolean' ? effects[val] : true;
					return acc;
				}, {});
				super(id, BaseCase, name, conditions, state, _effects);
				this.toggleEffects = useEffects;
			}

			async getMatchingEntry(thing: Thing): Promise<Array<any>> {
				const matching = Array.from(sources.keys()).map(v => Case.fromConditions(v).evaluate(thing) && sources.get(v));
				return (await Promise.all(matching)).filter(Boolean);
			}

			removeEntry(entries: Array<any>) { _listFilter.toggleEntry(false, ...entries); }
		});
	}

	// Note this is only a basic search for the string; `getMatchingEntry` also tests regexes
	findEntry(matchString: string): any {
		return this.list.find(([str]) => str.toLowerCase() === matchString.toLowerCase());
	}

	toggleEntry(newState: boolean, ...entries: Array<any>): void | string {
		if (newState) {
			this.list.push(...entries);
		} else {
			pull(this.list, ...entries);
		}

		Options.save(module.options[this.externalKey]);
		if (this.filter) return this.filter.update(undefined, null);
	}

	includesString(matchString: string): boolean {
		return !!this.findEntry(matchString);
	}

	async toggleString(matchString: string, newState: boolean = !this.includesString(matchString)) {
		if (SelectedThing.current) SelectedThing.current.anchor(); // Toggling the filter may move the viewport. Try to keep the selected post in place.
		await this.toggleEntry(newState, this.findEntry(matchString) || [matchString]);
	}
}

export const listFilters: {
	users: ListFilter,
	subreddits: ListFilter,
	keywords: ListFilter,
	domains: ListFilter,
	flair: ListFilter,
	comments: ListFilter,
} = {
	users: new ListFilter('users'),
	subreddits: new ListFilter('subreddits'),
	keywords: new ListFilter('keywords'),
	domains: new ListFilter('domains'),
	flair: new ListFilter('flair'),
	comments: new ListFilter('comments'),
};

export function addExternalFilter(id: string, name: string, getConditions: () => any, Filter: typeof ExternalFilter = ExternalFilter): BaseFilter {
	const cased = Cases.createAdHoc(id, getConditions, 'external', thingType);
	return filterline.createFilter({ Filter, id, name, type: cased.type, state: false, add: true, save: false });
}

function populateFromOptions() {
	const customFilters = groupBy<any>(
		module.options[customFilterVariant].value,
		({ opts: { ondemand } = ({} as { ondemand?: boolean }) }) => ondemand ? 'ondemand' : 'always',
	);

	if (customFilters.ondemand) {
		const cases = customFilters.ondemand.map(v => addOndemandCase(v, true));
		filterline.resumeDeferredTypes(cases.map(({ type }) => type));
	}

	// Make customFilter(C|P) so that the settings link is available
	addExternalFilter(customFilterVariant, i18n(module.options[customFilterVariant].title), () => ({ type: 'false' }));

	for (const customFilter of (customFilters.always || [])) {
		const conditions = Cases.resolveGroup(customFilter.body as any);
		if (!Cases.isUseful(conditions.type)) continue;
		if (isAppType('d2x') && oldRedditCases.some(type => Case.fromConditions(conditions).hasType(type))) continue;
		addExternalFilter(customFilter.id, (customFilter.opts || {}).name, () => conditions, class extends ExternalFilter {
			constructor(id: any, BaseCase: any, name: any, conditions: any, state: any, effects: any) {
				const propagate = !!(customFilter.opts && customFilter.opts.propagate);
				super(id, BaseCase, name, conditions, state, { hide: true, propagate, ...effects });
			}
		});
	}

	if (!(isPageType('profile') || isAppType('d2x') && currentUserProfile())) { // Don't ignore users on profile pages
		const effects = [
			// Placeholders are made for old Reddit
			isAppType('d2x') ? 'hide' : module.options.usersMatchAction.value,
			module.options.usersMatchRepliesAction.value,
		].filter(Boolean);
		listFilters.users.initialize('username', undefined, effects);
	}

	if (thingType === 'post') {
		listFilters.keywords.initialize('postTitle');
		listFilters.domains.initialize('domain', { fullMatch: false });
		if (
			module.options.filterSubredditsFrom.value === 'everywhere' ||
			module.options.filterSubredditsFrom.value === 'everywhere-except-subreddit' && !currentSubreddit() ||
			isCurrentSubreddit('all') || isCurrentSubreddit('popular') ||
			currentDomain() ||
			isCurrentMultireddit('me/f/all')
		) {
			listFilters.subreddits.initialize('subreddit');
		}
		listFilters.flair.initialize('linkFlair');
	} else {
		listFilters.comments.initialize('commentContent', undefined, ['hide', module.options.commentsHideReplies.value ? 'propagate' : null].filter(Boolean));
	}
}

export function addOndemandCase(customFilter: BuilderRootValue, onlyUseful: boolean = false): typeof Case {
	const getConditions = () => Cases.resolveGroup(customFilter.body as any);

	if (!onlyUseful || Cases.isUseful(getConditions().type)) {
		return Cases.createAdHoc(customFilter.id, getConditions, 'ondemand', thingType, customFilter);
	} else {
		return Cases.Inert;
	}
}

export function addCustomFilter({ body, opts }: { body: any, opts?: any }): BuilderRootValue {
	const customFilter = {
		note: `From ${fullLocation()}`,
		ver: 3,
		id: `customFilter-${Date.now()}`,
		body,
		opts,
	};

	module.options[customFilterVariant].value.unshift(customFilter);
	Options.save(module.options[customFilterVariant]);

	return customFilter;
}

export function updateCustomFilter(customFilter: BuilderRootValue, val: Partial<BuilderRootValue>) {
	// XXX May leave trash in the object
	extendDeep((customFilter as any), (val as any)); // This mutates the option array
	Options.save(module.options[customFilterVariant]);
}

export async function saveFilterlineStateAsDefault(type: string) {
	const { storage } = defaultFilters.find(v => v.type === type) || {};
	if (!storage) throw new Error(`Could not find storage for type ${type}`);

	const v: LineState = (await filterlineStorage.get() as any);
	let { filters }: { readonly filters?: { [id: string]: FilterStorageValues } | null } = (structuredClone(v) as any) || {};
	if (isEmpty(filters)) filters = null;
	await storage.set(filters);
	Notifications.showNotification('Saved.', 1000);
}

function getStringMatchConditions(source: Array<string>, caseType: string, additionalCriteria: any): BuilderValue {
	const [matchString = '', applyTo = 'everywhere', applyList = '', except = ''] = source;

	const mainFilter = {
		type: caseType,
		patt: matchString,
		...additionalCriteria,
	};

	if (source.length === 1) return mainFilter;

	let applyToConditions;
	if (applyTo !== 'everywhere') {
		const subreddits = applyList.split(',');

		if (subreddits.findIndex(v => !v) !== -1) {
			console.error('Filter must have subreddits specified', source);
			return { type: 'false' };
		}

		applyToConditions = Cases.getGroup(applyTo === 'exclude' ? 'none' : 'any', [
			// /r/all special case
			// (nothing is posted to /r/all, but we could be browsing it)
			subreddits.includes('all') ? {
				type: 'currentSub',
				patt: 'all',
			} : null,
			// and the same for /r/popular
			subreddits.includes('popular') ? {
				type: 'currentSub',
				patt: 'popular',
			} : null,
			// normal subreddit include/exclude
			...subreddits.map(sr => ({
				type: 'subreddit',
				patt: sr,
			})),
		].filter(Boolean));
	}

	return Cases.getGroup('all', [
		// applyTo filtering
		applyToConditions || null,
		// main filter
		mainFilter,
		// filter exclusions
		(except && except.length) && Cases.getGroup('none', [{
			type: caseType,
			patt: except,
			...additionalCriteria,
		}]) || null,
	].filter(Boolean));
}

const reconcileNativeFilters = (() => {
	// Ideally, we would just get the subscriber count for each subreddit.
	// However, there's no batch endpoint for subreddit info.
	// So we use a different proxy for subreddit popularity: the top post score from the last day.
	// By doing so, we can leverage ad-hoc multireddits to get multiple results from a single request.
	// In testing, this method achieves ~15 requests/500 subreddits or ~33 subreddits/request.
	const MAX_RETRIES = 5;
	const getTopScore: (request: { sub: string, depth?: number }) => Promise<number> = batch<{ sub: string, depth?: number }, number>(async (requests: Array<{ sub: string, depth?: number }>) => {
		const resp = (await ajax({
			url: `/r/${requests.map(r => r.sub).join('+')}/top.json`,
			query: { t: 'day', limit: 100 },
			type: 'json',
		}) as RedditListing<RedditLink>);

		if (!resp.data.children.length) {
			// guarantee that we always make progress:
			// if there are no posts, return `0` for all requests
			return requests.map(() => 0);
		}

		const topScoreBySub = new Map(
			resp.data.children.reverse() // Let the earlier (top) scores override the later ones
				.map(post => [post.data.subreddit.toLowerCase(), post.data.score]),
		);

		return requests.map(({ sub, depth = 0 }: { sub: string, depth?: number }) => {
			const score = topScoreBySub.get(sub.toLowerCase());

			if (score !== undefined) {
				// post found
				return score;
			} else if (depth > MAX_RETRIES) {
				// out of retries
				return 0;
			} else {
				// try again until we get a score
				return getTopScore({ sub, depth: depth + 1 });
			}
		});
	}, { size: 100, delay: 2000 });

	async function sortByPopularity(subreddits: string[]): Promise<string[]> {
		const scores = await Promise.all(subreddits.map(sub => getTopScore({ sub })));

		return sortBy(subreddits.map((sub, i) => ({ sub, score: scores[i] })), ({ score }) => score)
			.map(({ sub }) => sub)
			.filter(Boolean)
			.reverse();
	}

	return mutex(async ({ warnNotLoggedIn = false }: { warnNotLoggedIn?: boolean } = {}) => {
		const user = context.username;

		if (!user) {
			if (warnNotLoggedIn) {
				Notifications.showNotification({
					moduleID: module.moduleID,
					notificationID: 'filterSyncNotLoggedIn',
					header: 'Filters not synced',
					message: 'You must log in to sync filters.',
				});
			}
			console.warn('Not syncing filters, not logged in...');
			return;
		}

		Notifications.showNotification({
			moduleID: module.moduleID,
			notificationID: 'filterSyncStarted',
			message: 'Filter sync started...',
		});

		const { data: { subreddits } } = await ajax({
			url: `https://www.reddit.com/api/filter/user/${user}/f/all`,
			type: 'json',
		});

		const existing = subreddits.map(({ name }: any) => name.toLowerCase());

		const desired = (await sortByPopularity(
			module.options.subreddits.value
				.map(([sr]: any) => sr)
				.filter((sr: any) => !string.regexRegex.test(sr))
				.map((name: any) => name.toLowerCase()),
		)).slice(0, 100);

		const toRemove = existing.filter((v: any) => !desired.includes(v)).length;
		const toAdd = desired.filter(v => !existing.includes(v)).length;

		if (!toRemove && !toAdd) {
			Notifications.showNotification({
				moduleID: module.moduleID,
				optionKey: 'useRedditFilters',
				notificationID: 'filterSyncNoneAddedOrRemoved',
				closeDelay: 5000,
				header: 'No filters synced',
				message: `
					Either no subreddit filters were changed, or you have more than 100 subreddits filtered.
					Reddit's native /r/all filtering is limited to 100 subreddits.
				`,
			});
			return;
		}

		try {
			// when `model` is provided, this replaces all subreddits
			await ajax({
				method: 'PUT',
				url: `/api/filter/user/${user}/f/all`,
				data: {
					model: JSON.stringify({
						subreddits: desired.map(name => ({ name })),
					}),
				},
			});
		} catch (e) {
			console.error(e);
			Notifications.showNotification({
				moduleID: module.moduleID,
				optionKey: 'useRedditFilters',
				notificationID: 'filterSyncError',
				header: 'Error syncing filters',
				message: `Filters could not be synced: ${e}`,
			});
			return;
		}

		Notifications.showNotification({
			moduleID: module.moduleID,
			optionKey: 'useRedditFilters',
			notificationID: 'filterSyncSuccess',
			header: 'Successfully synced filters',
			message: `Removed ${toRemove} and added ${toAdd} filters.`,
		});
	});
})();

const subredditAllowNsfwOption = once(() => indexOptionTable(module.options.allowNSFW, 0, key => key.toLowerCase()));

const allowAllNsfw = memoize((subreddit: any) => {
	const currOptionValue = subredditAllowNsfwOption()[subreddit.toLowerCase()];
	return currOptionValue && currOptionValue[0][1] === 'visit';
});

function allowNSFW(postSubreddit?: string | null, currSubreddit: string | null | undefined = currentSubreddit()): boolean {
	if (!module.options.allowNSFW.value || !module.options.allowNSFW.value.length) return false;

	if (currSubreddit && allowAllNsfw(currSubreddit)) {
		return true;
	}

	if (!postSubreddit) postSubreddit = currSubreddit;
	if (!postSubreddit) return false;
	const postOptionValue = subredditAllowNsfwOption()[postSubreddit.toLowerCase()];
	if (postOptionValue) {
		if (postOptionValue[0][1] === 'everywhere') {
			return true;
		} else { // optionValue[1] == visit (subreddit or multisubreddit)
			return (currSubreddit || '').split('+').includes(postSubreddit);
		}
	}
	return false;
}

function updateNsfwThingClass(thing: Thing) {
	if (thing.isNSFW()) {
		if (allowNSFW(thing.getSubreddit(), currentSubreddit())) {
			thing.element.classList.add('allowOver18');
		}

		// backfill for new post layout
		thing.element.classList.add('over18');
	}
}

function updateNsfwBodyClass(filterOn: boolean) {
	BodyClasses.toggle(filterOn, 'hideOver18');
}

function registerSubredditFilterCommand() {
	const getSubreddit = (val: string) => (
		val ||
		SelectedThing.current && SelectedThing.current.getSubreddit() ||
		currentSubreddit() ||
		''
	);

	CommandLine.registerCommand(/^f(?:ilter)?/, 'f[ilter] [subreddit] - toggle subreddit filter',
		(cmd, val) => {
			const subreddit = getSubreddit(val);
			return `toggle subreddit filter for: ${subreddit}`;
		},
		(cmd, val) => {
			const subreddit = getSubreddit(val);
			if (!subreddit) return 'no subreddit specified or post selected';
			listFilters.subreddits.toggleString(subreddit);
		},
	);
}
