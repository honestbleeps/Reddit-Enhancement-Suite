/* @noflow */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import * as esbuild from 'esbuild';
import * as semver from 'semver';
import * as sass from 'sass';
import { zipSync } from 'fflate';
import flowRemoveTypes from 'flow-remove-types';
import isBetaVersion from './build/isBetaVersion.js';
import packageInfo from './package.json' with { type: 'json' };

const targets = {
	chrome: {
		browserName: 'chrome',
		browserMinVersion: '138.0',
		manifest: './chrome/manifest.json',
	},
	chromebeta: {
		browserName: 'chrome',
		browserMinVersion: '138.0',
		manifest: './chrome/beta/manifest.json',
	},
	edge: {
		browserName: 'edge',
		browserMinVersion: '138.0',
		manifest: './chrome/manifest.json',
	},
	opera: {
		browserName: 'opera',
		browserMinVersion: '138.0',
		manifest: './chrome/manifest.json',
		noSourcemap: true,
	},
	firefox: {
		browserName: 'firefox',
		browserMinVersion: '140.0',
		browserMobileMinVersion: '142.0',
		manifest: './firefox/manifest.json',
		noSourcemap: true,
	},
}

const { values: options } = parseArgs({
	options: {
		watch: { type: 'boolean', default: false }, // Rebuild when files change
		zip: { type: 'boolean', default: false }, // Also emit dist/zip/<browser>.zip
		mode: { type: 'string', default: 'development' },
		browsers: { type: 'string', default: 'chrome' }, // Comma-separated targets, or `all`
	},
});

// Files copied unchanged into the root of every build
const assets = [
	'./LICENSE',
	'./images/css-off-small.png',
	'./images/css-off.png',
	'./images/css-on-small.png',
	'./images/css-on.png',
	'./images/icon128.png',
	'./images/icon48.png',
	'./lib/environment/background/permissions/prompt.html',
	'./lib/environment/background/permissions/prompt.css',
	'./lib/options/options.html',
	'./node_modules/dashjs/dist/modern/umd/dash.mediaplayer.min.js',
];

const isProduction = options.mode === 'production';
const devBuildToken = `${Math.random()}`.slice(2);
const announcementsSubreddit /*: string */ = 'RESAnnouncements';
const name /*: string */ = packageInfo.title;
const author /*: string */ = packageInfo.author;
const description /*: string */ = packageInfo.description;
const version /*: string */ = packageInfo.version;
const isBeta /*: boolean */ = isBetaVersion(version);
const isPatch /*: boolean */ = semver.patch(version) !== 0;
const isMinor /*: boolean */ = !isPatch && semver.minor(version) !== 0;
const isMajor /*: boolean */ = !isPatch && !isMinor && semver.major(version) !== 0;
const updatedURL /*: string */ = isBeta ?
// link to the release listing page instead of a specific release page
// so if someone goes from the previous version to a hotfix (e.g. 5.10.3 -> 5.12.1)
// they see the big release notes for the minor release in addition to the changes in the hotfix
	`https://redditenhancementsuite.com/releases/beta/#v${version}` :
	`https://redditenhancementsuite.com/releases/#v${version}`;
const homepageURL /*: string */ = packageInfo.homepage;
// used for invalidating caches on each build (executed at build time)
// production builds uses version number to keep the build reproducible
const buildToken = isProduction ? version : devBuildToken;

