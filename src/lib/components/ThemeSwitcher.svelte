<script lang="ts">
	import { browser } from '$app/environment';

	type Theme = 'light' | 'dark';

	let theme = $state<Theme>('light');

	function getSystemPreference(): Theme {
		if (browser && window.matchMedia('(prefers-color-scheme: dark)').matches) {
			return 'dark';
		}
		return 'light';
	}

	function getInitialTheme(): Theme {
		if (browser) {
			const stored = localStorage.getItem('theme');
			if (stored === 'dark' || stored === 'light') return stored;
			return getSystemPreference();
		}
		return 'light';
	}

	function applyTheme(t: Theme) {
		if (!browser) return;
		document.documentElement.classList.toggle('dark', t === 'dark');
		localStorage.setItem('theme', t);
	}

	function toggle() {
		theme = theme === 'dark' ? 'light' : 'dark';
	}

	$effect(() => {
		applyTheme(theme);
	});

	if (browser) {
		theme = getInitialTheme();
	}
</script>

<button
	onclick={toggle}
	aria-label="Toggle theme"
	class="relative inline-flex h-9 w-9 items-center justify-center rounded-lg
		text-[var(--color-text-secondary)] transition-colors duration-300
		hover:bg-[var(--color-bg-secondary)] hover:text-[var(--color-text)]
		focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-primary)]"
>
	{#if theme === 'dark'}
		<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
			<circle cx="12" cy="12" r="5" />
			<line x1="12" y1="1" x2="12" y2="3" />
			<line x1="12" y1="21" x2="12" y2="23" />
			<line x1="4.22" y1="4.22" x2="5.64" y2="5.64" />
			<line x1="18.36" y1="18.36" x2="19.78" y2="19.78" />
			<line x1="1" y1="12" x2="3" y2="12" />
			<line x1="21" y1="12" x2="23" y2="12" />
			<line x1="4.22" y1="19.78" x2="5.64" y2="18.36" />
			<line x1="18.36" y1="5.64" x2="19.78" y2="4.22" />
		</svg>
	{:else}
		<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
			<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
		</svg>
	{/if}
</button>
