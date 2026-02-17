<script lang="ts">
	import { enhance } from '$app/forms';
	import { Modal } from '$lib/components';

        interface Props {
                open: boolean;
                planId?: string | null;
                action?: string;
        }

        let { open = $bindable(), planId = null, action = '?/delete' }: Props = $props();

	let isDeleting = $state(false);
</script>

<Modal bind:open size="sm">
	{#snippet header()}
		<h2 class="text-lg font-bold" style="color: var(--color-text);">
			Delete Plan
		</h2>
	{/snippet}

	<p class="text-sm" style="color: var(--color-text-secondary);">
		Are you sure you want to delete this plan? This action cannot be undone.
	</p>

	{#snippet footer()}
		<div class="flex justify-end gap-2">
			<button
				onclick={() => { open = false; }}
				class="rounded-lg border px-4 py-2 text-sm font-medium"
				style="border-color: var(--color-border); color: var(--color-text);"
			>
				Cancel
			</button>
                        <form
                                method="POST"
                                action={action}
                                use:enhance={() => {
                                        isDeleting = true;
					return async ({ update }) => {
						isDeleting = false;
						await update();
					};
				}}
                        >
                                {#if planId}
                                        <input type="hidden" name="planId" value={planId} />
                                {/if}
                                <button
                                        type="submit"
                                        disabled={isDeleting}
                                        class="rounded-lg px-4 py-2 text-sm font-medium disabled:opacity-50"
					style="background-color: #dc2626; color: #ffffff;"
				>
					{#if isDeleting}
						<svg
							class="mr-1 inline h-4 w-4 animate-spin"
							xmlns="http://www.w3.org/2000/svg"
							fill="none"
							viewBox="0 0 24 24"
							><circle
								class="opacity-25"
								cx="12"
								cy="12"
								r="10"
								stroke="currentColor"
								stroke-width="4"
							></circle><path
								class="opacity-75"
								fill="currentColor"
								d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z"
							></path></svg
						>
					{/if}
					Delete
				</button>
			</form>
		</div>
	{/snippet}
</Modal>