async function buildForBrowser(targetName, { manifest, noSourceMap, browserName, browserMinVersion, browserMobileMinVersion }) {
	const outdir = `./dist/${targetName}/`;
	const context = {
		entryPoints: {
			'foreground.entry': './lib/foreground.entry.js',
			'background.entry': './lib/background.entry.js',
			'options.entry': './lib/options/options.entry.js',
			'prompt.entry': './lib/environment/background/permissions/prompt.entry.js',
			manifest,
			options: './lib/options/options.scss',
			res: './lib/css/res.scss',
		},
		sourcemap: !isProduction || !noSourceMap,
		outdir,
		bundle: true,
		format: 'iife',
		treeShaking: true,
		metafile: true,
		target: [`${browserName}${browserMinVersion}`],
		loader: {
			'.svg': 'dataurl',
			'.gif': 'dataurl',
			'.png': 'dataurl',
			'.woff': 'dataurl',
		},
		define: {
			'process.env.BUILD_TARGET': `"${browserName}"`,
			'process.env.NODE_ENV': `"${options.mode}"`,
			'process.env.buildToken': `"${buildToken}"`,
			'process.env.announcementsSubreddit': `"${announcementsSubreddit}"`,
			'process.env.name': `"${name}"`,
			'process.env.author': `"${author}"`,
			'process.env.description': `"${description}"`,
			'process.env.version': `"${version}"`,
			'process.env.isBeta': `"${isBeta.toString()}"`,
			'process.env.isPatch': `"${isPatch.toString()}"`,
			'process.env.isMinor': `"${isMinor.toString()}"`,
			'process.env.isMajor': `"${isMajor.toString()}"`,
			'process.env.updatedURL': `"${updatedURL}"`,
			'process.env.homepageURL': `"${homepageURL}"`,
		},
		plugins: [
			{
				name: 'remove-flow-types',
				setup(build) {
					build.onLoad({ filter: /\.m?js$/ }, async args => {
						const text = await fs.promises.readFile(args.path, 'utf8')
						const contents = flowRemoveTypes(text, { pretty: true }).toString();
						return {
							contents,
							loader: 'js',
						}
					})
				},
			},
			{
				name: 'sass',
				setup(build) {
					build.onLoad({ filter: /\.scss$/ }, args => {
						try {
							const { css, loadedUrls, sourceMap } = sass.compile(args.path, { sourceMap: true, sourceMapIncludeSources: true });
							const encodedMap = Buffer.from(JSON.stringify(sourceMap)).toString('base64');
							return {
								contents: `${css}\n/*# sourceMappingURL=data:application/json;base64,${encodedMap} */`,
								loader: 'css',
								resolveDir: path.dirname(args.path),
								watchFiles: loadedUrls.map(url => fileURLToPath(url)),
							};
						} catch (e) {
							// Without `watchFiles`, watch mode wouldn't rebuild once the error is fixed
							if (!(e instanceof sass.Exception)) throw e;
							return {
								errors: [{ text: e.message }],
								watchFiles: [args.path, ...(e.span.url ? [fileURLToPath(e.span.url)] : [])],
							};
						}
					});
				},
			},
			{
				name: 'copy-assets',
				setup(build) {
					build.onEnd(() => {
						fs.mkdirSync(outdir, { recursive: true });
						for (const asset of assets) {
							fs.copyFileSync(asset, path.join(outdir, path.basename(asset)));
						}
					});
				},
			},
			{
				name: 'build-manifest',
				setup(build) {
					build.onLoad({ filter: /manifest\.json$/ }, async args => {
						let text = await fs.promises.readFile(args.path, 'utf8')
						const replace = {
							__version__: version,
							__name__: name,
							__description__: description,
							__homepage__: homepageURL,
							__author__: author,
							__browser_min_version__: browserMinVersion,
							__browser_mobile_min_version__: browserMobileMinVersion,
						}
						Object.keys(replace).forEach(v => {
							text = text.replaceAll(v, replace[v]);
						});
						JSON.parse(text); // Check if resulting JSON is valid
						return { contents: text, loader: 'copy' };
					});
				},
			}, options.zip ? {
				name: 'zip-build',
				setup(build) {
					build.onEnd(() => {
						const files = Object.fromEntries(
							fs.readdirSync(outdir).map(file => [file, fs.readFileSync(path.join(outdir, file))]),
						);
						fs.mkdirSync('./dist/zip', { recursive: true });
						fs.writeFileSync(`./dist/zip/${targetName}.zip`, zipSync(files));
						console.log(`emitted zip file for ${targetName}`);
					});
				},
			} : undefined,
		].filter(Boolean),
	};

	if (options.watch) {
		console.log(`Watching ${targetName}; break to exit`);
		const ctx = await esbuild.context(context);
		await ctx.watch();
	} else {
		console.log(`building ${targetName}`);
		const result = await esbuild.build(context)
		fs.writeFileSync(`dist/esbuild-meta-${targetName}.json`, JSON.stringify(result.metafile))
	}
}

fs.rmSync('./dist', { recursive: true, force: true });

let buildTargets = options.browsers;
// browser option `all` converts to all available targets
buildTargets = [...new Set(buildTargets.replace('all', Object.keys(targets).join(',')).split(','))];
buildTargets.map(v => buildForBrowser(v, targets[v]));
