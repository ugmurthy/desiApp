<script lang="ts">
	import { enhance } from '$app/forms';
	import { Button } from '$lib/components';

	let { form } = $props();

	let showPassword = $state(false);
	let submitting = $state(false);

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

			<form method="POST" use:enhance={() => {
				submitting = true;
				return async ({ update }) => {
					submitting = false;
					await update();
				};
			}} class="space-y-5">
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
					<div class="relative">
						<input
							id="password"
							name="password"
							type={showPassword ? 'text' : 'password'}
							required
							class="h-11 w-full rounded-lg px-4 pr-11 text-sm outline-none transition-colors"
							style="background-color: var(--color-bg); border: 1px solid var(--color-border); color: var(--color-text);"
						/>
						<button
							type="button"
							onclick={() => showPassword = !showPassword}
							class="absolute right-3 top-1/2 -translate-y-1/2 cursor-pointer"
							style="color: var(--color-text-secondary);"
							aria-label={showPassword ? 'Hide password' : 'Show password'}
						>
							{#if showPassword}
								<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></svg>
							{:else}
								<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
							{/if}
						</button>
					</div>
					<div class="mt-1.5 text-right">
						<a href="/forgot-password" class="text-xs font-medium" style="color: var(--color-primary);">
							Forgot password?
						</a>
					</div>
				</div>

				<Button loading={submitting} disabled={submitting}>{submitting ? 'Signing In…' : 'Sign In'}</Button>
			</form>

			<p class="mt-6 text-center text-sm" style="color: var(--color-text-secondary);">
				Don't have an account?
				<a href="/signup" class="font-medium" style="color: var(--color-primary);">Sign up</a>
			</p>
		</div>
	</div>
</section>
