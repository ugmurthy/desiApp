<script lang="ts">
	import { enhance } from '$app/forms';
	import { Card, Button } from '$lib/components';

	let { data } = $props();

	const user = $derived(data.user as {
		id: string;
		email: string;
		name: string;
		role: string;
		tenant: { id: string; name: string; slug: string; plan: string };
	});
</script>

<svelte:head>
	<title>Profile | desiApp</title>
</svelte:head>

<section class="flex min-h-[calc(100vh-4rem)] items-center justify-center px-4 py-12 sm:px-6 sm:py-20">
        <div class="w-full max-w-md">
                <h1 class="mb-6 text-center text-2xl font-bold sm:mb-8 sm:text-3xl" style="color: var(--color-text);">
                        Profile
                </h1>

		<Card>
			<div class="space-y-4">
				<div>
					<p class="text-xs font-medium uppercase tracking-wider" style="color: var(--color-text-secondary);">Name</p>
					<p class="mt-1 text-lg font-semibold" style="color: var(--color-text);">{user.name}</p>
				</div>
				<div>
					<p class="text-xs font-medium uppercase tracking-wider" style="color: var(--color-text-secondary);">Email</p>
					<p class="mt-1" style="color: var(--color-text);">{user.email}</p>
				</div>
				<div>
					<p class="text-xs font-medium uppercase tracking-wider" style="color: var(--color-text-secondary);">Role</p>
					<p class="mt-1 capitalize" style="color: var(--color-text);">{user.role}</p>
				</div>
				{#if user.tenant}
					<div>
						<p class="text-xs font-medium uppercase tracking-wider" style="color: var(--color-text-secondary);">Tenant</p>
						<p class="mt-1" style="color: var(--color-text);">{user.tenant.name}</p>
					</div>
					<div>
						<p class="text-xs font-medium uppercase tracking-wider" style="color: var(--color-text-secondary);">Plan</p>
						<p class="mt-1 capitalize" style="color: var(--color-text);">{user.tenant.plan}</p>
					</div>
				{/if}
			</div>

			<form method="POST" action="/signout" use:enhance class="mt-6">
				<Button variant="secondary">Sign Out</Button>
			</form>
		</Card>
	</div>
</section>
