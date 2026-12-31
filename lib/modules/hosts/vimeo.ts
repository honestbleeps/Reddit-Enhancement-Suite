import { Host } from '../../core/host';

export default (new Host('vimeo', {
	name: 'vimeo',
	domains: ['vimeo.com'],
	attribution: false,
	detect: ({ pathname }) => (/^\/([0-9]+)(?:\/|$)/i).exec(pathname),
	handleLink(href, [, id]) {
		const embed = `https://player.vimeo.com/video/${id}`;
		return {
			type: 'IFRAME',
			embed,
			embedAutoplay: `${embed}?autoplay=true`,
			pause: '{"method":"pause"}',
			play: '{"method":"play"}',
			playback: {
				pause: '{"method":"pause"}',
				follow: [
					'{"method":"addEventListener","value":"play"}',
					'{"method":"addEventListener","value":"pause"}',
					'{"method":"addEventListener","value":"ended"}',
					'{"method":"getPaused"}',
				],
				isPlaying: ({ event, method, value }) => {
					if (event === 'play') return true;
					if (event === 'pause' || event === 'ended') return false;
					if (method === 'getPaused' && typeof value === 'boolean') return !value;
					return undefined;
				},
			},
			fixedRatio: true,
		};
	},
}) as Host<RegExpExecArray, {}>);
