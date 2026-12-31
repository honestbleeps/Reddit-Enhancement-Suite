import { memoize } from './functional';

/**
 * Plays videos whose picture and sound are separate files, by feeding both to the browser's MediaSource.
 * Each file has an index (`sidx`) near the start, telling where in the file each few seconds are.
 */

export type Quality = {
	url: string,
	type: string, // including codecs, e.g. `video/mp4; codecs="avc1.4d401f"`
	bandwidth: number, // bits per second
	initRange: [number, number], // first and last byte, as in a `Range` header
	indexRange: [number, number],
};

export type Track = {
	qualities: Quality[], // lowest bandwidth first
	preferredBandwidth?: number | undefined, // only go below this when the connection is too slow for it
};

type Segment = { start: number, end: number, firstByte: number, lastByte: number };

const BUFFER_AHEAD = 30; // seconds
const BUFFER_AHEAD_PAUSED = 12; // there may be many videos on the page that never get played
const KEEP_BEHIND = 30;
const RETRY_DELAYS = [1000, 3000, 9000]; // milliseconds
const MIN_MEASURABLE_SIZE = 50000; // the time for smaller downloads says little about the connection's speed

export function parseSegmentIndex(bytes: ArrayBuffer, indexEnd: number): Segment[] {
	const view = new DataView(bytes);
	if (view.getUint32(4) !== 0x73696478 /* sidx */) throw new Error('Expected a segment index');

	const version = view.getUint8(8);
	const timescale = view.getUint32(16);
	let offset = 20;
	const readNumber = () => {
		const value = version ? Number(view.getBigUint64(offset)) : view.getUint32(offset);
		offset += version ? 8 : 4;
		return value;
	};

	let time = readNumber();
	let firstByte = indexEnd + 1 + readNumber();
	const count = view.getUint16(offset + 2);
	offset += 4;

	return Array.from({ length: count }, (_, i) => {
		const size = view.getUint32(offset + i * 12) % 0x80000000; // the first bit is a type
		const duration = view.getUint32(offset + i * 12 + 4);
		const segment = { start: time / timescale, end: (time + duration) / timescale, firstByte, lastByte: firstByte + size - 1 };
		time += duration;
		firstByte += size;
		return segment;
	});
}

/**
 * Speeds are in bits per second. Quality is only changed when the connection's speed clearly calls for it,
 * and what is already buffered is used to ride out short dips.
 */
export function chooseQuality(bandwidths: number[], { preferredBandwidth = Infinity, speed, current, secondsBuffered }: {
	preferredBandwidth?: number | undefined,
	speed: number | null | undefined,
	current: number | null | undefined,
	secondsBuffered: number,
}): number {
	const lastWithin = (limit: number) => Math.max(0, bandwidths.findLastIndex(v => v <= limit));

	if (current === null || current === undefined || !speed) {
		if (typeof current === 'number') return current;
		const preferred = bandwidths.findIndex(v => v >= preferredBandwidth);
		return preferred === -1 ? bandwidths.length - 1 : preferred;
	}

	if (bandwidths[current] > speed * 0.9) return secondsBuffered > 15 ? current : lastWithin(speed * 0.8);
	if (secondsBuffered >= 8) return Math.max(current, lastWithin(speed * 0.7));
	return current;
}

export class SegmentedVideo {
	video: HTMLVideoElement;
	tracks: Track[];
	onError: (error: Error) => void;
	stopCurrent: () => void = () => {};

	// Returns nothing if there's a track that can't be played in any quality
	static getSupported(tracks: Track[]): Track[] {
		if (typeof MediaSource === 'undefined') return [];
		const supported = tracks.map(track => ({ ...track, qualities: track.qualities.filter(({ type }) => MediaSource.isTypeSupported(type)) }));
		return supported.every(({ qualities }) => qualities.length) ? supported : [];
	}

	constructor(video: HTMLVideoElement, tracks: Track[], onError: (error: Error) => void) {
		this.video = video;
		this.tracks = tracks;
		this.onError = onError;
	}

	stop() {
		this.stopCurrent();
		this.stopCurrent = () => {};
		this.video.removeAttribute('src');
		this.video.load();
	}

