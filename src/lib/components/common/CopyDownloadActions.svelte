<script lang="ts">
	import { toastStore } from '$lib/stores/toast';

	interface Props {
		/** Plain text content for clipboard copy */
		text: string;
		/** HTML content for PDF download */
		html: string;
		/** Title used in the PDF header */
		title?: string;
		/** Icon size in pixels */
		size?: number;
	}

	let { text, html, title = 'Document', size = 16 }: Props = $props();

	let copySuccess = $state(false);

	const copyToClipboard = async () => {
		if (!text) return;
		try {
			await navigator.clipboard.writeText(text);
			copySuccess = true;
			toastStore.addToast({ variant: 'success', title: 'Copied to clipboard' });
			setTimeout(() => { copySuccess = false; }, 2000);
		} catch {
			toastStore.addToast({ variant: 'error', title: 'Failed to copy' });
		}
	};

	const downloadAsPdf = () => {
		if (!html) return;
		const iframe = document.createElement('iframe');
		iframe.style.position = 'fixed';
		iframe.style.left = '-9999px';
		iframe.style.top = '-9999px';
		iframe.style.width = '0';
		iframe.style.height = '0';
		document.body.appendChild(iframe);

		const doc = iframe.contentDocument ?? iframe.contentWindow?.document;
		if (!doc) {
			document.body.removeChild(iframe);
			toastStore.addToast({ variant: 'error', title: 'Failed to generate PDF' });
			return;
		}

		doc.open();
		doc.write(`<!DOCTYPE html>
<html><head>
<title>${title}</title>
<style>
  body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
         max-width: 800px; margin: 2rem auto; padding: 0 1rem; color: #1a1a1a; font-size: 14px; line-height: 1.6; }
  h1, h2, h3 { margin-top: 1.5em; }
  pre { background: #f4f4f5; padding: 0.75rem; border-radius: 6px; overflow-x: auto; font-size: 13px; }
  code { font-size: 13px; }
  .watermark { position: fixed; top: 50%; left: 50%; transform: translate(-50%, -50%) rotate(-45deg);
    font-size: 7.5rem; font-weight: 700; color: rgba(0,0,0,0.06); pointer-events: none;
    white-space: nowrap; z-index: 9999; letter-spacing: 0.05em;
    font-family: 'Georgia', 'Times New Roman', serif; }
  @media print { body { margin: 0; } .watermark { color: rgba(0,0,0,0.06); } }
</style>
</head><body>
<div class="watermark">desiAgent</div>
<h1 style="font-size:16px;margin-bottom:0.25rem;">${title}</h1>
<hr style="margin-bottom:1.5rem;">
${html}
</body></html>`);
		doc.close();

		iframe.contentWindow?.addEventListener('afterprint', () => {
			document.body.removeChild(iframe);
		});

		setTimeout(() => {
			iframe.contentWindow?.print();
			setTimeout(() => {
				if (iframe.parentNode) document.body.removeChild(iframe);
			}, 60000);
		}, 250);
	};
</script>

<div class="flex items-center gap-1">
	<button
		onclick={copyToClipboard}
		class="rounded p-1 transition-colors"
		style="color: var(--color-text-secondary);"
		title="Copy to clipboard"
	>
		{#if copySuccess}
			<svg xmlns="http://www.w3.org/2000/svg" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
				<polyline points="20 6 9 17 4 12" />
			</svg>
		{:else}
			<svg xmlns="http://www.w3.org/2000/svg" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
				<rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
				<path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1" />
			</svg>
		{/if}
	</button>
	<button
		onclick={downloadAsPdf}
		class="rounded p-1 transition-colors"
		style="color: var(--color-text-secondary);"
		title="Download as PDF"
	>
		<svg xmlns="http://www.w3.org/2000/svg" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
			<path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4" />
			<polyline points="7 10 12 15 17 10" />
			<line x1="12" y1="15" x2="12" y2="3" />
		</svg>
	</button>
</div>
