/* @noflow */

import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from 'esbuild';
import flowRemoveTypes from 'flow-remove-types';

async function loadLocalization(locale) {
	const { outputFiles } = await build({
		entryPoints: ['lib/utils/localization.js'],
		bundle: true,
		format: 'cjs',
		write: false,
		plugins: [{
			name: 'localization-fixture',
			setup(builder) {
				builder.onResolve({ filter: /^\.\.\/environment$/ }, () => ({
					path: 'environment',
					namespace: 'fixture',
				}));
				builder.onLoad({ filter: /.*/, namespace: 'fixture' }, () => ({
					contents: `export const locale = ${JSON.stringify(locale)};`,
				}));
				builder.onLoad({ filter: /[/\\](localization|time)\.js$/ }, async ({ path }) => ({
					contents: flowRemoveTypes(await readFile(path, 'utf8')).toString(),
				}));
			},
		}],
	});
	return vm.runInNewContext(`${outputFiles[0].text}\nmodule.exports;`, { module: { exports: {} } });
}

for (const [locale, dateTime, difference, relative] of [
	['en-US', '01/02/2024 3:04:05 PM', '2 days', '2 days ago'],
	['en-GB', '02/01/2024 15:04:05', '2 days', '2 days ago'],
	['de-DE', '02.01.2024 15:04:05', '2 Tage', 'vor 2 Tagen'],
	['es-ES', '02/01/2024 15:04:05', '2 días', 'hace 2 días'],
	['it-IT', '02/01/2024 15:04:05', '2 giorni', '2 giorni fa'],
	['nl-NL', '02-01-2024 15:04:05', '2 dagen', '2 dagen geleden'],
	['pl-PL', '02.01.2024 15:04:05', '2 dni', '2 dni temu'],
	['pt-BR', '02/01/2024 15:04:05', '2 dias', 'há 2 dias'],
	['fr-FR', '02/01/2024 15:04:05', '2 jours', 'il y a 2 jours'],
]) {
	test(`Dates are formatted for ${locale}`, async () => {
		const localization = await loadLocalization(locale);
		const from = new Date(2024, 0, 2, 15, 4, 5);
		const to = new Date(2024, 0, 4, 15, 4, 5);

		assert.equal(localization.formatDateTime(from).replace(/\s/g, ' '), dateTime);
		assert.equal(localization.formatDate(from), dateTime.split(' ')[0]);
		assert.equal(localization.formatDateDiff(from, to).replace(/\s/g, ' '), difference);
		assert.equal(localization.formatDateDiff(to, from).replace(/\s/g, ' '), difference);
		assert.equal(localization.formatRelativeTime(new Date(Date.now() - 2 * 24 * 60 * 60 * 1000)).replace(/\s/g, ' '), relative);
	});
}

test('Time differences use the largest unit that fits', async () => {
	const { formatDateDiff, formatRelativeTime } = await loadLocalization('en-US');
	const minute = 60 * 1000;
	const hour = 60 * minute;
	const day = 24 * hour;
	const diff = ms => formatDateDiff(new Date(0), new Date(ms));

	assert.equal(diff(10 * 1000), '10 seconds');
	assert.equal(diff(50 * 1000), '1 minute');
	assert.equal(diff(40 * minute), '40 minutes');
	assert.equal(diff(50 * minute), '1 hour');
	assert.equal(diff(23 * hour), '1 day');
	assert.equal(diff(25 * day), '25 days');
	assert.equal(diff(26 * day), '1 month');
	assert.equal(diff(300 * day), '10 months');
	assert.equal(diff(330 * day), '1 year');
	assert.equal(diff(365 * 3 * day), '3 years');
	assert.equal(formatRelativeTime(new Date()), 'now');
	assert.equal(formatRelativeTime(new Date(Date.now() + 2 * day)), 'in 2 days');
});

test('Dates in filters are read in the local time zone', async () => {
	const { parseLocalDate } = await loadLocalization('en-US');
	assert.equal(parseLocalDate('2024-01-02').getTime(), new Date(2024, 0, 2).getTime());
	assert.equal(parseLocalDate('2024-1-2').getTime(), new Date(2024, 0, 2).getTime());
	assert.equal(parseLocalDate('2024-01-02 15:04').getTime(), new Date(2024, 0, 2, 15, 4).getTime());
	assert.equal(Number.isNaN(parseLocalDate('invalid').getTime()), true);
});

test('Invalid dates do not throw', async () => {
	const { formatDate, formatDateTime, formatDateDiff, formatRelativeTime } = await loadLocalization('en-US');
	for (const format of [formatDate, formatDateTime, formatDateDiff, formatRelativeTime]) {
		assert.equal(format(new Date(NaN)), 'Invalid Date');
	}
});
