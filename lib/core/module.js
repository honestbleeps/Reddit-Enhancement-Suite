/* @flow */

import type { PageType, AppType } from '../utils/location';
import type { KeyArray } from '../utils/keycode';

// separate because indexer syntax is not supported in normal (no `declare`) classes
declare class Indexable { // eslint-disable-line no-unused-vars
	[key: symbol]: any;
}

export class Module<RawOpt extends { [key: string]: any, ... }, Opt extends { readonly [key: string]: ModuleOption<RawOpt>, ... } = RawOpt> /*:: extends Indexable */ {
	moduleID: string;

	moduleName: string;
	category: string = '';
	description: string = '';
	descriptionRaw: boolean = false; // Whether the message is HTML and should not be run through i18n / markdown
	keywords: Array<string> = [];
	bodyClass: boolean = false;
	options: Opt = ({} as any);
	include: Array<PageType | AppType | RegExp> = [];
	exclude: Array<PageType | AppType | RegExp> = [];
	shouldRun: () => boolean = () => true;
	onToggle: (enabling: boolean) => void = () => {};
	onSaveSettings: (changedSettings: any) => void = () => {};

	hidden: boolean = false;
	// Whether the module does something useful on new Reddit; the settings console opened from there only lists modules with this mark
	worksOnNewReddit: boolean = false;
	disabledByDefault: boolean = false;
	alwaysEnabled: boolean = false;
	sort: number = 0;

	// no default value for cleaner profiling (modules without a stage defined won't be timed)
	onInit: (() => Promise<void> | void) | void = undefined;
	beforeLoad: (() => Promise<void> | void) | void = undefined;
	contentStart: (() => Promise<void> | void) | void = undefined;
	go: (() => Promise<void> | void) | void = undefined;
	afterLoad: (() => Promise<void> | void) | void = undefined;
	always: (() => Promise<void> | void) | void = undefined;

	permissions: {
		requiredPermissions: Array<string>,
		message?: string,
	} = {
			requiredPermissions: [],
		};

	constructor(moduleID: string) {
		/*:: super(); */
		this.moduleID = moduleID;
		this.moduleName = moduleID;
	}
}

export type OpaqueModuleId = string | interface { moduleID: string, module?: void } | { readonly module: interface { readonly moduleID: string }, ... };

export function getModuleId(opaqueId: OpaqueModuleId): string {
	if (!opaqueId) {
		throw new TypeError(`Expected module, moduleID, or namespace; found: ${opaqueId}`);
	}

	if (typeof opaqueId === 'string') {
		// raw moduleID
		return opaqueId;
	} else if (opaqueId.module) {
		// namespace
		return opaqueId.module.moduleID;
	} else {
		// assume module-like object
		return opaqueId.moduleID;
	}
}

export type ModuleOption<Ctx> =
	| BooleanOption<Ctx>
	| TextOption<Ctx>
	| EnumOption<Ctx>
	| KeycodeOption<Ctx>
	| ListOption<Ctx>
	| SelectOption<Ctx>
	| TableOption<Ctx, any>
	| ButtonOption<Ctx>
	| ColorOption<Ctx>
	| BuilderOption<Ctx>;

type CommonOptionProps<Ctx> = {
	title: string,
	description: string,
	default?: any,
	keywords?: Array<string>,
	dependsOn?: (opt: Ctx) => boolean,
	advanced?: boolean,
	noconfig?: boolean,
	// Hides the option from the settings console when that's opened from new Reddit
	oldRedditOnly?: boolean,
	// Intentionally do not pass in the new value
	// so that it must be read out of `module.options[key].value`
	// for easier grepping (and to enforce stricter types where possible).
	onChange?: () => void,
};

export type BooleanOption<Ctx> = {
	type: 'boolean',
	value: boolean,
	bodyClass?: boolean | string,
	...CommonOptionProps<Ctx>,
};

export type TextOption<Ctx> = {
	type: 'text',
	value: string,
	...CommonOptionProps<Ctx>,
};

export type EnumOption<Ctx> = {
	type: 'enum',
	value: string,
	values: Array<{
		name: string,
		value: string,
		...
	}>,
	bodyClass?: boolean | string,
	...CommonOptionProps<Ctx>,
};

