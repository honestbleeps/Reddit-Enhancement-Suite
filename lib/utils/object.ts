/*
 * Roughly equivalent to `$.extend(true, target, source)`
 * (`Object.assign` is not recursive)
 */
export function extendDeep(target: { [key: string]: unknown }, source: { [key: string]: unknown }): { [key: string]: unknown } {
	for (const key of Object.keys(source)) {
		// Guard against prototype pollution
		if (key === '__proto__' || key === 'constructor' || key === 'prototype') continue;
		if (
			target[key] && source[key] &&
			typeof target[key] === 'object' && typeof source[key] === 'object' &&
			!Array.isArray(source[key]) && !Array.isArray(target[key])
		) {
			extendDeep(target[key] as any, source[key] as any);
		} else {
			target[key] = source[key];
		}
	}
	return target;
}
