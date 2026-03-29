<script lang="ts">
	import { enhance } from '$app/forms';
	import { page } from '$app/state';
	import desiIconAnimPulse from '$lib/assets/desi-icon-anim-pulse.svg';
	import ThemeSwitcher from './ThemeSwitcher.svelte';
	import MobileDrawer from './MobileDrawer.svelte';

	const links = [
		{ href: '/about', label: 'About' },
		{ href: '/contact', label: 'Contact' },
		{ href: '/plans', label: 'History' },
		{ href: '/sched', label: 'Scheduled' }
	];

	let drawerOpen = $state(false);

	const user = $derived(page.data.user as { name: string } | null);

	function isActive(href: string): boolean {
		if (href === '/') return page.url.pathname === '/';
		return page.url.pathname.startsWith(href);
	}
</script>

<nav
        class="fixed top-0 right-0 left-0 z-50 border-b"
        style="background-color: var(--color-bg); border-color: var(--color-border);"
>
        <div class="mx-auto flex h-14 max-w-7xl items-center justify-between px-4 sm:h-16 sm:px-6 lg:px-8">
                <a href="/workbench" class="inline-flex items-center gap-2 text-lg font-bold sm:text-xl" style="color: var(--color-primary);">
                        <img src={desiIconAnimPulse} alt="" class="h-6 w-6 shrink-0 sm:h-7 sm:w-7" aria-hidden="true" />
					desiApp
				</a>

		<div class="hidden items-center gap-1 md:flex">
			{#each links as link}
				<a
					href={link.href}
					class="relative px-3 py-2 text-sm font-medium transition-colors duration-200"
					style="color: {isActive(link.href) ? 'var(--color-primary)' : 'var(--color-text-secondary)'};"
					onmouseenter={(e) => {
						const target = e.currentTarget as HTMLElement;
						if (!isActive(link.href)) target.style.color = 'var(--color-text)';
					}}
					onmouseleave={(e) => {
						const target = e.currentTarget as HTMLElement;
						if (!isActive(link.href)) target.style.color = 'var(--color-text-secondary)';
					}}
				>
					{link.label}
					{#if isActive(link.href)}
						<span
							class="absolute right-3 bottom-0 left-3 h-0.5"
							style="background-color: var(--color-primary);"
						></span>
					{/if}
				</a>
			{/each}

			<div class="ml-3 flex items-center gap-2">
				{#if user}
					<a
						href="/profile"
						class="px-3 py-2 text-sm font-medium transition-colors duration-200"
						style="color: {isActive('/profile') ? 'var(--color-primary)' : 'var(--color-text-secondary)'};"
					>
						{user.name}
					</a>
					<form method="POST" action="/signout" use:enhance>
						<button
							type="submit"
							class="px-3 py-2 text-sm font-medium transition-colors duration-200"
							style="color: var(--color-text-secondary);"
						>
							Sign Out
						</button>
					</form>
				{:else}
					<a
						href="/signin"
						class="px-3 py-2 text-sm font-medium transition-colors duration-200"
						style="color: var(--color-text-secondary);"
					>
						Sign In
					</a>
					<a
						href="/signup"
						class="rounded-lg px-4 py-2 text-sm font-semibold transition-all duration-200"
						style="background-color: var(--color-primary); color: #ffffff;"
					>
						Sign Up
					</a>
				{/if}
			</div>

			<div class="ml-2">
				<ThemeSwitcher />
			</div>
		</div>

                <div class="flex items-center gap-2 md:hidden">
                        <ThemeSwitcher />
                        <button
                                class="inline-flex h-10 w-10 items-center justify-center rounded-lg"
                                style="color: var(--color-text-secondary);"
                                aria-label="Open menu"
                                onclick={() => (drawerOpen = true)}
                        >
                                <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                                        <line x1="3" y1="6" x2="21" y2="6" />
                                        <line x1="3" y1="12" x2="21" y2="12" />
                                        <line x1="3" y1="18" x2="21" y2="18" />
                                </svg>
                        </button>
                </div>
        </div>
</nav>

<MobileDrawer bind:open={drawerOpen} {links} {user} />
