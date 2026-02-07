<script lang="ts">
	import { enhance } from '$app/forms';
	import { Button } from '$lib/components';

	let { data, form } = $props();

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
	<title>Reset Password | desiApp</title>
</svelte:head>

<section class="flex min-h-[calc(100vh-4rem)] items-center justify-center px-6 py-20">
	<div class="w-full max-w-md">
		<h1 class="mb-8 text-center text-3xl font-bold" style="color: var(--color-text);">
			Reset Password
		</h1>

		{#if form?.success}
			<div
				class="rounded-lg p-6 text-center"
				style="background-color: var(--color-bg-secondary); border: 1px solid var(--color-border);"
			>
				<p class="text-lg font-semibold" style="color: var(--color-text);">
					Password reset successfully.
				</p>
				<p class="mt-4">
					<a href="/signin" class="text-sm font-medium" style="color: var(--color-primary);">
						Sign in with your new password
					</a>
				</p>
			</div>
		{:else}
			<div
				class="rounded-lg p-8"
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

				{#if !data.token}
					<p class="text-center" style="color: var(--color-text-secondary);">
						Invalid or missing reset token.
						<a href="/forgot-password" class="mt-2 block font-medium" style="color: var(--color-primary);">
							Request a new reset link
						</a>
					</p>
				{:else}
					<form method="POST" use:enhance class="space-y-5">
						<input type="hidden" name="token" value={data.token} />

						<div>
							<label for="password" class="mb-1.5 block text-sm font-medium" style="color: var(--color-text);">
								New Password
							</label>
							<input
								id="password"
								name="password"
								type="password"
								required
								minlength={8}
								bind:value={password}
								class="w-full rounded-lg px-4 py-2.5 text-sm outline-none transition-colors"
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
								Confirm New Password
							</label>
							<input
								id="confirmPassword"
								name="confirmPassword"
								type="password"
								required
								minlength={8}
								bind:value={confirmPassword}
								class="w-full rounded-lg px-4 py-2.5 text-sm outline-none transition-colors"
								style="background-color: var(--color-bg); border: 1px solid var(--color-border); color: var(--color-text);"
							/>
							{#if passwordMismatch}
								<p class="mt-1 text-xs" style="color: #ef4444;">
									Passwords do not match.
								</p>
							{/if}
						</div>

						<Button disabled={passwordMismatch || passwordTooShort}>
							Reset Password
						</Button>
					</form>
				{/if}
			</div>
		{/if}
	</div>
</section>