export type KeycodeOption<Ctx> = {
	type: 'keycode',
	value: KeyArray,
	// special for keyboardNav
	goMode?: boolean,
	callback?: () => void,
	include?: Array<PageType | AppType | RegExp>,
	requiresModules?: Array<OpaqueModuleId>,
	mustBeLoggedIn?: boolean,
	...CommonOptionProps<Ctx>,
};

export type ListOption<Ctx> = {
	type: 'list',
	listType: ListType,
	value: string,
	...CommonOptionProps<Ctx>,
};

type ListType = 'subreddits';

export type SelectOption<Ctx> = {
	type: 'select',
	value: string,
	values: Array<{
		name: string,
		value: string,
		style: string,
		...
	}>,
	...CommonOptionProps<Ctx>,
};

export type TableOption<Ctx, V extends ReadonlyArray<any>> = {
	type: 'table',
	addRowText?: string,
	fields: TableField[],
	value: V[],
	sort?: (a: V, b: V) => number,
	...CommonOptionProps<Ctx>,
};

type TableField = HiddenField | TextField | BooleanField | ListField | PasswordField | KeycodeField | TextareaField | EnumField | ColorField | SelectField;

type HiddenField = {
	type: 'hidden',
	key: string,
	name: string,
	value?: string,
};

type TextField = {
	type: 'text',
	key: string,
	name: string,
	value?: string,
};

type BooleanField = {
	type: 'boolean',
	key: string,
	name: string,
	value: boolean,
};

type ListField = {
	type: 'list',
	key: string,
	name: string,
	listType: ListType,
};

type PasswordField = {
	type: 'password',
	key: string,
	name: string,
};

type KeycodeField = {
	type: 'keycode',
	key: string,
	name: string,
};

type TextareaField = {
	type: 'textarea',
	key: string,
	name: string,
};

type EnumField = {
	type: 'enum',
	key: string,
	name: string,
	value: string,
	values: Array<{
		name: string,
		value: string,
		...
	}>,
};

type ColorField = {
	type: 'color',
	key: string,
	name: string,
};

type SelectField = {
	type: 'select',
	key: string,
	name: string,
	value: string,
	values: Array<{
		name: string,
		value: string,
		style?: string,
		...
	}>,
};

export type ButtonOption<Ctx> = {
	type: 'button',
	text?: string | HTMLElement,
	callback?: (() => Promise<void> | void) | string | { moduleID: string, ... },
	values?: Array<{ text: ButtonOption<Ctx>['text'], callback: ButtonOption<Ctx>['callback'], ... }>,
	...CommonOptionProps<Ctx>,
};

export type ColorOption<Ctx> = {
	type: 'color',
	value: string,
	...CommonOptionProps<Ctx>,
};

export type BuilderOption<Ctx> = {
	type: 'builder',
	addItemText: string,
	defaultTemplate: () => BuilderRootValue,
	cases: { [key: string]: BuilderCase, ... },
	value: BuilderRootValue[],
	customOptionsFields: Array<Array<BuilderField | string>>,
	...CommonOptionProps<Ctx>,
};

export type BuilderRootValue = {
	note: string,
	ver: number,
	id: string,
	body: BuilderValue,
	opts?: {
		[key: string]: unknown,
		// Some typed (reserved) values in order to simplify type checking
		name?: string,
		...
	},
};

export type BuilderValue = {
	type: string,
	[key: string]: any,
	...
};

type BuilderCase = {
	text: string,
	fields: Array<BuilderField | string>,
	...
};

type BuilderField = BuilderSelectField | BuilderMultiField | BuilderDurationField | BuilderChecksetField | BuilderNumberField | BuilderCheckboxField | BuilderGenericInputField;

type PredefinedSelectChoice = 'COMPARISON';

type BuilderSelectField = {
	type: 'select',
	options: Array<string | [string, string]> | PredefinedSelectChoice,
	id: string,
};

type BuilderMultiField = {
	type: 'multi',
	include: 'all',
	id: string,
};

type BuilderDurationField = {
	type: 'duration',
	id: string,
};

type BuilderChecksetField = {
	type: 'checkset',
	items: string[],
	id: string,
};

type BuilderNumberField = {
	type: 'number',
	id: string,
};

type BuilderCheckboxField = {
	type: 'check',
	id: string,
	label: string,
};

type BuilderGenericInputField = {
	type: string,
	id: string,
};
