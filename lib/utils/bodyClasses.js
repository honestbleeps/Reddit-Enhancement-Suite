/* @flow */

const classes = new Set<string>();

export const addMissing = () => {
	document.body.classList.add(...Array.from(classes).filter(cls => !document.body.classList.contains(cls)));
};

export function add(...change: string[]) {
	for (const cls of change) classes.add(cls);
	if (document.documentElement) document.documentElement.classList.add(...change);
	if (document.body) document.body.classList.add(...change);
}

export function remove(...change: string[]) {
	for (const cls of change) classes.delete(cls);
	if (document.documentElement) document.documentElement.classList.remove(...change);
	if (document.body) document.body.classList.remove(...change);
}

export function toggle(state: boolean, ...change: string[]) {
	if (state) add(...change);
	else remove(...change);
}
