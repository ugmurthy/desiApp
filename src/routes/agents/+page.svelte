<script lang="ts">
  import { enhance } from "$app/forms";
  import { invalidateAll } from "$app/navigation";
  import { navigating } from "$app/stores";
  import { Modal, Skeleton, Tooltip } from "$lib/components";
  import { toastStore } from "$lib/stores/toast";

  interface Agent {
    id: string;
    name: string;
    description?: string;
    systemPrompt?: string;
    model?: string;
    provider?: string;
    status?: string;
    isActive?: boolean;
    createdAt?: string;
    updatedAt?: string;
  }

  let { data, form } = $props();

  let agents = $derived((data.agents ?? []) as Agent[]);
  let error = $derived(data.error);
  let isNavigating = $derived(!!$navigating);

  let searchQuery = $state("");
  let filteredAgents = $derived(
    searchQuery.trim() === ""
      ? agents
      : agents.filter(
          (a) =>
            a.name.toLowerCase().includes(searchQuery.trim().toLowerCase()) ||
            (a.description ?? "")
              .toLowerCase()
              .includes(searchQuery.trim().toLowerCase()),
        ),
  );

  let showModal = $state(false);
  let editingAgent = $state<Agent | null>(null);
  let isSubmitting = $state(false);
  let confirmDeleteId = $state<string | null>(null);

  let formName = $state("");
  let formDescription = $state("");
  let formSystemPrompt = $state("");
  let formModel = $state("");
  let formProvider = $state("");

  function openCreate() {
    editingAgent = null;
    formName = "";
    formDescription = "";
    formSystemPrompt = "";
    formModel = "";
    formProvider = "";
    showModal = true;
  }

  function openEdit(agent: Agent) {
    editingAgent = agent;
    formName = agent.name;
    formDescription = agent.description ?? "";
    formSystemPrompt = agent.systemPrompt ?? "";
    formModel = agent.model ?? "";
    formProvider = agent.provider ?? "";
    showModal = true;
  }

  function closeModal() {
    showModal = false;
    editingAgent = null;
  }

  const statusColors: Record<string, { bg: string; text: string }> = {
    active: { bg: "rgba(34, 197, 94, 0.1)", text: "#16a34a" },
    inactive: { bg: "rgba(148, 163, 184, 0.1)", text: "#64748b" },
    disabled: { bg: "rgba(239, 68, 68, 0.1)", text: "#dc2626" },
  };

  function getStatusColor(status: string) {
    return (
      statusColors[status?.toLowerCase()] ?? {
        bg: "rgba(148, 163, 184, 0.1)",
        text: "#64748b",
      }
    );
  }

  function formatDate(dateStr: string): string {
    try {
      return new Date(dateStr).toLocaleDateString("en-US", {
        year: "numeric",
        month: "short",
        day: "numeric",
      });
    } catch {
      return dateStr;
    }
  }

  $effect(() => {
    if (form && "status" in form) {
      if (form.status === "success") {
        const action = (form as { action?: string }).action;
        const messages: Record<string, string> = {
          create: "Agent created successfully",
          update: "Agent updated successfully",
          delete: "Agent deleted successfully",
          activate: "Agent activated successfully",
          deactivate: "Agent deactivated successfully",
        };
        toastStore.addToast({
          variant: "success",
          title: messages[action ?? ""] ?? "Action completed",
        });
        closeModal();
        confirmDeleteId = null;
        invalidateAll();
      }
    }
    if (form && "error" in form) {
      toastStore.addToast({
        variant: "error",
        title: (form as { error?: string }).error ?? "An error occurred",
      });
    }
  });
</script>

