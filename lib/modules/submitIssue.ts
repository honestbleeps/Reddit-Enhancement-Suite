import $ from 'jquery';
import { once } from '../utils/functional';
import * as Metadata from '../core/metadata';
import { Module } from '../core/module';
import { BrowserDetect, regexes, string } from '../utils';
import { createGuider } from '../utils/guider';
import type { Guider } from '../utils/guider';
import { ajax } from '../environment';
import type { RedditWikiPage } from '../types/reddit';
import * as NightMode from './nightMode';
import * as SettingsNavigation from './settingsNavigation';

export const module: Module<any> = new Module('submitIssue');

module.moduleName = 'submitIssueName';
module.category = 'aboutCategory';
module.alwaysEnabled = true;
module.sort = -7;
module.description = 'submitIssueDesc';
module.include = ['submit'];

const subreddits = ['enhancement', 'resissues'];
const subredditsForDiagnostics = ['beta', 'help', 'resbetatesting'];

module.go = () => {
	checkIfSubmitting();
};

type WikiLink = { [key: string]: string };

type SubmitWizardTemplateData = {
	foolin: boolean,
	settings: string,
	bugs: Array<WikiLink>,
	requests: Array<WikiLink>,
};

const submitWizardTemplate = ({ foolin, settings, bugs, requests }: SubmitWizardTemplateData) => string.html`
	<div>
		${foolin && string._html`
			<h2>Enjoy April Fool's</h2>
			<p>RES can't turn off any of Reddit's shenanigans. However, <a href="/r/Enhancement/wiki/faq/srstyle" target="_blank" rel="noopener noreferer">you can turn off subreddit styles</a>.</p>
		`}

		<h2>Something is broken in RES. How do I fix it?</h2>

		<p>Take a minute to read through other posts. Someone might have already posted a solution.</p>

		<ol id="RESKnownBugs">
			${bugs.map(({ url, title }) => string._html`
				<li>
					<a target="_blank" rel="noopener noreferer" href="${url}">${title}</a>
				</li>
			`)}
		</ol>

		<p><a href="/r/RESissues/submit/" class="blueButton">Ask how to fix RES</a></p>

		<p>Please write some text about:</p>
		<dl>

			<dt>What makes this happen?</dt>
			<dd>
				clicking a button, opening an image preview, ...
			</dd>


			<dt>Where does this happen?</dt>
			<dd>
				in a particular subreddit, on comments pages, on frontpage (reddit.com), on /r/all, ...
			</dd>

			<dt>Screenshot/video of problem</dt>
			<dd>
				<a href="https://www.take-a-screenshot.org/" target="_blank" rel="noreferer noopener">Take a screenshot</a>, <a href="https://imgur.com/upload">upload it</a>, and copy-paste the link here.
			</dd>
		</dl>


		<h2>How do I customize or use RES features?</h2>
		<p>If you want to disable certain features of RES, try searching in <a href="${settings}">RES settings</a>, your account's <a href="/prefs">reddit preferences</a>, or <a href="/r/Enhancement/search?q=restrict_sr=on">posts in r/Enhancement</a>.</p>

		<p><a href="/r/Enhancement/submit/" class="blueButton">Get guidance on using RES</a></p>


		<h2>I have a suggestion.</h2>

		<p>Look for similar ideas before posting:</p>
		<ol id="RESKnownFeatureRequests">
			${requests.map(({ url, title }) => string._html`
				<li>
					<a target="_blank" rel="noopener noreferer" href="${url}">${title}</a>
				</li>
			`)}
		</ol>
		<p><a href="/r/Enhancement/submit/" class="blueButton">Post a request</a></p>


		<h2>I found a security issue.</h2>
		<p>Please report security issues privately via GitHub security advisories.</p>
		<p><a target="_blank" rel="noopener noreferer" href="https://github.com/honestbleeps/Reddit-Enhancement-Suite/security/advisories" class="blueButton">Report a security issue</a></p>
	</div>
`;

const submitIssueDefaultBody = `
*What's up?*
???


*Where does it happen?*
???


*Screenshots or mock-ups*
???


*What browser extensions are installed?*
???
`.trim();

export const diagnostics: () => string = once(() => `

- Night mode: ${String(NightMode.nightModeActive())}
- RES Version: ${Metadata.version}
- Browser: ${BrowserDetect.browser}
- Browser Version: ${BrowserDetect.version}
- Cookies Enabled: ${String(navigator.cookieEnabled)}
- Reddit beta: ${String($('.beta-hint').length > 0)}

`);

