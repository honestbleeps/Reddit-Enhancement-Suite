/* @flow */

/**
 * Types representing reddit's data models.
 * Many obscure/unused fields omitted.
 */

export type RedditComment = {
	kind: 't1',
	data: {
		author: string,
		body: string,
		body_html: string,
		created: number,
		created_utc: number,
		id: string,
		subreddit: string,
		...
	},
	...
};

export type RedditAccount = {
	kind: 't2',
	data: {
		comment_karma: number,
		created: number,
		created_utc: number,
		gold_expiration: number,
		id: string,
		is_friend: boolean,
		is_gold: boolean,
		is_mod: boolean,
		is_suspended: boolean,
		link_karma: number,
		name: string,
		...
	},
	...
};

export type CurrentRedditUser = {
	kind: 't2',
	loid: string,
	data: {
		modhash: string,
		comment_karma: number,
		created: number,
		created_utc: number,
		gold_expiration: number,
		has_mod_mail: ?boolean,
		id: string,
		in_beta: boolean,
		inbox_count: number,
		is_friend: boolean,
		is_gold: boolean,
		is_mod: boolean,
		is_suspended: boolean,
		link_karma: number,
		name: string,
		new_modmail_exists: boolean,
		over_18: boolean,
		// etc
		...
	},
	...
};

type PreviewSource = {
	url: string,
	height: number,
	width: number,
	...
};

export type RedditLink = {
	kind: 't3',
	data: {
		author: string,
		created: number,
		created_utc: number,
		edited: number,
		domain: string,
		id: string,
		num_comments: number,
		permalink: string,
		score: number,
		subreddit: string,
		title: string,
		url: string,
		name: string,
		gallery_data?: {
			items: Array<{
				caption?: string,
				media_id: string,
				...
			}>,
			...
		},
		media_metadata?: {
			[key: string]: {
				m: string,
				...
			},
			...
		},
		preview?: {
			images: Array<{
				id: string,
				resolutions: PreviewSource[],
				source: PreviewSource,
				variants: {
					[key: string]: undefined | {
						resolutions: PreviewSource[],
						source: PreviewSource,
						...
					},
					...
				},
				...
			}>,
			...
		},
		crosspost_parent_list?: Array<RedditLink['data']>,
		selftext?: string,
		selftext_html?: string,
		...
	},
	...
};

export type RedditMessage = {
	kind: 't4',
	data: {
		author: string,
		body: string,
		body_html: string,
		created: number,
		created_utc: number,
		dest: string,
		id: string,
		subject: string,
		subreddit: ?string,
		...
	},
	...
};

export type RedditSubreddit = {
	kind: 't5',
	data: {
		allow_galleries?: boolean,
		allow_images?: boolean,
		created: number,
		created_utc: number,
		description: string,
		description_html: string,
		display_name: string,
		id: string,
		name: string,
		over18: boolean,
		public_description: string,
		public_description_html: string,
		quarantine: boolean,
		submission_type?: string,
		subscribers: number,
		title: string,
		url: string,
		user_is_subscriber: boolean,
		...
	},
	...
};

export type RedditThing = RedditComment | RedditAccount | RedditLink | RedditMessage | RedditSubreddit;

export type RedditListing<T extends RedditThing> = {
	kind: 'Listing',
	data: {
		children: T[],
		after: ?string,
		before: ?string,
		...
	},
	...
};

export type RedditSearchSubredditNames = {
	names: string[],
	...
};

export type RedditSearchWikiNames = {
	kind: 'wikipagelisting',
	data: Array<string>,
	...
};

export type RedditStylesheet = {
	kind: 'stylesheet',
	data: {
		stylesheet: string,
		subreddit_id: string,
		images: Array<{
			link: string,
			name: string,
			url: string,
			...
		}>,
		...
	},
	...
};

export type RedditWikiPage = {
	kind: 'wikipage',
	data: {
		content_html: string,
		content_md: string,
		may_revise: boolean,
		revision_by: RedditAccount,
		revision_date: number,
		...
	},
	...
};
