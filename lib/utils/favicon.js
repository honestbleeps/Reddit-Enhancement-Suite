/* @flow */

import { once } from './functional';
import { downcast } from './flow';

// Draws a count on top of the page's icon
export class FaviconBadge {
	link: HTMLLinkElement;
	href: string;
	background: string;
	color: string;
	count: number = 0;

	constructor(link: HTMLLinkElement, { background, color }: { background: string, color: string }) {
		this.link = link;
		this.href = link.href;
		this.background = background;
		this.color = color;
	}

	loadImage: () => Promise<HTMLImageElement> = once(async () => {
		const image = new Image();
		// In Firefox, only the page itself may request an image this way, so set it as if the page did
		const pageImage = (image as any).wrappedJSObject || image;
		pageImage.crossOrigin = 'anonymous'; // or the canvas can't be read
		pageImage.src = this.href;
		await image.decode();
		return image;
	});

	async setCount(count: number) {
		this.count = count;
		if (!count) {
			this.setIcon(this.href);
			return;
		}

		try {
			const image = await this.loadImage();
			// May have changed while the image was loading
			if (this.count === count) this.setIcon(this.draw(image, count));
		} catch (e) {
			console.warn('Could not add the unread count to the icon', this.href, e);
		}
	}

	reset() {
		this.count = 0;
		this.setIcon(this.href);
	}

	setIcon(href: string) {
		if (this.link.href === href) return;
		// Firefox only notices the change if the element is replaced
		const link = downcast(this.link.cloneNode(), HTMLLinkElement);
		link.href = href;
		this.link.replaceWith(link);
		this.link = link;
	}

	draw(image: HTMLImageElement, count: number): string {
		const canvas = document.createElement('canvas');
		const width = canvas.width = image.width || 32;
		const height = canvas.height = image.height || 32;
		const context = canvas.getContext('2d');
		if (!context) throw new Error('Could not draw on a canvas');
		context.drawImage(image, 0, 0, width, height);

		const text = count > 999 ? `${Math.min(9, Math.floor(count / 1000))}k+` : String(count);
		const badgeHeight = height * 0.6;
		const badgeWidth = width * 0.6 * [1, 1.4, 1.65][Math.min(text.length, 3) - 1];
		const x = width - badgeWidth;
		const y = height - badgeHeight;

		context.fillStyle = this.background;
		context.beginPath();
		context.roundRect(x, y, badgeWidth, badgeHeight, badgeHeight / 2);
		context.fill();

		context.fillStyle = this.color;
		context.font = `bold ${Math.floor(badgeHeight * (text.length > 2 ? 0.85 : 1))}px sans-serif`;
		context.textAlign = 'center';
		context.fillText(text, x + badgeWidth / 2, y + badgeHeight * 0.85, badgeWidth);

		return canvas.toDataURL('image/png');
	}
}
