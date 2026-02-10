<script lang="ts">
  import { enhance } from "$app/forms";
  import { Modal } from "$lib/components";

  interface Props {
    open: boolean;
  }

  let { open = $bindable() }: Props = $props();

  let isExecuting = $state(false);
  let execProvider = $state("");
  let execModel = $state("");
</script>

<Modal bind:open size="sm">
  {#snippet header()}
    <h2 class="text-lg font-bold" style="color: var(--color-text);">
      Execute Plan
    </h2>
  {/snippet}

  <form
    id="execute-form"
    method="POST"
    action="?/execute"
    use:enhance={() => {
      isExecuting = true;
      return async ({ update }) => {
        isExecuting = false;
        await update();
      };
    }}
  >
    <div class="space-y-3">
      <div>
        <label
          for="exec-provider"
          class="mb-1 block text-sm font-medium"
          style="color: var(--color-text);">Provider (optional)</label
        >
        <select
          id="exec-provider"
          name="provider"
          bind:value={execProvider}
          class="w-full rounded-lg border px-3 py-2 text-sm"
          style="background-color: var(--color-bg); border-color: var(--color-border); color: var(--color-text);"
        >
          <option value="openrouter">OpenRouter</option>
          <option value="openai">OpenAI</option>
          <option value="ollama">Ollama</option>
        </select>
      </div>
      <div>
        <label
          for="exec-model"
          class="mb-1 block text-sm font-medium"
          style="color: var(--color-text);">Model (optional)</label
        >
        <input
          id="exec-model"
          type="text"
          name="model"
          bind:value={execModel}
          placeholder="e.g. gpt-4"
          class="w-full rounded-lg border px-3 py-2 text-sm"
          style="background-color: var(--color-bg); border-color: var(--color-border); color: var(--color-text);"
        />
      </div>
    </div>
  </form>

  {#snippet footer()}
    <div class="flex justify-end gap-2">
      <button
        onclick={() => {
          open = false;
        }}
        class="rounded-lg border px-4 py-2 text-sm font-medium"
        style="border-color: var(--color-border); color: var(--color-text);"
      >
        Cancel
      </button>
      <button
        type="submit"
        form="execute-form"
        disabled={isExecuting}
        class="rounded-lg px-4 py-2 text-sm font-medium disabled:opacity-50"
        style="background-color: var(--color-primary); color: #ffffff;"
      >
        {#if isExecuting}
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
        Execute
      </button>
    </div>
  {/snippet}
</Modal>
