// WebExtension APIs; only used by `lib/environment`
declare const chrome: any;

// `process.env` values are inlined by the build
declare const process: { readonly env: { readonly [key: string]: string | undefined } };

// Files that the build puts into the scripts as data URLs
declare module '*.png' {
	const url: string;
	export default url;
}
