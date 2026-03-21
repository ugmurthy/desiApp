<script lang="ts">
	import { onMount, mount } from 'svelte';
	import MermaidDiagram from '$lib/components/common/MermaidDiagram.svelte';
	import { CopyDownloadActions } from '$lib/components';

	let { data } = $props();

	const formattedDate = $derived(
		new Date(data.date).toLocaleDateString('en-US', {
			year: 'numeric',
			month: 'long',
			day: 'numeric'
		})
	);

	let articleEl: HTMLElement | undefined = $state();

	onMount(async () => {
		if (!articleEl) return;

		const placeholders = articleEl.querySelectorAll('.mermaid-diagram-placeholder');
		for (const el of placeholders) {
			const encoded = el.getAttribute('data-mermaid-code');
			if (!encoded) continue;
			const code = atob(encoded);
			el.innerHTML = '';
			mount(MermaidDiagram, { target: el as HTMLElement, props: { code } });
		}

		const mathEls = articleEl.querySelectorAll<HTMLElement>('.math-inline, .math-block');
		if (mathEls.length === 0) return;

		const katex = (await import('katex')).default;

		const linkId = 'katex-css';
		if (!document.getElementById(linkId)) {
			const link = document.createElement('link');
			link.id = linkId;
			link.rel = 'stylesheet';
			link.href = 'https://cdn.jsdelivr.net/npm/katex@0.16.28/dist/katex.min.css';
			document.head.appendChild(link);
		}

		for (const el of mathEls) {
			const raw = el.getAttribute('data-math');
			if (!raw) continue;
			const math = decodeURIComponent(raw);
			const isBlock = el.classList.contains('math-block');
			try {
				katex.render(math, el, {
					displayMode: isBlock,
					throwOnError: false,
					output: 'htmlAndMathml'
				});
			} catch {
				el.textContent = math;
			}
		}

		const copyButtons = articleEl.querySelectorAll<HTMLButtonElement>('.copy-btn[data-code]');
		for (const btn of copyButtons) {
			btn.addEventListener('click', () => {
				const encoded = btn.getAttribute('data-code');
				if (!encoded) return;
				const code = decodeURIComponent(encoded);
				const blob = new Blob([code], { type: 'text/plain' });
				const item = new ClipboardItem({ 'text/plain': blob });
				navigator.clipboard.write([item]).then(() => {
					btn.textContent = 'Copied!';
					setTimeout(() => { btn.textContent = 'Copy'; }, 2000);
				}).catch(() => {
					navigator.clipboard.writeText(code).then(() => {
						btn.textContent = 'Copied!';
						setTimeout(() => { btn.textContent = 'Copy'; }, 2000);
					}).catch(() => {
						const textarea = document.createElement('textarea');
						textarea.value = code;
						textarea.setAttribute('readonly', '');
						textarea.style.position = 'fixed';
						textarea.style.left = '-9999px';
						textarea.style.fontSize = '16px';
						document.body.appendChild(textarea);
						const range = document.createRange();
						range.selectNodeContents(textarea);
						const sel = window.getSelection();
						sel?.removeAllRanges();
						sel?.addRange(range);
						textarea.setSelectionRange(0, code.length);
						document.execCommand('copy');
						document.body.removeChild(textarea);
						btn.textContent = 'Copied!';
						setTimeout(() => { btn.textContent = 'Copy'; }, 2000);
					});
				});
			});
		}
	});
</script>

<svelte:head>
	<title>{data.title}</title>
	<meta name="description" content={data.excerpt} />
</svelte:head>

<article bind:this={articleEl} class="mx-auto max-w-3xl px-4 py-12 sm:px-6 sm:py-16">
	<a
		href="/blog"
		class="mb-8 inline-flex items-center gap-2 text-sm font-medium transition-opacity hover:opacity-80"
		style="color: var(--color-primary);"
	>
		<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
			<path d="M19 12H5" /><polyline points="12 19 5 12 12 5" />
		</svg>
		Back to Blog
	</a>

        <header class="mb-10 sm:mb-12">
                <h1 class="text-3xl font-extrabold leading-tight sm:text-4xl md:text-5xl" style="color: var(--color-text);">
                        {data.title}
                </h1>
                <div class="mt-4 flex flex-wrap items-center gap-3 text-sm" style="color: var(--color-text-secondary);">
                	<span>{data.author}</span>
                	<span>&middot;</span>
                	<time datetime={data.date}>{formattedDate}</time>
                	<span>&middot;</span>
                	<span>{data.readTime} min read</span>
                	<span>&middot;</span>
                	<CopyDownloadActions text={data.markdown} html={data.html} title={data.title} />
                </div>
                </header>

	<div class="prose dark:prose-invert max-w-none" style="color: var(--color-text);">
		{@html data.html}
	</div>
</article>
