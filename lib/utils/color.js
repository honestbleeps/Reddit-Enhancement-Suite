/* @flow */

// Supports what `<input type="color">` gives, and the short form; anything else becomes black
export function colorToArray(colorString: string): [number, number, number] {
	const hex = colorString.trim().replace(/^#/, '').replace(/^([\da-f])([\da-f])([\da-f])$/i, '$1$1$2$2$3$3');
	if (!(/^[\da-f]{6}$/i).test(hex)) return [0, 0, 0];
	return [parseInt(hex.slice(0, 2), 16), parseInt(hex.slice(2, 4), 16), parseInt(hex.slice(4, 6), 16)];
}

export function colorFromArray(rgb: number[]): string {
	return `#${rgb.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('')}`;
}