	start() {
		this.stopCurrent();

		const abort = new AbortController();
		const mediaSource = new MediaSource();
		const url = URL.createObjectURL(mediaSource);
		this.stopCurrent = () => {
			abort.abort();
			URL.revokeObjectURL(url);
		};
		mediaSource.addEventListener('sourceopen', () => {
			this.load(mediaSource, abort.signal).catch(e => {
				if (!abort.signal.aborted) this.onError(e);
			});
		}, { once: true });
		this.video.src = url;
	}

	async load(mediaSource: MediaSource, signal: AbortSignal) {
		const loaders = this.tracks.map(track => new TrackLoader(track, mediaSource.addSourceBuffer(track.qualities[0].type), this.video, signal));
		await Promise.all(loaders.map(loader => loader.loadIndex()));
		// Must be set before `loadedmetadata` is emitted, as Firefox ignores seeking when the duration is unknown
		mediaSource.duration = Math.max(...loaders.map(loader => loader.getDuration()));
		await Promise.all(loaders.map(loader => loader.appendInit()));

		await Promise.all(loaders.map(async loader => {
			while (!signal.aborted) {
				if (!await loader.loadNext()) await this.waitForProgress(signal); // eslint-disable-line no-await-in-loop
				// Without this the video would wait for more at the end, rather than loop
				if (loaders.every(v => v.hasEnd()) && mediaSource.readyState === 'open') mediaSource.endOfStream();
			}
		}));
	}

	waitForProgress(signal: AbortSignal): Promise<void> {
		return new Promise(resolve => {
			const done = new AbortController();
			const onEvent = () => { done.abort(); resolve(); };
			for (const type of ['play', 'timeupdate', 'seeking']) this.video.addEventListener(type, onEvent, { signal: done.signal });
			signal.addEventListener('abort', onEvent, { signal: done.signal });
		});
	}
}

class TrackLoader {
	qualities: Quality[];
	preferredBandwidth: number | undefined;
	buffer: SourceBuffer;
	video: HTMLVideoElement;
	signal: AbortSignal;
	current: number;
	appendedInit: number | null | undefined = null;
	speed: number | null | undefined = null;
	getSegments: (quality: number) => Promise<Segment[]>;
	segments: Segment[] = []; // of the quality that was loaded last

	constructor({ qualities, preferredBandwidth }: Track, buffer: SourceBuffer, video: HTMLVideoElement, signal: AbortSignal) {
		this.qualities = qualities;
		this.preferredBandwidth = preferredBandwidth;
		this.buffer = buffer;
		this.video = video;
		this.signal = signal;
		this.current = chooseQuality(qualities.map(v => v.bandwidth), { preferredBandwidth, speed: null, current: null, secondsBuffered: 0 });
		this.getSegments = memoize(async (quality: any) => {
			const { url, indexRange } = qualities[quality];
			return parseSegmentIndex((await download(url, indexRange, signal)).data, indexRange[1]);
		});
	}

	async loadIndex(): Promise<void> {
		this.segments = await this.getSegments(this.current);
		if (!this.segments.length) throw new Error('The video is empty');
	}

	async appendInit(): Promise<void> {
		if (this.appendedInit === this.current) return;
		const { url, type, initRange } = this.qualities[this.current];
		const { data } = await download(url, initRange, this.signal);
		await update(this.buffer, this.signal, () => {
			this.buffer.changeType(type);
			this.buffer.appendBuffer(data);
		});
		this.appendedInit = this.current;
	}

	getDuration(): number { return this.segments[this.segments.length - 1].end; }

	hasEnd(): boolean { return !this.buffer.updating && isBuffered(this.buffer, this.segments[this.segments.length - 1]); }

	findNext(): Segment | null | undefined {
		const time = this.video.currentTime;
		return this.segments.find(segment =>
			segment.end > time &&
			segment.start < time + (this.video.paused ? BUFFER_AHEAD_PAUSED : BUFFER_AHEAD) &&
			!isBuffered(this.buffer, segment),
		);
	}

