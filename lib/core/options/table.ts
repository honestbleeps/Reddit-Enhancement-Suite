import * as Modules from '../modules';
import { firstValid } from '../../utils';
import type { OpaqueModuleId } from '../module';
import { set } from './storage';

export function getMatchingValueOrAdd(
	opaqueId: OpaqueModuleId,
	optionKey: string,
	valueIdentifier: any,
	_default?: any,
): { [key: string]: any } {
	const module = Modules.get(opaqueId);

	const option = module.options[optionKey];
	if (option.type !== 'table') {
		throw new Error(`Tried to save table value to non-table option: modules.${module.moduleID}.options.${optionKey}`);
	}

	let row = option.value.find((value: any) =>
		option.fields.every((field: any, i: any) => !valueIdentifier.hasOwnProperty(field.key) || value[i] === valueIdentifier[field.key]),
	);

	if (!row) {
		const value = { ...valueIdentifier, ..._default };
		row = option.fields.map((field: any) => firstValid(value[field.key], field.value));
		option.value.push(row);
		set(module, optionKey, option.value);
	}

	return option.fields.reduce((acc: any, field: any, i: any) => {
		Object.defineProperty(acc, field.key, {
			enumerable: true,
			get: () => row[i],
			set: (v: any) => {
				row[i] = v;
				set(module, optionKey, option.value);
			},
		});
		return acc;
	}, {});
}
