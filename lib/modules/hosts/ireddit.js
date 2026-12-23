/* @flow */

import { Host } from '../../core/host';
import { getPostMetadata } from '../../utils';

export default (new Host('ireddit', {
	name: 'i.redd.it',
	domains: ['i.redd.it'],
	attribution: false,
	detect({ pathname }, thing) { return (/\.(webp|gif|jpe?g|png|svg)$/i).test(pathname) && thing && thing.isLinkPost() && thing.getFullname(); },
	async handleLink(href, fullname) {
		let postMetadata;
		try {
			postMetadata = await getPostMetadata({ id: fullname.replace('t3_', '') });
		} catch (e) {
			// Reddit may refuse to serve metadata; the link itself is still a valid image
			return { type: 'IMAGE', src: href };
		}
		// Pick out original metadata if this is a crosspost
		if (postMetadata.crosspost_parent_list && postMetadata.crosspost_parent_list.length > 0) {
			postMetadata = postMetadata.crosspost_parent_list[0];
		}
		const caption = postMetadata.selftext_html && postMetadata.selftext_html.replace(/<\/?p>/g, '');
		const preview = postMetadata.preview && postMetadata.preview.images[0];
		// Reddit does not provide a preview for every post
		if (!preview) return { type: 'IMAGE', caption, src: href };
		if (preview.variants.mp4) {
			return {
				type: 'VIDEO',
				caption,
				loop: true,
				muted: true,
				fallback: preview.variants.gif && preview.variants.gif.source.url,
				sources: [{
					// $FlowFixMe[incompatible-use] refined by the `preview.variants.mp4` check above (refinement invalidated by the intervening method call)
					source: preview.variants.mp4.source.url,
					type: 'video/mp4',
				}],
			};
		} else {
			return {
				type: 'IMAGE',
				caption,
				src: preview.source.url,
			};
		}
	},
}) as Host<string, {}>);