	// Returns false if there's nothing to load for now
	async loadNext(): Promise<boolean> {
		const next = this.findNext();
		if (!next) return false;

		this.current = chooseQuality(this.qualities.map(v => v.bandwidth), {
			preferredBandwidth: this.preferredBandwidth,
			speed: this.speed,
			current: this.current,
			secondsBuffered: Math.max(0, next.start - this.video.currentTime),
		});
		this.segments = await this.getSegments(this.current);
		// Other qualities may be split differently
		const segment = this.findNext();
		if (!segment) return false;

		// Rather than waiting for a slow download, start over with a lower quality
		const patience = this.current > 0 ? Math.max(3, (segment.end - segment.start) * 1.5) * 1000 : Infinity;
		const { data, size, seconds, isComplete } = await download(this.qualities[this.current].url, [segment.firstByte, segment.lastByte], this.signal, patience);
		if (size > MIN_MEASURABLE_SIZE || !isComplete) {
			const speed = Math.max(1, size * 8 / seconds);
			this.speed = this.speed && isComplete ? (this.speed + speed) / 2 : speed;
		}
		if (!isComplete) {
			this.current--;
			return true;
		}

		await this.appendInit();
		await append(this.buffer, data, this.signal, this.video);
		return true;
	}
}

function isBuffered({ buffered }: SourceBuffer, { start, end }: Segment): boolean {
	const middle = (start + end) / 2;
	// Tolerate that frames don't line up exactly with the index
	const slack = Math.min(0.2, (end - start) / 4);
	return Array.from({ length: buffered.length }, (_, i) => i)
		.some(i => buffered.start(i) <= Math.min(start + slack, middle) && buffered.end(i) >= Math.max(end - slack, middle));
}

type Download = { data: ArrayBuffer, size: number, seconds: number, isComplete: boolean };

async function download(url: string, range: [number, number], signal: AbortSignal, patience?: number): Promise<Download> {
	for (const delay of RETRY_DELAYS) {
		try {
			return await downloadOnce(url, range, signal, patience); // eslint-disable-line no-await-in-loop
		} catch (e) {
			// `fetch` throws this when the connection fails
			if (signal.aborted || !(e instanceof TypeError)) throw e;
			await new Promise(resolve => { setTimeout(resolve, delay); }); // eslint-disable-line no-await-in-loop
		}
	}
	return downloadOnce(url, range, signal, patience);
}

async function downloadOnce(url: string, [first, last]: [number, number], signal: AbortSignal, patience: number = Infinity): Promise<Download> {
	const startTime = performance.now();
	const getSeconds = () => Math.max(0.001, (performance.now() - startTime) / 1000);
	const tooSlow = new AbortController();
	const timer = patience === Infinity ? undefined : setTimeout(() => { tooSlow.abort(); }, patience);
	const chunks = [];
	let size = 0;

	try {
		const response = await fetch(url, {
			headers: { Range: `bytes=${first}-${last}` },
			signal: AbortSignal.any([signal, tooSlow.signal]),
			credentials: 'omit',
		});
		if (!response.ok || !response.body) throw new Error(`Loading failed with status ${response.status}`);

		const reader = response.body.getReader();
		while (true) {
			const { done, value } = await reader.read(); // eslint-disable-line no-await-in-loop
			if (done || !value) break;
			chunks.push(value);
			size += value.byteLength;
		}

		const data = await new Blob(chunks).arrayBuffer();
		// A server may ignore the header and send everything
		return { data: response.status === 206 ? data : data.slice(first, last + 1), size, seconds: getSeconds(), isComplete: true };
	} catch (e) {
		if (!tooSlow.signal.aborted || signal.aborted) throw e;
		return { data: new ArrayBuffer(0), size, seconds: getSeconds(), isComplete: false };
	} finally {
		clearTimeout(timer);
	}
}

function update(buffer: SourceBuffer, signal: AbortSignal, start: () => void): Promise<void> {
	return new Promise((resolve, reject) => {
		if (signal.aborted) return;
		buffer.addEventListener('updateend', () => { resolve(); }, { once: true });
		buffer.addEventListener('error', () => { reject(new Error('The browser could not read the video')); }, { once: true, signal });
		start();
	});
}

async function append(buffer: SourceBuffer, data: ArrayBuffer, signal: AbortSignal, video?: HTMLVideoElement) {
	try {
		await update(buffer, signal, () => { buffer.appendBuffer(data); });
	} catch (e) {
		if (!video || e.name !== 'QuotaExceededError') throw e;
		// Out of memory: forget what has been watched
		const end = video.currentTime - KEEP_BEHIND;
		if (end <= 0) throw e;
		await update(buffer, signal, () => { buffer.remove(0, end); });
		await update(buffer, signal, () => { buffer.appendBuffer(data); });
	}
}
