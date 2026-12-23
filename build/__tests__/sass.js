/* @noflow */

import test from 'ava';
import { compile, Logger } from 'sass';

for (const file of ['lib/css/res.scss', 'lib/options/options.scss', 'lib/vendor/index.scss']) {
	test(`${file} compiles without deprecated Sass imports or warnings`, t => {
		const warnings = [];
		const { css } = compile(file, {
			fatalDeprecations: ['import'],
			logger: { ...Logger.silent, warn: message => { warnings.push(message); } },
		});

		t.deepEqual(warnings, []);
		t.true(css.length > 0);
	});
}
