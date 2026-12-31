/* eslint-disable no-redeclare, no-unused-vars */
export function downcast<From, To extends From>(val: From, ty: new (...args: any[]) => To): To;
export function downcast(val: unknown, ty: 'boolean'): boolean;
export function downcast(val: unknown, ty: 'number'): number;
export function downcast(val: unknown, ty: 'string'): string;
/* eslint-enable no-unused-vars */

export function downcast(val: any, ty: any): any {
	if (
		// only perform the check in dev mode
		process.env.NODE_ENV !== 'development' ||
		(typeof ty === 'string' ? typeof val === ty : val instanceof ty) // eslint-disable-line valid-typeof
	) {
		return val;
	}

	throw new TypeError(`Expected ${val} to be instance of ${ty}.`);
}
/* eslint-enable no-redeclare */