<section class="mx-auto max-w-5xl px-4 py-6 sm:px-6 sm:py-8">
  <div class="mb-4 flex items-center justify-between sm:mb-6">
    <h1 class="text-xl font-bold sm:text-2xl" style="color: var(--color-text);">
      Agents
    </h1>
    <button
      type="button"
      onclick={openCreate}
      class="inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium"
      style="background-color: var(--color-primary); color: #ffffff;"
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
      >
        <path d="M12 5v14" />
        <path d="M5 12h14" />
      </svg>
      Create Agent
    </button>
  </div>

  {#if error}
    <div
      class="mb-4 rounded-lg p-4"
      style="background-color: rgba(239, 68, 68, 0.1); color: #dc2626;"
    >
      {error}
    </div>
  {/if}

  <!-- Search Input -->
  <div class="relative mb-4">
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
      class="absolute left-3 top-1/2 -translate-y-1/2"
      style="color: var(--color-text-secondary);"
    >
      <circle cx="11" cy="11" r="8" />
      <line x1="21" y1="21" x2="16.65" y2="16.65" />
    </svg>
    <input
      type="text"
      placeholder="Search agents..."
      bind:value={searchQuery}
      class="h-11 w-full rounded-lg border py-2 pl-9 pr-10 text-sm"
      style="background-color: var(--color-bg); border-color: var(--color-border); color: var(--color-text);"
    />
    {#if searchQuery.trim()}
      <button
        type="button"
        onclick={() => {
          searchQuery = "";
        }}
        class="absolute right-2 top-1/2 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full"
        style="color: var(--color-text-secondary);"
        aria-label="Clear search"
      >
        <svg
          xmlns="http://www.w3.org/2000/svg"
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
        >
          <line x1="18" y1="6" x2="6" y2="18" />
          <line x1="6" y1="6" x2="18" y2="18" />
        </svg>
      </button>
    {/if}
  </div>

  <!-- Agents List -->
  {#if isNavigating}
    <div class="space-y-3">
      {#each Array(5) as _}
        <Skeleton variant="card" height="4.5rem" />
      {/each}
    </div>
  {:else if filteredAgents.length === 0 && !error}
    <div
      class="flex flex-col items-center justify-center rounded-lg border py-16"
      style="border-color: var(--color-border);"
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        width="48"
        height="48"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="1.5"
        stroke-linecap="round"
        stroke-linejoin="round"
        style="color: var(--color-text-secondary); opacity: 0.5;"
      >
        <path d="M12 8V4H8" />
        <rect width="16" height="12" x="4" y="8" rx="2" />
        <path d="M2 14h2" />
        <path d="M20 14h2" />
        <path d="M15 13v2" />
        <path d="M9 13v2" />
      </svg>
      {#if searchQuery.trim() && agents.length > 0}
        <p
          class="mt-4 text-lg font-medium"
          style="color: var(--color-text-secondary);"
        >
          No matching agents
        </p>
        <p
          class="mt-1 text-sm"
          style="color: var(--color-text-secondary); opacity: 0.7;"
        >
          Try a different search term.
        </p>
      {:else}
        <p
          class="mt-4 text-lg font-medium"
          style="color: var(--color-text-secondary);"
        >
          No agents found
        </p>
        <p
          class="mt-1 text-sm"
          style="color: var(--color-text-secondary); opacity: 0.7;"
        >
          Create an agent to get started.
        </p>
      {/if}
    </div>
  {:else}
    <div class="space-y-2">
      {#each filteredAgents as agent}
        {@const isActive = agent.isActive ?? agent.status?.toLowerCase() === "active"}
        {@const statusLabel = isActive ? "active" : "inactive"}
        <div
          class="flex flex-col gap-3 rounded-lg border p-4 transition-colors sm:flex-row sm:items-center sm:justify-between hover:shadow-sm"
          style="border-color: var(--color-border); background-color: var(--color-bg);"
        >
          <div class="flex flex-col gap-1 min-w-0">
            <div class="flex items-center gap-2">
              <span class="font-medium truncate" style="color: var(--color-text);">
                {agent.name}
              </span>
              <span
                class="shrink-0 rounded-full px-3 py-0.5 text-xs font-medium capitalize"
                style="
                  background-color: {getStatusColor(statusLabel).bg};
                  color: {getStatusColor(statusLabel).text};
                "
              >
                {statusLabel}
              </span>
            </div>
            {#if agent.description}
              <span
                class="text-sm truncate"
                style="color: var(--color-text-secondary);"
              >
                {agent.description}
              </span>
            {/if}
            {#if agent.provider || agent.model}
              <span class="text-xs" style="color: var(--color-text-secondary);">
                {[agent.provider, agent.model].filter(Boolean).join(" / ")}
              </span>
            {/if}
            {#if agent.createdAt}
              <span class="text-xs" style="color: var(--color-text-secondary);">
                Created {formatDate(agent.createdAt)}
              </span>
            {/if}
          </div>

          <div class="flex shrink-0 items-center gap-1 self-start sm:self-auto">
            <form
              method="POST"
              action="?/{isActive ? 'deactivate' : 'activate'}"
              use:enhance={() => {
                isSubmitting = true;
                return async ({ update }) => {
                  isSubmitting = false;
                  await update({ reset: false });
                };
              }}
            >
              <input type="hidden" name="id" value={agent.id} />
              <Tooltip text={isActive ? "Deactivate" : "Activate"} position="top">
                <button
                  type="submit"
                  disabled={isSubmitting}
                  class="inline-flex h-8 w-8 items-center justify-center rounded-lg border transition-colors"
                  style="border-color: var(--color-border); color: {isActive ? '#16a34a' : 'var(--color-text-secondary)'};"
                  aria-label={isActive ? "Deactivate agent" : "Activate agent"}
                >
                  {#if isActive}
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      width="15"
                      height="15"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="2"
                      stroke-linecap="round"
                      stroke-linejoin="round"
                    >
                      <path d="M12 22c5.523 0 10-4.477 10-10S17.523 2 12 2 2 6.477 2 12s4.477 10 10 10z" />
                      <path d="m9 12 2 2 4-4" />
                    </svg>
                  {:else}
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      width="15"
                      height="15"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="2"
                      stroke-linecap="round"
                      stroke-linejoin="round"
                    >
                      <circle cx="12" cy="12" r="10" />
                    </svg>
                  {/if}
                </button>
              </Tooltip>
            </form>

            <Tooltip text="Edit" position="top">
              <button
                type="button"
                onclick={() => openEdit(agent)}
                class="inline-flex h-8 w-8 items-center justify-center rounded-lg border transition-colors"
                style="border-color: var(--color-border); color: var(--color-text-secondary);"
                aria-label="Edit agent"
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  width="15"
                  height="15"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="2"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                >
                  <path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" />
                  <path d="m15 5 4 4" />
                </svg>
              </button>
            </Tooltip>

            {#if confirmDeleteId === agent.id}
              <form
                method="POST"
                action="?/delete"
                use:enhance={() => {
                  isSubmitting = true;
                  return async ({ update }) => {
                    isSubmitting = false;
                    await update({ reset: false });
                  };
                }}
              >
                <input type="hidden" name="id" value={agent.id} />
                <Tooltip text="Confirm delete" position="top">
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    class="inline-flex h-8 w-8 items-center justify-center rounded-lg border transition-colors"
                    style="border-color: #dc2626; color: #dc2626;"
                    aria-label="Confirm delete agent"
                  >
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      width="15"
                      height="15"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="2"
                      stroke-linecap="round"
                      stroke-linejoin="round"
                    >
                      <polyline points="20 6 9 17 4 12" />
                    </svg>
                  </button>
                </Tooltip>
              </form>
              <Tooltip text="Cancel" position="top">
                <button
                  type="button"
                  onclick={() => {
                    confirmDeleteId = null;
                  }}
                  class="inline-flex h-8 w-8 items-center justify-center rounded-lg border transition-colors"
                  style="border-color: var(--color-border); color: var(--color-text-secondary);"
                  aria-label="Cancel delete"
                >
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    width="15"
                    height="15"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                  >
                    <line x1="18" y1="6" x2="6" y2="18" />
                    <line x1="6" y1="6" x2="18" y2="18" />
                  </svg>
                </button>
              </Tooltip>
            {:else}
              <Tooltip text="Delete" position="top">
                <button
                  type="button"
                  onclick={() => {
                    confirmDeleteId = agent.id;
                  }}
                  class="inline-flex h-8 w-8 items-center justify-center rounded-lg border transition-colors"
                  style="border-color: var(--color-border); color: var(--color-text-secondary);"
                  aria-label="Delete agent"
                >
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    width="15"
                    height="15"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                  >
                    <path d="M3 6h18" />
                    <path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6" />
                    <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" />
                  </svg>
                </button>
              </Tooltip>
            {/if}
          </div>
        </div>
      {/each}
    </div>
  {/if}
</section>

<!-- Create / Edit Modal -->
<Modal bind:open={showModal} size="md" onclose={closeModal}>
  {#snippet header()}
    <h2 class="text-lg font-semibold" style="color: var(--color-text);">
      {editingAgent ? "Edit Agent" : "Create Agent"}
    </h2>
  {/snippet}

  <form
    id="agent-form"
    method="POST"
    action="?/{editingAgent ? 'update' : 'create'}"
    use:enhance={() => {
      isSubmitting = true;
      return async ({ update }) => {
        isSubmitting = false;
        await update({ reset: false });
      };
    }}
    class="space-y-4"
  >
    {#if editingAgent}
      <input type="hidden" name="id" value={editingAgent.id} />
    {/if}

    <div class="flex flex-col gap-1">
      <label
        for="agent-name"
        class="text-sm font-medium"
        style="color: var(--color-text);">Name</label
      >
      <input
        id="agent-name"
        type="text"
        name="name"
        bind:value={formName}
        placeholder="Agent name"
        required
        disabled={isSubmitting}
        class="h-11 rounded-lg border px-3 text-sm"
        style="background-color: var(--color-bg); border-color: var(--color-border); color: var(--color-text);"
      />
    </div>

    <div class="flex flex-col gap-1">
      <label
        for="agent-description"
        class="text-sm font-medium"
        style="color: var(--color-text);">Description</label
      >
      <input
        id="agent-description"
        type="text"
        name="description"
        bind:value={formDescription}
        placeholder="Short description (optional)"
        disabled={isSubmitting}
        class="h-11 rounded-lg border px-3 text-sm"
        style="background-color: var(--color-bg); border-color: var(--color-border); color: var(--color-text);"
      />
    </div>

    <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <div class="flex flex-col gap-1">
        <label
          for="agent-provider"
          class="text-sm font-medium"
          style="color: var(--color-text);">Provider</label
        >
        <input
          id="agent-provider"
          type="text"
          name="provider"
          bind:value={formProvider}
          placeholder="e.g. openai, anthropic"
          disabled={isSubmitting}
          class="h-11 rounded-lg border px-3 text-sm"
          style="background-color: var(--color-bg); border-color: var(--color-border); color: var(--color-text);"
        />
      </div>

      <div class="flex flex-col gap-1">
        <label
          for="agent-model"
          class="text-sm font-medium"
          style="color: var(--color-text);">Model</label
        >
        <input
          id="agent-model"
          type="text"
          name="model"
          bind:value={formModel}
          placeholder="e.g. gpt-4, claude-3"
          disabled={isSubmitting}
          class="h-11 rounded-lg border px-3 text-sm"
          style="background-color: var(--color-bg); border-color: var(--color-border); color: var(--color-text);"
        />
      </div>
    </div>

    <div class="flex flex-col gap-1">
      <label
        for="agent-system-prompt"
        class="text-sm font-medium"
        style="color: var(--color-text);">System Prompt</label
      >
      <textarea
        id="agent-system-prompt"
        name="systemPrompt"
        bind:value={formSystemPrompt}
        placeholder="System prompt (optional)"
        rows="4"
        disabled={isSubmitting}
        class="w-full resize-none rounded-lg border px-3 py-2 text-sm"
        style="background-color: var(--color-bg); border-color: var(--color-border); color: var(--color-text);"
      ></textarea>
    </div>
  </form>

  {#snippet footer()}
    <div class="flex justify-end gap-2">
      <button
        type="button"
        onclick={closeModal}
        disabled={isSubmitting}
        class="rounded-lg border px-4 py-2 text-sm font-medium"
        style="border-color: var(--color-border); color: var(--color-text);"
      >
        Cancel
      </button>
      <button
        type="submit"
        form="agent-form"
        disabled={isSubmitting || !formName.trim()}
        class="rounded-lg px-4 py-2 text-sm font-medium disabled:opacity-50"
        style="background-color: var(--color-primary); color: #ffffff;"
      >
        {#if isSubmitting}
          <svg
            class="inline h-4 w-4 animate-spin"
            xmlns="http://www.w3.org/2000/svg"
            fill="none"
            viewBox="0 0 24 24"
          >
            <circle
              class="opacity-25"
              cx="12"
              cy="12"
              r="10"
              stroke="currentColor"
              stroke-width="4"
            ></circle>
            <path
              class="opacity-75"
              fill="currentColor"
              d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z"
            ></path>
          </svg>
        {:else}
          {editingAgent ? "Save Changes" : "Create Agent"}
        {/if}
      </button>
    </div>
  {/snippet}
</Modal>
