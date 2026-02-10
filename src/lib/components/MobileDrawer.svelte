<script lang="ts">
	import { browser } from '$app/environment';
	import { enhance } from '$app/forms';
	import { page } from '$app/state';
	import ThemeSwitcher from './ThemeSwitcher.svelte';

	interface Props {
		open: boolean;
		links: Array<{ href: string; label: string }>;
		user: { name: string } | null;
	}

	let { open = $bindable(), links, user = null }: Props = $props();

	let drawerEl: HTMLElement | undefined = $state();

	function close() {
		open = false;
	}

	function isActive(href: string): boolean {
		if (href === '/') return page.url.pathname === '/';
		return page.url.pathname.startsWith(href);
	}

	function handleKeydown(e: KeyboardEvent) {
		if (e.key === 'Escape') close();

		if (e.key === 'Tab' && drawerEl) {
			const focusable = drawerEl.querySelectorAll<HTMLElement>(
				'a[href], button, [tabindex]:not([tabindex="-1"])'
			);
			if (focusable.length === 0) return;
			const first = focusable[0];
			const last = focusable[focusable.length - 1];
			if (e.shiftKey && document.activeElement === first) {
				e.preventDefault();
				last.focus();
			} else if (!e.shiftKey && document.activeElement === last) {
				e.preventDefault();
				first.focus();
			}
		}
	}

	$effect(() => {
		if (!browser) return;
		if (open) {
			document.body.style.overflow = 'hidden';
			requestAnimationFrame(() => {
				const closeBtn = drawerEl?.querySelector<HTMLElement>('button');
				closeBtn?.focus();
			});
		} else {
			document.body.style.overflow = '';
		}
	});
</script>

{#if open}
	<!-- svelte-ignore a11y_no_static_element_interactions -->
	<div
		class="fixed inset-0 z-[60]"
		onkeydown={handleKeydown}
	>
		<button
			class="absolute inset-0 bg-slate-900/50 transition-opacity duration-300"
			aria-label="Close menu"
			onclick={close}
			tabindex="-1"
		></button>

		<div
			bind:this={drawerEl}
			class="absolute top-0 right-0 bottom-0 w-72 animate-slide-in border-l"
			style="background-color: var(--color-bg); border-color: var(--color-border);"
			role="dialog"
			aria-modal="true"
			aria-label="Navigation menu"
		>
                        <div class="flex h-14 items-center justify-between px-4">
				<span class="text-lg font-bold" style="color: var(--color-primary);">Menu</span>
				<button
					onclick={close}
					aria-label="Close menu"
					class="inline-flex h-9 w-9 items-center justify-center rounded-lg transition-colors duration-200"
					style="color: var(--color-text-secondary);"
				>
					<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
						<line x1="18" y1="6" x2="6" y2="18" />
						<line x1="6" y1="6" x2="18" y2="18" />
					</svg>
				</button>
			</div>

                        <nav class="flex flex-col gap-1 px-4">
                                {#each links as link}
                                        <a
                                                href={link.href}
                                                onclick={close}
                                                class="rounded-lg px-3 py-3 text-base font-medium transition-colors duration-200"
                                                style="color: {isActive(link.href) ? 'var(--color-primary)' : 'var(--color-text-secondary)'}; background-color: {isActive(link.href) ? 'var(--color-bg-secondary)' : 'transparent'};"
                                        >
                                                {link.label}
                                        </a>
                                {/each}
                        </nav>

                        <div class="mt-6 border-t px-4 pt-4" style="border-color: var(--color-border);">
                                {#if user}
                                        <a
                                                href="/profile"
                                                onclick={close}
                                                class="block rounded-lg px-3 py-3 text-base font-medium transition-colors duration-200"
                                                style="color: var(--color-text-secondary);"
                                        >
                                                {user.name} — Profile
                                        </a>
                                        <form method="POST" action="/signout" use:enhance>
                                                <button
                                                        type="submit"
                                                        onclick={close}
                                                        class="w-full rounded-lg px-3 py-3 text-left text-base font-medium transition-colors duration-200"
                                                        style="color: var(--color-text-secondary);"
                                                >
                                                        Sign Out
                                                </button>
                                        </form>
                                {:else}
                                        <a
                                                href="/signin"
                                                onclick={close}
                                                class="block rounded-lg px-3 py-3 text-base font-medium transition-colors duration-200"
                                                style="color: var(--color-text-secondary);"
                                        >
                                                Sign In
                                        </a>
                                        <a
                                                href="/signup"
                                                onclick={close}
                                                class="block rounded-lg px-3 py-3 text-base font-semibold transition-colors duration-200"
                                                style="background-color: var(--color-primary); color: #ffffff;"
                                        >
                                                Sign Up
                                        </a>
                                {/if}
				<div class="mt-4 flex items-center gap-2">
					<span class="text-sm" style="color: var(--color-text-secondary);">Theme</span>
					<ThemeSwitcher />
				</div>
			</div>
		</div>
	</div>
{/if}

<style>
	@keyframes slide-in {
		from {
			transform: translateX(100%);
		}
		to {
			transform: translateX(0);
		}
	}

	.animate-slide-in {
		animation: slide-in 300ms ease-out;
	}
</style>
