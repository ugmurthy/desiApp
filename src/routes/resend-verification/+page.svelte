<script lang="ts">
	import { enhance } from '$app/forms';
	import { Button } from '$lib/components';

	let { form } = $props();
</script>

<svelte:head>
	<title>Resend Verification | desiApp</title>
</svelte:head>

<section class="flex min-h-[calc(100vh-4rem)] items-center justify-center px-6 py-20">
	<div class="w-full max-w-md">
		<h1 class="mb-8 text-center text-3xl font-bold" style="color: var(--color-text);">
			Resend Verification Email
		</h1>

		{#if form?.success}
			<div
				class="rounded-lg p-6 text-center"
				style="background-color: var(--color-bg-secondary); border: 1px solid var(--color-border);"
			>
				<p class="text-lg font-semibold" style="color: var(--color-text);">
					Verification email sent.
				</p>
				<p class="mt-2" style="color: var(--color-text-secondary);">
					Please check your inbox.
				</p>
				<p class="mt-4">
					<a href="/signin" class="text-sm font-medium" style="color: var(--color-primary);">
						Back to Sign In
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

				<p class="mb-6 text-sm" style="color: var(--color-text-secondary);">
					Enter your email address and we'll send you a new verification link.
				</p>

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
							class="w-full rounded-lg px-4 py-2.5 text-sm outline-none transition-colors"
							style="background-color: var(--color-bg); border: 1px solid var(--color-border); color: var(--color-text);"
						/>
					</div>

					<Button>Resend Verification Email</Button>
				</form>

				<p class="mt-6 text-center text-sm" style="color: var(--color-text-secondary);">
					<a href="/signin" class="font-medium" style="color: var(--color-primary);">Back to Sign In</a>
				</p>
			</div>
		{/if}
	</div>
</section>
