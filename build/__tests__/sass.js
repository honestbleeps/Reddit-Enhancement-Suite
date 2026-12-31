/* @noflow */

import assert from 'node:assert/strict';
import test from 'node:test';
import { compile, Logger } from 'sass';

for (const file of ['lib/css/res.scss', 'lib/options/options.scss']) {
	test(`${file} compiles without deprecated Sass imports or warnings`, () => {
		const warnings = [];
		const { css } = compile(file, {
			fatalDeprecations: ['import'],
			logger: { ...Logger.silent, warn: message => { warnings.push(message); } },
		});

		assert.deepEqual(warnings, []);
		assert.equal(css.length > 0, true);
	});
}
