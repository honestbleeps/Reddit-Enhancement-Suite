# Contributor guidelines

Thinking about contributing to RES? Awesome! We just ask that you follow a few simple guidelines:

1. RES has grown quite large, so we have carefully chosen what features we should add to avoid maintenance burden and code bloat. If you're unsure if your feature would appeal to a wide audience, please post about it on [/r/Enhancement](https://www.reddit.com/r/Enhancement/).

1. There are a few features we have made a conscious choice not to add to RES, so make sure whatever you'd like to contribute [isn't on that list](https://www.reddit.com/r/Enhancement/wiki/rejectedfeaturerequests).

1. To build the extension, see [Building development versions of the extension](#building-development-versions-of-the-extension).

1. To add new modules or hosts, see [Adding new files](#adding-new-files).

1. To check code style and autofix some formatting errors, see [Lint and test commands](#lint-and-test-commands).

1. [Come chat with us on Discord](https://discord.gg/UzkFNNa) if you would like to implement a new feature. It is the quickest way to get a response from the development team.

## Building development versions of the extension

#### First time installation

1. Install [git](https://git-scm.com/).
1. Install [node.js](https://nodejs.org) (version 22 or newer; releases are built with 26).
1. [Clone this repository](https://help.github.com/articles/cloning-a-repository/).
1. Run `npm install` in that folder.

Once done, you can build the extension by running `npm start` (see [Build commands](#build-commands)).

To load the extension into your browser, see [Loading RES into your browser](#loading-res-into-your-browser).

#### Build commands

**`npm start`** will clean `dist/`, then build RES (dev mode), and start a watch task that will rebuild RES when you make changes.

**`npm run once`** will clean `dist/`, then build RES (dev mode) a single time.

**`npm run build`** will clean `dist/`, then build RES (release mode). Each build output will be compressed to a .zip file in `dist/zip/`.

These target `chrome` by default. To choose other browsers, add `-- --browsers <browsers>`, e.g. `npm start -- --browsers chrome,firefox`. `all` will build all targets.

#### Lint and test commands

**`npm run lint`** will verify JavaScript code style using [ESLint](https://eslint.org/), and translation key usage.

**`npm run lint-fix`** will autofix any [fixable](https://eslint.org/docs/latest/use/command-line-interface#fix-problems) lint issues.

**`npm run flow`** will run [Flow](https://flow.org/) type checking, and start the Flow server so future runs will complete faster. Use `npx flow stop` to stop the server, or `npx flow check` to run Flow once without starting the server. Flow objects are exact by default, so write `{ a: T, ... }` for inexact object types, and suppress errors only with code-specific comments such as `// $FlowFixMe[incompatible-type] reason`.

**`npm test`** will run unit tests (in `__tests__` directories) using [Node's built-in test runner](https://nodejs.org/api/test.html).

The browser integration tests in `tests/` are kept for reference, but can't currently be run: they were written for [Nightwatch.js](https://nightwatchjs.org/), which is no longer set up.

#### Dependencies

Every dependency is code that someone else can change, so please avoid adding new ones where a few lines of our own will do. Commit `package-lock.json` when dependencies change. `.npmrc` stops packages from running scripts when they are installed.

#### Loading RES into your browser

##### Chrome

1. Go to `Menu->More tools->Extensions` and tick the `Developer Mode` checkbox.
1. Click `Load unpacked extension` and select the `/dist/chrome` folder (not the `/chrome` folder).
1. Any time you make changes, you must go back to the `Menu->More tools->Extensions` page and `Reload` the extension.

##### Firefox

1. Go to `about:debugging` and tick the `Enable add-on debugging` checkbox.
1. Click `Load Temporary Add-on` and select `/dist/firefox/manifest.json` (not the `/firefox` folder).
1. Any time you make changes, you must go back to the `about:debugging` page and `Reload` the extension.

## Project structure

#### Top level files and folders

  - `.github/`: Github templates
  - `browser/`: extension API files common to all browsers
  - `chrome/`: Chrome-specific RES files
  - `dist/`: build output
  - `examples/`: example code for new hosts/modules
  - `firefox/`: Firefox-specific RES files
  - `images/`: images for RES logo and CSS icons
  - `lib/`: all RES code
  - `lib/core/`: core RES code
  - `lib/css/`: RES css
  - `lib/environment/`: RES environment code
  - `lib/images/`: RES images
  - `lib/modules/`: RES modules
  - `lib/templates/`: RES templates
  - `lib/utils/`: RES utilities
  - `lib/vendor/`: RES vendor libraries (old libs not on npm)
  - `lib/**/__tests__`: unit tests
  - `locales`: RES i18n translations
  - `tests/`: integration tests
  - `package.json`: package info, dependencies
  - `build.js`: build script

## Adding new files

#### Modules

First, check to see if there is an existing module with the same focus.

See [`examples/module.js`](https://github.com/honestbleeps/Reddit-Enhancement-Suite/blob/master/examples/module.js) for an example.

Create a new `.js` file in `lib/modules`. Export it in `lib/modules/index.js` 
It will automatically be loaded when the build script is restarted.

All user-visible text must be translated. See the [locales README](/locales/locales/README.md) for details.

#### Media hosts

See [`examples/host.js`](https://github.com/honestbleeps/Reddit-Enhancement-Suite/blob/master/examples/host.js) for an example.

Create a new `.js` file in `lib/modules/hosts`. Export it in `lib/modules/hosts/index.js` 
It will automatically be loaded when the build script is restarted.

If the host uses an API that does not support [CORS](https://en.wikipedia.org/wiki/Cross-origin_resource_sharing), you must add it to the browsers' manifests and the host's `permissions` property. For example, search for usages of `api.twitter.com`.

#### Stylesheets

Create a new `.scss` file in `lib/css/modules/` (with a leading underscore, e.g. `_myModule.scss`).
Load the file with the other modules at the top of `lib/css/res.scss` (e.g. `@use 'modules/myPartial';`).
Sass modules have their own scope: load shared dependencies explicitly in each partial (e.g. `@use '../zindex';` and `z-index: zindex.$zindex-big-editor;`). Do not use deprecated Sass `@import` rules.

For toggleable CSS, add `bodyClass: true` to an option or module, then wrap your CSS with `.res-moduleId-optionKey` (boolean options), `.res-moduleId-optionKey-optionValue` (enum options), or `.res-moduleId` (modules).

For example:
```scss
.res-showImages-hideImages {
	img {
		display: none;
	}
}
```
