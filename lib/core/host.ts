import type { Thing } from '../utils';
import type { Track } from '../utils/segmentedVideo';
import type { ModuleOption } from './module'; // eslint-disable-line no-unused-vars

export class Host<Detect, Opt extends { readonly [key: string]: ModuleOption<any> }> {
	moduleID: string;

	name: string;
	domains: string[];
	permissions: string[] | undefined;

	logo: string | undefined;
	landingPage: string | undefined;
	attribution: boolean;

	options: Opt | undefined;

	detect: (a: URL, context?: Thing | null) => void | null | false | Detect;
	handleLink: (href: string, detectResult: NonNullable<Detect>) => ExpandoMedia | Promise<ExpandoMedia>;

	constructor(moduleID: string, {
		name,
		domains,
		permissions,
		logo,
		landingPage,
		attribution = true,
		options,
		detect,
		handleLink,
	}: {
		name: string,
		domains: string[],
		permissions?: string[],
		logo?: string,
		landingPage?: string,
		attribution?: boolean,
		options?: Opt,
		detect: (a: URL, context?: Thing | null) => void | null | false | Detect,
		handleLink: (href: string, detectResult: NonNullable<Detect>) => ExpandoMedia | Promise<ExpandoMedia>,
	}) {
		this.moduleID = moduleID;
		this.name = name;
		this.domains = domains;
		this.permissions = permissions;
		this.logo = logo;
		this.landingPage = landingPage;
		this.attribution = attribution;
		this.options = options;
		this.detect = detect;
		this.handleLink = handleLink;
	}
}

export type ExpandoMedia = (GalleryMedia | ImageMedia | VideoMedia | AudioMedia | TextMedia | IframeMedia | GenericMedia) & {
	// Not every type of media uses all of these
	title?: string,
	caption?: string,
	credits?: string,
	muted?: boolean,
	expandoClass?: string,
};

export type GalleryMedia = {
	type: 'GALLERY',
	title?: string,
	caption?: string,
	credits?: string,
	src: Array<ImageMedia | VideoMedia | AudioMedia | TextMedia | IframeMedia | GenericMedia>,
};

export type ImageMedia = {
	type: 'IMAGE',
	title?: string,
	caption?: string,
	credits?: string,
	src: string,
	href?: string,
};

export type VideoMedia = {
	type: 'VIDEO',
	title?: string,
	caption?: string,
	credits?: string,
	sources: Array<{
		source: string,
		reverse?: string,
		type: string,
		tracks?: Track[], // when picture and sound are in separate files
	}>,
	fallback?: string,
	href?: string,
	source?: string,
	poster?: string,
	muted?: boolean,
	frameRate?: number,
	loop?: boolean,
	playbackRate?: number,
	reversable?: boolean,
	reversed?: boolean,
	time?: number,
};

export type AudioMedia = {
	type: 'AUDIO',
	autoplay?: boolean,
	loop?: boolean,
	sources: Array<{
		file: string,
		type: string,
	}>,
};

export type TextMedia = {
	type: 'TEXT',
	title?: string,
	caption?: string,
	credits?: string,
	src: string,
};

export type IframeMedia = {
	type: 'IFRAME',
	muted?: boolean,
	expandoClass?: string,
	embed: string,
	embedAutoplay?: string,
	width?: string,
	height?: string,
	fixedRatio?: boolean,
	pause?: string,
	play?: string,
	// For videos, to pause them when they are scrolled out of view and `play` them when scrolled back
	playback?: {
		pause: string, // unlike the other `pause`, this must keep the position
		follow: string[], // asks the embed to tell whether it is playing
		isPlaying: (message: any) => boolean | undefined, // `undefined` if the message is about something else
	},
};

export type GenericMedia = {
	type: 'GENERIC_EXPANDO',
	muted?: boolean,
	expandoClass?: string,
	generate: () => HTMLElement,
	onAttach?: () => void,
};
