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
				builder.onLoad({ filter: /[/\\]localization\.js$/ }, async ({ path }) => ({
					contents: flowRemoveTypes(await readFile(path, 'utf8')).toString(),
				}));
			},
		}],
	});
	return vm.runInNewContext(`${outputFiles[0].text}\nmodule.exports;`, { module: { exports: {} } });
}

for (const [locale, selectedLocale, date, time, difference] of [
	['en-US', 'en', '01/02/2024', '3:04:05 PM', '2 days'],
	['de-DE', 'de', '02.01.2024', '15:04:05', '2 Tage'],
	['el-GR', 'el', '02/01/2024', '3:04:05 PM', '2 μέρες'],
	['es-ES', 'es', '02/01/2024', '15:04:05', '2 días'],
	['he-IL', 'he', '02/01/2024', '15:04:05', 'יומיים'],
	['it-IT', 'it', '02/01/2024', '15:04:05', '2 giorni'],
	['nl-NL', 'nl', '02-01-2024', '15:04:05', '2 dagen'],
	['pl-PL', 'pl', '02.01.2024', '15:04:05', '2 dni'],
	['pt-PT', 'pt', '02/01/2024', '15:04:05', '2 dias'],
	// Preserve the existing Portuguese fallback for Brazilian Portuguese.
	['pt-BR', 'pt', '02/01/2024', '15:04:05', '2 dias'],
	['fr-FR', 'en', '01/02/2024', '3:04:05 PM', '2 days'],
]) {
	test(`Date formatting and relative-time plugins preserve ${locale} behavior`, async () => {
		const localization = await loadLocalization(locale);
		const from = new Date(2024, 0, 2, 15, 4, 5);
		const to = new Date(2024, 0, 4, 15, 4, 5);

		assert.equal(localization.dayjs(from).locale(), selectedLocale);
		assert.equal(localization.formatDate(from), date);
		assert.equal(localization.formatDateTime(from), `${date} ${time}`);
		assert.equal(localization.formatDateDiff(from, to), difference);
		assert.equal(localization.formatDateDiff(to, from), difference);
		assert.equal(localization.dayjs().isValid(), true);
		assert.doesNotMatch(localization.formatDate(), /L/);
		assert.doesNotMatch(localization.formatDateTime(), /L/);
	});
}

test('Relative times retain suffixes and default to the current time', async () => {
	const { dayjs, formatDateDiff, formatRelativeTime } = await loadLocalization('en-US');
	const past = dayjs().subtract(2, 'day').toDate();
	const future = dayjs().add(2, 'day').toDate();

	assert.equal(formatDateDiff(past), '2 days');
	assert.equal(formatRelativeTime(past), '2 days ago');
	assert.equal(formatRelativeTime(future), 'in 2 days');
});

test('Italian relative times use the corrected upstream spelling', async () => {
	const { formatDateDiff, dayjs } = await loadLocalization('it-IT');
	const from = new Date(2024, 0, 2, 15, 4, 5);
	const to = new Date(2024, 0, 2, 16, 4, 5);

	assert.equal(formatDateDiff(from, to), 'un\'ora');
	assert.equal(dayjs(from).from(to), 'un\'ora fa');
	assert.equal(dayjs(to).from(from), 'tra un\'ora');
});

test('Date filter inputs retain parsing and comparison behavior', async () => {
	const { dayjs } = await loadLocalization('en-US');
	const date = dayjs('2024-01-02');

	assert.equal(date.format('YYYY-MM-DD'), '2024-01-02');
	assert.equal(date.isBefore(dayjs('2024-01-03')), true);
	assert.equal(date.isBefore(dayjs('2024-01-01')), false);
	assert.equal(date.isBefore(date), false);
	assert.equal(dayjs('invalid').isValid(), false);
});
