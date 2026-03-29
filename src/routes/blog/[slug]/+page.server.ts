import { error } from '@sveltejs/kit';
import path from 'node:path';
import { stat, readFile } from 'node:fs/promises';
import matter from 'gray-matter';
import { Marked } from 'marked';
import { highlightCode } from '$lib/server/highlight';
import type { PageServerLoad } from './$types';

interface CachedPost {
	mtime: number;
	result: { title: string; date: string; author: string; excerpt: string; readTime: string; html: string; markdown: string };
}

const postCache = new Map<string, CachedPost>();

const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/i;

export const load: PageServerLoad = async ({ params }) => {
	const { slug } = params;

	if (!slugPattern.test(slug)) {
		error(400, 'Invalid slug');
	}

	const blogDir = path.resolve('static/blog');
	const filePath = path.join(blogDir, `${slug}.md`);
	const resolved = path.resolve(filePath);
	if (!resolved.startsWith(blogDir + path.sep)) {
		error(400, 'Invalid slug');
	}

	try {
		const fileStat = await stat(filePath);
		const cached = postCache.get(slug);
		if (cached && cached.mtime === fileStat.mtimeMs) {
			return cached.result;
		}

		const raw = await readFile(filePath, 'utf-8');
		const { data, content } = matter(raw);

		const marked = new Marked();
		const codeBlocks: Array<{ placeholder: string; lang: string; code: string }> = [];

		marked.use({
			renderer: {
				code({ text, lang }) {
					const language = lang || 'text';
					if (language === 'mermaid') {
						const encoded = Buffer.from(text).toString('base64');
						return `<div class="mermaid-diagram-placeholder" data-mermaid-code="${encoded}"></div>`;
					}
					const id = `__CODE_BLOCK_${codeBlocks.length}__`;
					codeBlocks.push({ placeholder: id, lang: language, code: text });
					return id;
				}
			}
		});

		let html = await marked.parse(content);

		const mathBlocks: Array<{ placeholder: string; raw: string }> = [];
		const blockMathRegex = /\$\$([^$]+?)\$\$/g;
		let mathMatch;
		while ((mathMatch = blockMathRegex.exec(html)) !== null) {
			const id = `__MATH_BLOCK_${mathBlocks.length}__`;
			mathBlocks.push({ placeholder: id, raw: mathMatch[1].trim() });
			html = html.slice(0, mathMatch.index) + id + html.slice(mathMatch.index + mathMatch[0].length);
			blockMathRegex.lastIndex = mathMatch.index + id.length;
		}

		const inlineMaths: Array<{ placeholder: string; raw: string }> = [];
		// Keep inline math constrained to a single line and avoid common currency cases like $1.5M.
		const inlineMathRegex = /\$(?![\d\s$])([^\n$]*?\S)\$(?!\d)/g;
		while ((mathMatch = inlineMathRegex.exec(html)) !== null) {
			if (mathMatch.index > 0 && html[mathMatch.index - 1] === '\\') {
				continue;
			}

			const rawMath = mathMatch[1].trim();
			if (rawMath.includes('<') || rawMath.includes('>')) {
				continue;
			}

			const id = `__MATH_INLINE_${inlineMaths.length}__`;
			inlineMaths.push({ placeholder: id, raw: rawMath });
			html = html.slice(0, mathMatch.index) + id + html.slice(mathMatch.index + mathMatch[0].length);
			inlineMathRegex.lastIndex = mathMatch.index + id.length;
		}

		const highlightedResults = await Promise.all(
			codeBlocks.map((block) => highlightCode(block.code, block.lang))
		);

		for (let i = 0; i < codeBlocks.length; i++) {
			const block = codeBlocks[i];
			const highlighted = highlightedResults[i];
			const escapedLang = block.lang.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

			const wrapper = `<div class="code-block-wrapper group relative my-4 overflow-hidden rounded-lg" style="background-color: var(--color-bg-secondary); border: 1px solid var(--color-border);">
			<div class="flex items-center justify-between px-4 py-2 text-xs font-mono" style="border-bottom: 1px solid var(--color-border); color: var(--color-text-secondary);">
				<span>${escapedLang.toUpperCase()}</span>
				<button class="copy-btn rounded px-2 py-1 text-xs transition-colors duration-150 hover:opacity-80" style="color: var(--color-text-secondary);" data-code="${encodeURIComponent(block.code).replace(/'/g, '%27')}" aria-label="Copy code">Copy</button>
			</div>
			<div class="overflow-x-auto p-4 text-sm">${highlighted}</div>
		</div>`;
			html = html.replace(block.placeholder, wrapper);
		}

		for (const mb of mathBlocks) {
			const encoded = encodeURIComponent(mb.raw);
			const wrapper = `<div class="math-block" data-math="${encoded}"></div>`;
			html = html.replace(mb.placeholder, wrapper);
		}

		for (const mi of inlineMaths) {
			const encoded = encodeURIComponent(mi.raw);
			const wrapper = `<span class="math-inline" data-math="${encoded}"></span>`;
			html = html.replace(mi.placeholder, wrapper);
		}

		const result = {
			title: data.title as string,
			date: data.date as string,
			author: data.author as string,
			excerpt: data.excerpt as string,
			readTime: data.readTime as string,
			html,
			markdown: content
		};

		postCache.set(slug, { mtime: fileStat.mtimeMs, result });

		return result;
	} catch (err) {
		if ((err as NodeJS.ErrnoException).code === 'ENOENT') {
			error(404, 'Blog post not found');
		}
		throw err;
	}
};
