<script lang="ts">
  import { enhance } from "$app/forms";
  import { goto } from "$app/navigation";
  import { navigating } from "$app/stores";
  import { Skeleton, Tooltip } from "$lib/components";
  import { toastStore } from "$lib/stores/toast";

  let { data, form } = $props();

  let summary = $derived(data.summary as Record<string, unknown> | null);
  let filters = $derived(data.filters);
  let error = $derived(data.error);
  let isNavigating = $derived(!!$navigating);

  let startDate = $state("");
  let endDate = $state("");

  $effect(() => {
    startDate = filters.startDate ?? "";
    endDate = filters.endDate ?? "";
  });

  let executionId = $state("");
  let dagId = $state("");
  let isSubmitting = $state(false);

  let lookupResult = $derived(
    form && "lookupResult" in form
      ? (form as { lookupResult: Record<string, unknown> }).lookupResult
      : null,
  );
  let lookupType = $derived(
    form && "lookupType" in form
      ? (form as { lookupType: string }).lookupType
      : null,
  );
  let lookupId = $derived(
    form && "lookupId" in form
      ? (form as { lookupId: string }).lookupId
      : null,
  );
  let lookupError = $derived(
    form && "lookupError" in form
      ? (form as { lookupError: string }).lookupError
      : null,
  );

  $effect(() => {
    if (lookupError) {
      toastStore.addToast({ variant: "error", title: lookupError });
    }
  });

  function applyDateFilter() {
    const params = new URLSearchParams();
    if (startDate) params.set("startDate", startDate);
    if (endDate) params.set("endDate", endDate);
    const qs = params.toString();
    goto(qs ? `/costs?${qs}` : "/costs", { invalidateAll: true });
  }

  function clearDateFilter() {
    startDate = "";
    endDate = "";
    goto("/costs", { invalidateAll: true });
  }

  function formatKey(key: string): string {
    return key
      .replace(/([A-Z])/g, " $1")
      .replace(/_/g, " ")
      .replace(/^\w/, (c) => c.toUpperCase())
      .trim();
  }

  function formatValue(value: unknown): string {
    if (value === null || value === undefined) return "—";
    if (typeof value === "number") {
      if (
        String(value).includes(".") ||
        String(value).match(/cost|price|amount/i)
      ) {
        return value.toLocaleString(undefined, {
          minimumFractionDigits: 2,
          maximumFractionDigits: 6,
        });
      }
      return value.toLocaleString();
    }
    if (typeof value === "boolean") return value ? "Yes" : "No";
    if (typeof value === "string") {
      if (/^\d{4}-\d{2}-\d{2}T/.test(value)) {
        try {
          return new Date(value).toLocaleString("en-US", {
            year: "numeric",
            month: "short",
            day: "numeric",
            hour: "2-digit",
            minute: "2-digit",
          });
        } catch {
          return value;
        }
      }
      return value;
    }
    return JSON.stringify(value, null, 2);
  }

  function isObject(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
  }

  function isArray(value: unknown): value is unknown[] {
    return Array.isArray(value);
  }
</script>

