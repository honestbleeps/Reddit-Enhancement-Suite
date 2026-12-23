/* @flow */

import { ajax } from '../environment';
import type { RedditLink, RedditListing } from '../types/reddit'; // eslint-disable-line no-unused-vars
import { batch } from './async';

export const getPostMetadata: (x: { id: string, ... }) => Promise<RedditLink['data']> = batch(async (requests: { id: string, ... }[]): Promise<Array<RedditLink['data'] | Error>> => {
	const byId = requests
		.map(r => r.id)
		.map(id => `t3_${id}`)
		.join(',');

	const { data: { children } } = (await ajax({
		url: `/by_id/${byId}.json`,
		query: { limit: 100, raw_json: 1 },
		type: 'json',
	}) as RedditListing<RedditLink>);

	// Reddit omits posts it can't find, so results can't be matched by position
	const byName = new Map(children.map(({ data }) => [data.name, data]));
	return requests.map(({ id }) => byName.get(`t3_${id}`) || new Error(`No metadata for post ${id}`));
}, { size: 100 });
