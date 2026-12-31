import assert from 'node:assert/strict';
import test from 'node:test';
import { ESLint } from 'eslint';

const eslint = new ESLint();

async function lint(source, filePath = 'lib/utils/lintFixture.ts') {
	const [result] = await eslint.lintText(source, { filePath });
	return result.messages;
}

test('ESLint ignores generated code and dependencies', async () => {
	assert.equal(await eslint.isPathIgnored('dist/chrome/foreground.entry.js'), true);
	assert.equal(await eslint.isPathIgnored('node_modules/example/index.js'), true);
});

test('ESLint covers JavaScript tooling extensions as modules', async () => {
	const configs = await Promise.all(['build.js', 'eslint.config.js']
		.map(file => eslint.calculateConfigForFile(file)));
	for (const config of configs) {
		assert.equal(config.languageOptions.sourceType, 'module');
		assert.equal(config.rules['no-undef'][0], 2);
	}
});

test('ESLint parses TypeScript types, casts, optional chaining and import attributes', async () => {
	const messages = await lint([
		'import packageInfo from \'../../package.json\' with { type: \'json\' };',
		'',
		'export type Fixture = { readonly value?: string | null, keys: keyof { a: 1 }, items: ReadonlyArray<Iterable<unknown>> };',
		'export function isString(value: unknown): value is string { return typeof value === \'string\'; }',
		'export function first<T extends { readonly length: number }>(value: T): T { return value; }',
		'export const fixture = (packageInfo.version as string)?.trim();',
		'',
	].join('\n'));

	assert.deepEqual(messages, []);
});

test('ESLint reports undefined values but not library types', async () => {
	const messages = await lint('export const fixture: Iterable<IntersectionObserverInit> = undefinedValue;\n');

	assert.deepEqual(messages.filter(message => message.ruleId === 'no-undef').map(message => message.message), ['\'undefinedValue\' is not defined.']);
});

const restrictedMessages = messages => messages.filter(message => message.ruleId === 'no-restricted-syntax').map(message => message.message);

test('ESLint only reports parameters and `this` that a function body leaves unused', async () => {
	const unused = async source => (await lint(source)).map(message => `${message.ruleId}: ${message.message}`);

	assert.deepEqual(await unused('export type Callback = (value: string) => void;\n'), []);
	assert.deepEqual(await unused('export function fixture(this: Element) { return 1; }\n'), []);
	assert.deepEqual(await unused('export function fixture(value: string) { return 1; }\n'), ['no-unused-vars: \'value\' is defined but never used.']);
});

test('ESLint enforces type conventions', async () => {
	assert.deepEqual(restrictedMessages(await lint('export type Fixture = Boolean | Number | String;\n')),
		Array(3).fill('Use the primitive type (`boolean`, `number`, `string`) instead of its constructor type.'));
	assert.deepEqual(restrictedMessages(await lint('export type Fixture = Function | Object;\n')),
		Array(2).fill('Unexpected weak type; use a specific function or object type.'));
	assert.deepEqual(restrictedMessages(await lint('type fixture = string;\ninterface FIXTURE { value: string }\nexport type Fixture = fixture | FIXTURE;\n')),
		Array(2).fill('Type names must be PascalCase.'));
	assert.deepEqual(restrictedMessages(await lint('import { type Fixture } from \'./lintFixture\';\nexport type Value = Fixture;\n')),
		['Import types with an `import type { ... }` declaration.']);
	assert.deepEqual(restrictedMessages(await lint('import type { Fixture } from \'./lintFixture\';\nexport type Value = Fixture;\n')), []);
});

test('ESLint limits WebExtension globals to the environment layer', async () => {
	const source = 'export const fixture = chrome.runtime;\n';
	const environment = await lint(source, 'lib/environment/background/lintFixture.ts');
	const utility = await lint(source);

	assert.equal(environment.some(message => message.ruleId === 'no-undef'), false);
	assert.equal(utility.some(message => message.ruleId === 'no-undef'), true);
});

test('ESLint continues enforcing import layer boundaries', async () => {
	const violates = async (source, filePath) => (await lint(`import '${source}';\n`, filePath))
		.some(message => message.ruleId === 'local/import-layers');

	assert.equal(await violates('../modules/nightMode', 'lib/utils/lintFixture.ts'), true);
	assert.equal(await violates('../../core/module', 'lib/environment/foreground/lintFixture.ts'), true);
	assert.equal(await violates('../../modules', 'lib/core/options/lintFixture.ts'), true);
	// `lib/core/modules` is part of the core layer
	assert.equal(await violates('../modules', 'lib/core/options/lintFixture.ts'), false);
	assert.equal(await violates('../core/module', 'lib/modules/lintFixture.ts'), false);
});

test('ESLint keeps the previous unused catch parameter policy', async () => {
	const messages = await lint('try {\n\tJSON.parse(\'invalid\');\n} catch (error) {\n\tconsole.log(\'invalid JSON\');\n}\n');

	assert.equal(messages.some(message => message.ruleId === 'no-unused-vars'), false);
});