<section class="mx-auto max-w-5xl px-4 py-6 sm:px-6 sm:py-8">
  <!-- Header -->
  <div class="mb-4 sm:mb-6">
    <h1 class="text-xl font-bold sm:text-2xl" style="color: var(--color-text);">
      Costs
    </h1>
    <p class="mt-1 text-sm" style="color: var(--color-text-secondary);">
      View cost summaries and look up costs by execution or plan ID.
    </p>
  </div>

  {#if error}
    <div
      class="mb-4 rounded-lg p-4"
      style="background-color: rgba(239, 68, 68, 0.1); color: #dc2626;"
    >
      {error}
    </div>
  {/if}

  <!-- Date Range Filters -->
  <div
    class="mb-6 rounded-lg border p-4"
    style="border-color: var(--color-border); background-color: var(--color-bg);"
  >
    <p
      class="mb-3 text-xs font-semibold uppercase tracking-wide"
      style="color: var(--color-text-secondary);"
    >
      Date Range
    </p>
    <div class="flex flex-wrap items-end gap-3">
      <div class="flex flex-col gap-1">
        <label
          for="start-date"
          class="text-xs font-medium"
          style="color: var(--color-text-secondary);">Start</label
        >
        <input
          id="start-date"
          type="date"
          bind:value={startDate}
          class="h-10 rounded-lg border px-3 text-sm"
          style="background-color: var(--color-bg); border-color: var(--color-border); color: var(--color-text);"
        />
      </div>
      <div class="flex flex-col gap-1">
        <label
          for="end-date"
          class="text-xs font-medium"
          style="color: var(--color-text-secondary);">End</label
        >
        <input
          id="end-date"
          type="date"
          bind:value={endDate}
          class="h-10 rounded-lg border px-3 text-sm"
          style="background-color: var(--color-bg); border-color: var(--color-border); color: var(--color-text);"
        />
      </div>
      <button
        type="button"
        onclick={applyDateFilter}
        class="h-10 rounded-lg px-4 text-sm font-medium"
        style="background-color: var(--color-primary); color: #ffffff;"
      >
        Apply
      </button>
      {#if filters.startDate || filters.endDate}
        <button
          type="button"
          onclick={clearDateFilter}
          class="h-10 rounded-lg border px-4 text-sm font-medium"
          style="border-color: var(--color-border); color: var(--color-text-secondary);"
        >
          Clear
        </button>
      {/if}
    </div>
  </div>

  <!-- Summary Section -->
  <div class="mb-6">
    <h2
      class="mb-3 text-sm font-semibold uppercase tracking-wide"
      style="color: var(--color-text-secondary);"
    >
      Summary
    </h2>
    {#if isNavigating}
      <Skeleton variant="card" height="6rem" />
    {:else if summary}
      <div
        class="rounded-lg border p-4"
        style="border-color: var(--color-border); background-color: var(--color-bg);"
      >
        <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {#each Object.entries(summary) as [key, value]}
            {#if !isObject(value) && !isArray(value)}
              <div>
                <p
                  class="text-xs font-medium"
                  style="color: var(--color-text-secondary);"
                >
                  {formatKey(key)}
                </p>
                <p
                  class="mt-0.5 text-lg font-semibold"
                  style="color: var(--color-text);"
                >
                  {formatValue(value)}
                </p>
              </div>
            {/if}
          {/each}
        </div>
        <!-- Nested objects / arrays -->
        {#each Object.entries(summary) as [key, value]}
          {#if isObject(value)}
            <div
              class="mt-4 rounded-lg border p-3"
              style="border-color: var(--color-border);"
            >
              <p
                class="mb-2 text-xs font-semibold uppercase tracking-wide"
                style="color: var(--color-text-secondary);"
              >
                {formatKey(key)}
              </p>
              <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {#each Object.entries(value) as [subKey, subValue]}
                  <div>
                    <p
                      class="text-xs font-medium"
                      style="color: var(--color-text-secondary);"
                    >
                      {formatKey(subKey)}
                    </p>
                    <p
                      class="mt-0.5 text-sm font-semibold"
                      style="color: var(--color-text);"
                    >
                      {formatValue(subValue)}
                    </p>
                  </div>
                {/each}
              </div>
            </div>
          {:else if isArray(value)}
            <div
              class="mt-4 rounded-lg border p-3"
              style="border-color: var(--color-border);"
            >
              <p
                class="mb-2 text-xs font-semibold uppercase tracking-wide"
                style="color: var(--color-text-secondary);"
              >
                {formatKey(key)}
              </p>
              <div class="space-y-2">
                {#each value as item, i}
                  {#if isObject(item)}
                    <div
                      class="rounded border p-2"
                      style="border-color: var(--color-border);"
                    >
                      <div class="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                        {#each Object.entries(item) as [subKey, subValue]}
                          <div>
                            <p
                              class="text-xs font-medium"
                              style="color: var(--color-text-secondary);"
                            >
                              {formatKey(subKey)}
                            </p>
                            <p
                              class="mt-0.5 text-sm"
                              style="color: var(--color-text);"
                            >
                              {formatValue(subValue)}
                            </p>
                          </div>
                        {/each}
                      </div>
                    </div>
                  {:else}
                    <p class="text-sm" style="color: var(--color-text);">
                      {formatValue(item)}
                    </p>
                  {/if}
                {/each}
              </div>
            </div>
          {/if}
        {/each}
      </div>
    {:else if !error}
      <div
        class="flex flex-col items-center justify-center rounded-lg border py-12"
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
          <line x1="12" y1="1" x2="12" y2="23" />
          <path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />
        </svg>
        <p
          class="mt-4 text-lg font-medium"
          style="color: var(--color-text-secondary);"
        >
          No cost data available
        </p>
      </div>
    {/if}
  </div>

  <!-- Lookup Section -->
  <div class="grid gap-4 sm:grid-cols-2">
    <!-- Lookup by Execution ID -->
    <div
      class="rounded-lg border p-4"
      style="border-color: var(--color-border); background-color: var(--color-bg);"
    >
      <p
        class="mb-3 text-xs font-semibold uppercase tracking-wide"
        style="color: var(--color-text-secondary);"
      >
        Lookup by Execution ID
      </p>
      <form
        method="POST"
        action="?/lookupExecution"
        use:enhance={() => {
          isSubmitting = true;
          return async ({ update }) => {
            isSubmitting = false;
            await update({ reset: false });
          };
        }}
        class="flex gap-2"
      >
        <input
          type="text"
          name="id"
          bind:value={executionId}
          placeholder="Enter execution ID"
          class="h-10 min-w-0 flex-1 rounded-lg border px-3 text-sm"
          style="background-color: var(--color-bg); border-color: var(--color-border); color: var(--color-text);"
        />
        <Tooltip text="Look up execution costs" position="top">
          <button
            type="submit"
            disabled={isSubmitting || !executionId.trim()}
            class="h-10 shrink-0 rounded-lg px-4 text-sm font-medium disabled:opacity-50"
            style="background-color: var(--color-primary); color: #ffffff;"
          >
            {#if isSubmitting && lookupType === "execution"}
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
              Lookup
            {/if}
          </button>
        </Tooltip>
      </form>
    </div>

    <!-- Lookup by Plan ID -->
    <div
      class="rounded-lg border p-4"
      style="border-color: var(--color-border); background-color: var(--color-bg);"
    >
      <p
        class="mb-3 text-xs font-semibold uppercase tracking-wide"
        style="color: var(--color-text-secondary);"
      >
        Lookup by Plan ID
      </p>
      <form
        method="POST"
        action="?/lookupDag"
        use:enhance={() => {
          isSubmitting = true;
          return async ({ update }) => {
            isSubmitting = false;
            await update({ reset: false });
          };
        }}
        class="flex gap-2"
      >
        <input
          type="text"
          name="id"
          bind:value={dagId}
          placeholder="Enter plan ID"
          class="h-10 min-w-0 flex-1 rounded-lg border px-3 text-sm"
          style="background-color: var(--color-bg); border-color: var(--color-border); color: var(--color-text);"
        />
        <Tooltip text="Look up plan costs" position="top">
          <button
            type="submit"
            disabled={isSubmitting || !dagId.trim()}
            class="h-10 shrink-0 rounded-lg px-4 text-sm font-medium disabled:opacity-50"
            style="background-color: var(--color-primary); color: #ffffff;"
          >
            {#if isSubmitting && lookupType === "dag"}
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
              Lookup
            {/if}
          </button>
        </Tooltip>
      </form>
    </div>
  </div>

  <!-- Lookup Result -->
  {#if lookupResult}
    <div class="mt-6">
      <div class="mb-3 flex items-center justify-between">
        <h2
          class="text-sm font-semibold uppercase tracking-wide"
          style="color: var(--color-text-secondary);"
        >
          {lookupType === "execution" ? "Execution" : "Plan"} Cost Details
          <span class="ml-1 font-mono text-xs font-normal" style="color: var(--color-text-secondary);">
            ({lookupId})
          </span>
        </h2>
      </div>
      <div
        class="rounded-lg border p-4"
        style="border-color: var(--color-border); background-color: var(--color-bg);"
      >
        <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {#each Object.entries(lookupResult) as [key, value]}
            {#if !isObject(value) && !isArray(value)}
              <div>
                <p
                  class="text-xs font-medium"
                  style="color: var(--color-text-secondary);"
                >
                  {formatKey(key)}
                </p>
                <p
                  class="mt-0.5 text-sm font-semibold"
                  style="color: var(--color-text);"
                >
                  {formatValue(value)}
                </p>
              </div>
            {/if}
          {/each}
        </div>
        {#each Object.entries(lookupResult) as [key, value]}
          {#if isObject(value)}
            <div
              class="mt-4 rounded-lg border p-3"
              style="border-color: var(--color-border);"
            >
              <p
                class="mb-2 text-xs font-semibold uppercase tracking-wide"
                style="color: var(--color-text-secondary);"
              >
                {formatKey(key)}
              </p>
              <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {#each Object.entries(value) as [subKey, subValue]}
                  <div>
                    <p
                      class="text-xs font-medium"
                      style="color: var(--color-text-secondary);"
                    >
                      {formatKey(subKey)}
                    </p>
                    <p
                      class="mt-0.5 text-sm"
                      style="color: var(--color-text);"
                    >
                      {formatValue(subValue)}
                    </p>
                  </div>
                {/each}
              </div>
            </div>
          {:else if isArray(value)}
            <div
              class="mt-4 rounded-lg border p-3"
              style="border-color: var(--color-border);"
            >
              <p
                class="mb-2 text-xs font-semibold uppercase tracking-wide"
                style="color: var(--color-text-secondary);"
              >
                {formatKey(key)}
              </p>
              <div class="space-y-2">
                {#each value as item}
                  {#if isObject(item)}
                    <div
                      class="rounded border p-2"
                      style="border-color: var(--color-border);"
                    >
                      <div class="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                        {#each Object.entries(item) as [subKey, subValue]}
                          <div>
                            <p
                              class="text-xs font-medium"
                              style="color: var(--color-text-secondary);"
                            >
                              {formatKey(subKey)}
                            </p>
                            <p
                              class="mt-0.5 text-sm"
                              style="color: var(--color-text);"
                            >
                              {formatValue(subValue)}
                            </p>
                          </div>
                        {/each}
                      </div>
                    </div>
                  {:else}
                    <p class="text-sm" style="color: var(--color-text);">
                      {formatValue(item)}
                    </p>
                  {/if}
                {/each}
              </div>
            </div>
          {/if}
        {/each}
      </div>
    </div>
  {/if}
</section>
