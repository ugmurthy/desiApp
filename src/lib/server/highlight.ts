import { createHighlighter, type Highlighter } from 'shiki';

let highlighterPromise: Promise<Highlighter> | null = null;

const SUPPORTED_LANGS = ['javascript', 'typescript', 'python', 'bash', 'json', 'yaml', 'markdown', 'html', 'css', 'shell', 'js', 'ts', 'md', 'sh'] as const;

function getHighlighter(): Promise<Highlighter> {
	if (!highlighterPromise) {
		highlighterPromise = createHighlighter({
			themes: ['github-dark', 'github-light'],
			langs: [...SUPPORTED_LANGS]
		});
	}
	return highlighterPromise;
}

export async function highlightCode(code: string, lang: string): Promise<string> {
	const highlighter = await getHighlighter();
	const loadedLangs = highlighter.getLoadedLanguages();
	const resolvedLang = loadedLangs.includes(lang) ? lang : 'text';

	return highlighter.codeToHtml(code, {
		lang: resolvedLang,
		themes: {
			light: 'github-light',
			dark: 'github-dark'
		},
		defaultColor: false
	});
}
