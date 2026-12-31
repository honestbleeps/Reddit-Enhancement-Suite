import { Host } from '../../core/host';

export default (new Host('strawpoll.com', {
	name: 'strawpoll.com',
	domains: ['strawpoll.com'],
	attribution: false,
	detect: ({ pathname }) => (/^\/r\/([a-z0-9]+)/i).exec(pathname),
	handleLink(href, [, id]) {
		return {
			type: 'IFRAME',
			expandoClass: 'selftext',
			muted: true,
			embed: `https://strawpoll.com/r/${id}?embed=1`,
			height: '450px',
			width: '700px',
		};
	},
}) as Host<RegExpExecArray, {}>);
