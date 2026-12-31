/* @flow */

import { VISITED_LINKS_PREFIX } from '../../constants/storageKeys.js';
import { mapValues } from '../../utils/functional.js';

type Serialized = string;
type Deserialized = { readonly [key: string]: unknown, ... };

type Version0Schema = {
	SCHEMA_VERSION: void, // no schema version was included
	[key: string]: string, // json-encoded
	...
};

type Version1Schema = {
	SCHEMA_VERSION: 1,
	[key: string]: unknown, // not stringified anymore
	...
};

type Version2Schema = {
	SCHEMA_VERSION: 2,
	data: { readonly [key: string]: unknown, ... }, // not sharing a namespace anymore
	...
};

export function serialize(settings: Deserialized, excludeAccountSwitcher: boolean = false): Serialized {
	const data = { ...settings };
	// These only matter together with the history of this browser
	for (const key of Object.keys(data)) {
		if (key.startsWith(VISITED_LINKS_PREFIX)) delete data[key];
	}
	if (excludeAccountSwitcher) {
		delete data['RESoptions.accountSwitcher'];
	}
	const object: Version2Schema = {
		SCHEMA_VERSION: 2,
		data,
	};
	return JSON.stringify(object);
}

export function deserialize(string: Serialized): Deserialized {
	const object = JSON.parse(string);
	switch (object.SCHEMA_VERSION) {
		case 1: {
			const { SCHEMA_VERSION, ...settings } = (object as Version1Schema);
			return settings;
		}
		case 2: {
			const { data: settings } = (object as Version2Schema);
			return settings;
		}
		default: {
			const { SCHEMA_VERSION, ...encoded } = (object as Version0Schema);
			return mapValues(encoded, (v, k) => {
				try {
					return JSON.parse(v);
				} catch (e) {
					console.warn('Could not parse:', k, 'falling back to raw string.');
					return v;
				}
			});
		}
	}
}
