<script lang="ts">
	import { page } from '$app/state';
	import Button from '$lib/components/Button.svelte';
</script>

<svelte:head>
	<title>Page not found</title>
</svelte:head>

<div class="flex min-h-[calc(100vh-8rem)] flex-col items-center justify-center px-6 text-center">
	<div style="color: var(--color-text-secondary);" class="mb-6">
		<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1" stroke-linecap="round" stroke-linejoin="round">
			<circle cx="12" cy="12" r="10" />
			<path d="M16 16s-1.5-2-4-2-4 2-4 2" />
			<line x1="9" y1="9" x2="9.01" y2="9" />
			<line x1="15" y1="9" x2="15.01" y2="9" />
		</svg>
	</div>

	<p class="mb-2 text-7xl font-extrabold" style="color: var(--color-primary);">
		{page.status}
	</p>

	<h1 class="mb-4 text-2xl font-bold" style="color: var(--color-text);">
		Page not found
	</h1>

	<p class="mb-8 max-w-md text-lg" style="color: var(--color-text-secondary);">
		{page.error?.message || "The page you're looking for doesn't exist or has been moved."}
	</p>

	<Button href="/plans" size="lg">
		Return Home
	</Button>
</div>
