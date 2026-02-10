<script lang="ts">
	import { enhance } from '$app/forms';
	import { Button } from '$lib/components';

	let { form } = $props();

	let password = $state('');
	let confirmPassword = $state('');

	const passwordMismatch = $derived(
		confirmPassword.length > 0 && password !== confirmPassword
	);

	const passwordTooShort = $derived(
		password.length > 0 && password.length < 8
	);
</script>

<svelte:head>
	<title>Sign Up | desiApp</title>
</svelte:head>

<section class="flex min-h-[calc(100vh-4rem)] items-center justify-center px-4 py-12 sm:px-6 sm:py-20">
        <div class="w-full max-w-md">
                <h1 class="mb-6 text-center text-2xl font-bold sm:mb-8 sm:text-3xl" style="color: var(--color-text);">
                        Create Account
                </h1>

		{#if form?.success}
                        <div
                                class="rounded-lg p-6 text-center"
                                style="background-color: var(--color-bg-secondary); border: 1px solid var(--color-border);"
                        >
				<svg
					class="mx-auto mb-4"
					xmlns="http://www.w3.org/2000/svg"
					width="48"
					height="48"
					viewBox="0 0 24 24"
					fill="none"
					stroke="currentColor"
					stroke-width="1.5"
					stroke-linecap="round"
					stroke-linejoin="round"
					style="color: var(--color-primary);"
				>
					<rect width="20" height="16" x="2" y="4" rx="2" />
					<path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
				</svg>
				<p class="text-lg font-semibold" style="color: var(--color-text);">
					Verification email sent.
				</p>
				<p class="mt-2" style="color: var(--color-text-secondary);">
					Please check your email and click the link to verify your account.
				</p>
				<p class="mt-4">
					<a href="/resend-verification" class="text-sm font-medium" style="color: var(--color-primary);">
						Didn't receive it? Resend verification email
					</a>
				</p>
				<p class="mt-2">
					<a href="/signin" class="text-sm font-medium" style="color: var(--color-primary);">
						Back to Sign In
					</a>
				</p>
			</div>
		{:else}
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
					</div>
				{/if}

				<form method="POST" use:enhance class="space-y-5">
					<div>
						<label for="name" class="mb-1.5 block text-sm font-medium" style="color: var(--color-text);">
							Name
						</label>
						<input
							id="name"
							name="name"
							type="text"
							required
							value={form?.name ?? ''}
                                                class="h-11 w-full rounded-lg px-4 text-sm outline-none transition-colors"
                                                style="background-color: var(--color-bg); border: 1px solid var(--color-border); color: var(--color-text);"
                                        />
					</div>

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
							minlength={8}
							bind:value={password}
                                                class="h-11 w-full rounded-lg px-4 text-sm outline-none transition-colors"
                                                style="background-color: var(--color-bg); border: 1px solid var(--color-border); color: var(--color-text);"
                                        />
						{#if passwordTooShort}
							<p class="mt-1 text-xs" style="color: #ef4444;">
								Password must be at least 8 characters.
							</p>
						{/if}
					</div>

					<div>
						<label for="confirmPassword" class="mb-1.5 block text-sm font-medium" style="color: var(--color-text);">
							Confirm Password
						</label>
						<input
							id="confirmPassword"
							name="confirmPassword"
							type="password"
							required
							minlength={8}
							bind:value={confirmPassword}
                                                class="h-11 w-full rounded-lg px-4 text-sm outline-none transition-colors"
                                                style="background-color: var(--color-bg); border: 1px solid var(--color-border); color: var(--color-text);"
                                        />
						{#if passwordMismatch}
							<p class="mt-1 text-xs" style="color: #ef4444;">
								Passwords do not match.
							</p>
						{/if}
					</div>

					<Button disabled={passwordMismatch || passwordTooShort}>
						Sign Up
					</Button>
				</form>

				<p class="mt-6 text-center text-sm" style="color: var(--color-text-secondary);">
					Already have an account?
					<a href="/signin" class="font-medium" style="color: var(--color-primary);">Sign in</a>
				</p>
			</div>
		{/if}
	</div>
</section>
