/* @flow */

import { difference, sortBy } from 'lodash-es';
import { Host } from '../../core/host';
import type { VideoMedia } from '../../core/host';
import type { BooleanOption, TextOption } from '../../core/module';
import { ajax } from '../../environment';
import { getPostMetadata } from '../../utils';
import { downcast } from '../../utils/flow';

type Opt = {
	forceReplaceNativeExpando: BooleanOption<Opt>,
	minimumVideoBandwidth: TextOption<Opt>,
};

export default (new Host('vreddit', {
	name: 'v.redd.it',
	domains: ['v.redd.it'],
	permissions: ['https://*.redd.it/*'],
	attribution: false,
	options: {
		forceReplaceNativeExpando: {
			title: 'showImagesForceReplaceNativeExpandoTitle',
			description: 'showImagesForceReplaceNativeExpandoDesc',
			value: false,
			type: 'boolean',
		},
		minimumVideoBandwidth: {
			title: 'showImagesVredditMinimumVideoBandwidthTitle',
			description: 'showImagesVredditMinimumVideoBandwidthDesc',
			value: '3000', // In kB/s
			type: 'text',
			advanced: true,
		},
	},
	detect({ pathname }, thing) { return thing && { fullname: thing.getFullname(), id: pathname.slice(1) }; },
	async handleLink(href, { fullname, id }) {
		const originalPlaylistUrl = `https://v.redd.it/${id}/DASHPlaylist.mpd`;
		const mpd = await ajax({ url: originalPlaylistUrl });
		const manifest = new DOMParser().parseFromString(mpd, 'text/xml');

		// $FlowFixMe[object-this-reference] handleLink is always called as a method of this host
		const minBandwidth = parseInt(this.options.minimumVideoBandwidth.value, 10) * 1000;
		const reps = Array.from(manifest.querySelectorAll('Representation[frameRate]'));
		const videoSourcesByBandwidth = sortBy(reps, rep => parseInt(rep.getAttribute('bandwidth'), 10))
			.reverse()
			.filter((rep, i, arr) => {
				const bandwidth = parseInt(rep.getAttribute('bandwidth'), 10);
				return rep === arr[0] || bandwidth >= minBandwidth;
			});

		// Removes unwanted entries from the from manifest
		for (const rep of difference(reps, videoSourcesByBandwidth)) rep.remove();

		// BaseURL is usually a relative URL -- it needs to be absolute since remote `mpd` file is converted to a blob
		for (const rep of manifest.querySelectorAll('Representation')) {
			const baseURLElement = downcast(rep.querySelector<Element>('BaseURL'), Element);
			baseURLElement.textContent = (new URL(baseURLElement.textContent, originalPlaylistUrl)).href;
		}

		// Audio is in a seperate stream, and requires a heavy dash dependency to add to the video
		const muted = !manifest.querySelector<Element>('AudioChannelConfiguration');

		if (!videoSourcesByBandwidth.length) throw new Error('Video has no valid sources');

		// Get postMetadata for video caption
		let caption;
		try {
			let postMetadata = await getPostMetadata({ id: fullname.replace('t3_', '') });
			// Pick out original metadata if this is a crosspost
			if (postMetadata.crosspost_parent_list && postMetadata.crosspost_parent_list.length > 0) {
				postMetadata = postMetadata.crosspost_parent_list[0];
			}
			caption = postMetadata.selftext_html && postMetadata.selftext_html.replace(/<\/?p>/g, '');
		} catch (e) {
			// The caption is optional; Reddit may refuse to serve metadata
		}

		const sources: VideoMedia['sources'] = (muted && id) ?
			videoSourcesByBandwidth.map(rep => ({
				source: rep.querySelector('BaseURL').textContent,
				type: 'video/mp4',
			})) : [{
				source: (new XMLSerializer()).serializeToString(manifest),
				type: 'application/dash+xml',
			}];

		return {
			type: 'VIDEO',
			loop: true,
			caption,
			muted,
			sources,
		};
	},
}) as Host<{ fullname: string, id: string }, Opt>);