function checkIfSubmitting() {
	const subredditInput: HTMLInputElement | null | undefined = (document.getElementById('sr-autocomplete') as any);
	const selfText: HTMLTextAreaElement | null | undefined = (document.querySelector('.usertext-edit textarea') as any);

	if (subredditInput) {
		function check() {
			const subreddit = subredditInput!.value;

			if (subreddits.includes(subreddit.toLowerCase())) {
				showWizard();
				injectTemplate(selfText);
			} else {
				if (guider) guider.hide();
				// User can be smart about clearing the template on their own
			}
		}

		check();

		subredditInput.addEventListener('change', e => {
			if ((e as any).res) return;
			check();
		});

		// don't delegate, reddit cancels bubbling
		// wait a moment, reddit loads some metadata
		// really this should be a MutationObserver on subredditInput
		$('#suggested-reddits .sr-suggestion').on('click', () => setTimeout(check, 500));
	}

	if (selfText && subredditInput) {
		$(selfText).add(subredditInput).on('blur', () => {
			const subreddit = subredditInput.value;
			if ([...subreddits, ...subredditsForDiagnostics].includes(subreddit.toLowerCase())) {
				const diagnosticsStripped = diagnostics().replace(/\s/g, '');
				const selfTextStripped = selfText.value.replace(/\s/g, '');
				if (!selfTextStripped.includes(diagnosticsStripped)) {
					selfText.value += diagnostics();
					$(selfText).trigger('input');
				}
			} else {
				selfText.value = selfText.value.replace(diagnostics(), '');
				$(selfText).trigger('input');
			}
		});
	}
}


function updateSubreddit(subreddit: string) {
	const input: HTMLInputElement = (document.querySelector('#sr-autocomplete') as any);
	input.value = subreddit;
	const e = new Event('change');
	(e as any).res = true;
	input.dispatchEvent(e);
}

function injectTemplate(selfText?: HTMLTextAreaElement | null) {
	if (selfText && !selfText.value) {
		selfText.value = submitIssueDefaultBody;
	}
}

async function wizard() {
	const [bugs, requests] = await Promise.all([
		fetchLinks('/r/Enhancement/wiki/knownbugs.json'),
		fetchLinks('/r/Enhancement/wiki/knownrequests.json'),
	]);

	return submitWizardTemplate({
		foolin: foolin(),
		bugs,
		requests,
		settings: SettingsNavigation.makeUrlHash(),
	});
}

let guider: Guider | null | undefined;

async function showWizard() {
	if (guider) {
		guider.show();
		return;
	}

	const content = await wizard();

	const footer = string.html`
		<footer>
			<small>
				<a href="/r/RESissues/wiki/knownissues">known issues</a>
				|  <a href="/r/RESissues/wiki/postanissue">troubleshooting</a>
			</small>
		</footer>
	`;

	guider = createGuider({
		id: 'RESSubmitWizard',
		attachTo: document.querySelector<HTMLElement>('.submit .usertext'),
		position: 'right',
		title: 'What are you posting about?',
		content,
		buttons: [{ name: 'Close' }],
		footer,
	});
	guider.show();

	$(document.body).on('click', '#RESSubmitWizard a[href$="/submit/"]', (e: JQuery.TriggeredEvent) => {
		const match = (e.currentTarget as any).pathname.match(regexes.submit);
		if (!match) return;
		updateSubreddit(match[1]);
		e.preventDefault();
	});
}

async function fetchLinks(url: string): Promise<Array<WikiLink>> {
	try {
		const { data } = (await ajax({ url, type: 'json' }) as RedditWikiPage);
		return parseObjectList(data && data.content_md);
	} catch (e) {
		return [];
	}
}

function parseObjectList(text?: string | null): Array<WikiLink> {
	if (!text) {
		return [];
	}

	const items = text.split(/\s*-{3,}\s*/).filter(x => x.match(/[^\s\n]/));

	return items.map(dictText => {
		const item: WikiLink = {};
		const dictMapping = dictText.replace(/\r/g, '').split('\n');

		for (const rawLine of dictMapping) {
			const line = rawLine.trim().split(':');
			if (line.length > 0) {
				const key = line.shift();
				if (key) {
					item[key] = line.join(':');
				}
			}
		}

		return item;
	});
}

function foolin(): boolean {
	const now = new Date();
	return (
		(now.getMonth() === 2 && now.getDate() > 30) ||
		(now.getMonth() === 3 && now.getDate() <= 2)
	);
}
