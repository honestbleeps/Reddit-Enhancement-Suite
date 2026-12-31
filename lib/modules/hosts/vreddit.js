/* @flow */

import { sortBy } from '../../utils/functional';
import { Host } from '../../core/host';
import type { VideoMedia } from '../../core/host';
import type { BooleanOption, TextOption } from '../../core/module';
import { ajax } from '../../environment';
import { filterMap, getPostMetadata } from '../../utils';
import { downcast } from '../../utils/flow';
import type { Quality } from '../../utils/segmentedVideo';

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
		// Only parts that can be played by themselves have a frame rate
		const reps = sortBy(Array.from(manifest.querySelectorAll('Representation[frameRate]')), getBandwidth);
		if (!reps.length) throw new Error('Video has no valid sources');

		const muted = !manifest.querySelector<Element>('AudioChannelConfiguration');
		const audioReps = sortBy(Array.from(manifest.querySelectorAll('Representation')).filter(rep => getAttribute(rep, 'mimeType').startsWith('audio/')), getBandwidth);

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

		const videoQualities = filterMap(reps, (rep: Element) => getQuality(rep, originalPlaylistUrl));
		// One is enough, since sound takes little bandwidth
		const audioQualities = filterMap(audioReps.slice(-1), (rep: Element) => getQuality(rep, originalPlaylistUrl));

		const sources: VideoMedia['sources'] = !muted && videoQualities.length && audioQualities.length ?
			[{
				source: originalPlaylistUrl,
				type: 'application/dash+xml',
				tracks: [{ qualities: videoQualities, preferredBandwidth: minBandwidth }, { qualities: audioQualities }],
			}] :
			// The files with the picture can be played directly
			[...reps].reverse()
				.filter((rep, i) => i === 0 || getBandwidth(rep) >= minBandwidth)
				.map(rep => ({ source: getUrl(rep, originalPlaylistUrl), type: 'video/mp4' }));

		return {
			type: 'VIDEO',
			loop: true,
			caption,
			muted,
			sources,
		};
	},
}) as Host<{ fullname: string, id: string }, Opt>);

const getBandwidth = (rep: Element): number => parseInt(rep.getAttribute('bandwidth') || '0', 10);

const getUrl = (rep: Element, playlistUrl: string): string =>
	new URL(downcast(rep.querySelector<Element>('BaseURL'), Element).textContent.trim(), playlistUrl).href;

// May be set for all qualities at once
function getAttribute(rep: Element, name: string): string {
	const element = rep.closest(`[${name}]`);
	return element && element.getAttribute(name) || '';
}

function getRange(element: ?Element, name: string): ?[number, number] {
	const match = element && (/^(\d+)-(\d+)$/).exec(element.getAttribute(name) || '');
	return match ? [parseInt(match[1], 10), parseInt(match[2], 10)] : null;
}

function getQuality(rep: Element, playlistUrl: string): ?[Quality] {
	const initRange = getRange(rep.querySelector<Element>('Initialization'), 'range');
	const indexRange = getRange(rep.querySelector<Element>('SegmentBase'), 'indexRange');
	if (!initRange || !indexRange) return null;
	return [{
		url: getUrl(rep, playlistUrl),
		type: `${getAttribute(rep, 'mimeType')}; codecs="${getAttribute(rep, 'codecs')}"`,
		bandwidth: getBandwidth(rep),
		initRange,
		indexRange,
	}];
}
