<script lang="ts">
	import { enhance } from '$app/forms';
	import { Button } from '$lib/components';

	let { form } = $props();

	const showVerifyHint = $derived(
		form?.error?.toLowerCase().includes('verify') ||
		form?.error?.toLowerCase().includes('verified')
	);
</script>

<svelte:head>
	<title>Sign In | desiApp</title>
</svelte:head>

<section class="flex min-h-[calc(100vh-4rem)] items-center justify-center px-4 py-12 sm:px-6 sm:py-20">
        <div class="w-full max-w-md">
                <h1 class="mb-6 text-center text-2xl font-bold sm:mb-8 sm:text-3xl" style="color: var(--color-text);">
                        Sign In
                </h1>

		<div
                        class="rounded-lg p-6 sm:p-8"
                        style="background-color: var(--color-bg-secondary); border: 1px solid var(--color-border);"
                >
			{#if form?.error}
				<div
					class="mb-6 rounded-lg px-4 py-3 text-sm"
					style="background-color: rgba(239, 68, 68, 0.1); color: #ef4444; border: 1px solid rgba(239, 68, 68, 0.2);"
				>
					{form.error}
					{#if showVerifyHint}
						<a href="/resend-verification" class="mt-1 block font-medium underline" style="color: #ef4444;">
							Resend verification email
						</a>
					{/if}
				</div>
			{/if}

			<form method="POST" use:enhance class="space-y-5">
				<div>
					<label for="email" class="mb-1.5 block text-sm font-medium" style="color: var(--color-text);">
						Email
					</label>
					<input
						id="email"
						name="email"
						type="email"
						required
						value={form?.email ?? ''}
                                                class="h-11 w-full rounded-lg px-4 text-sm outline-none transition-colors"
                                                style="background-color: var(--color-bg); border: 1px solid var(--color-border); color: var(--color-text);"
                                        />
				</div>

				<div>
					<label for="password" class="mb-1.5 block text-sm font-medium" style="color: var(--color-text);">
						Password
					</label>
					<input
						id="password"
						name="password"
						type="password"
						required
                                                class="h-11 w-full rounded-lg px-4 text-sm outline-none transition-colors"
                                                style="background-color: var(--color-bg); border: 1px solid var(--color-border); color: var(--color-text);"
                                        />
					<div class="mt-1.5 text-right">
						<a href="/forgot-password" class="text-xs font-medium" style="color: var(--color-primary);">
							Forgot password?
						</a>
					</div>
				</div>

				<Button>Sign In</Button>
			</form>

			<p class="mt-6 text-center text-sm" style="color: var(--color-text-secondary);">
				Don't have an account?
				<a href="/signup" class="font-medium" style="color: var(--color-primary);">Sign up</a>
			</p>
		</div>
	</div>
</section>
