<script lang="ts">
  import { enhance } from "$app/forms";
  import { invalidateAll } from "$app/navigation";
  import { toastStore } from "$lib/stores/toast";
  import { formatUtcCronScheduleForLocalDisplay } from "$lib/utils/cron-display";
  import type { SubmitFunction } from "@sveltejs/kit";

  interface Plan {
    id: string;
    dagTitle: string;
    dagId?: string;
    dagStatus?: string;
    status?: string;
    createdAt: string;
    updatedAt?: string;
    cronSchedule?: string | null;
    timezone?: string | null;
    scheduleActive?: boolean;
  }

  let { data, form } = $props();

  let scheduledPlans = $derived((data.scheduledPlans ?? []) as Plan[]);
  let error = $derived(data.error);
  let pendingScheduleToggleId = $state<string | null>(null);
  let localTimeZone = $state("UTC");
  let localUtcOffsetMinutes = $state(0);

  $effect(() => {
    if (typeof window === "undefined") return;
    localTimeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || "Local time";
    localUtcOffsetMinutes = -new Date().getTimezoneOffset();
  });

  $effect(() => {
    if (form && (form as { action?: string }).action === "toggleScheduledPlanStatus") {
      const status = (form as { status?: string }).status;
      toastStore.addToast({
        variant: "success",
        title: status === "scheduled" ? "Schedule resumed" : "Schedule paused",
      });
      invalidateAll();
    }
    if (form && "error" in form) {
      toastStore.addToast({
        variant: "error",
        title: (form as { error?: string }).error ?? "An error occurred",
      });
    }
  });

  const statusColors: Record<string, { bg: string; text: string }> = {
    active: { bg: "rgba(34, 197, 94, 0.1)", text: "#16a34a" },
    scheduled: { bg: "rgba(34, 197, 94, 0.1)", text: "#16a34a" },
    success: { bg: "rgba(34, 197, 94, 0.1)", text: "#16a34a" },
    pending: { bg: "rgba(234, 179, 8, 0.1)", text: "#ca8a04" },
    paused: { bg: "rgba(234, 179, 8, 0.1)", text: "#ca8a04" },
    failed: { bg: "rgba(239, 68, 68, 0.1)", text: "#dc2626" },
    validation_error: { bg: "rgba(239, 68, 68, 0.1)", text: "#dc2626" },
    cancelled: { bg: "rgba(239, 68, 68, 0.1)", text: "#dc2626" },
  };

  function getStatusColor(status: string) {
    return (
      statusColors[status?.toLowerCase()] ?? {
        bg: "rgba(148, 163, 184, 0.1)",
        text: "#64748b",
      }
    );
  }



  function formatScheduleText(plan: Plan): { text: string; title: string } {
    const cronSchedule = plan.cronSchedule?.trim();
    if (!cronSchedule) {
      return { text: "", title: "" };
    }

    return formatUtcCronScheduleForLocalDisplay(
      cronSchedule,
      localUtcOffsetMinutes,
      localTimeZone,
    );
  }

  function getScheduledStatusLabel(plan: Plan): "scheduled" | "paused" {
    return (plan.scheduleActive ?? Boolean(plan.cronSchedule))
      ? "scheduled"
      : "paused";
  }

  function getScheduledToggleTitle(statusLabel: "scheduled" | "paused"): string {
    return statusLabel === "scheduled"
      ? "Click to pause this schedule"
      : "Click to resume this schedule";
  }

  function getScheduledToggleAction(
    statusLabel: "scheduled" | "paused",
  ): "activate" | "deactivate" {
    return statusLabel === "scheduled" ? "deactivate" : "activate";
  }

  const enhanceScheduledStatusToggle: SubmitFunction = ({ formData }) => {
    pendingScheduleToggleId = formData.get("planId")?.toString() ?? null;

    return async ({ update }) => {
      try {
        await update({ reset: false });
      } finally {
        pendingScheduleToggleId = null;
      }
    };
  };
</script>

<section class="mx-auto max-w-5xl px-4 py-6 sm:px-6 sm:py-8">
  <div class="mb-4 flex items-center justify-between sm:mb-6">
    <h1 class="text-xl font-bold sm:text-2xl" style="color: var(--color-text);">
      Scheduled DAGs
    </h1>
  </div>

  {#if error}
    <div
      class="mb-4 rounded-lg p-4"
      style="background-color: rgba(239, 68, 68, 0.1); color: #dc2626;"
    >
      {error}
    </div>
  {/if}

  <section
    class="overflow-hidden rounded-[1.25rem] border"
    style="
      border-color: color-mix(in srgb, var(--color-primary) 18%, var(--color-border));
      background:
        linear-gradient(135deg, color-mix(in srgb, var(--color-primary) 10%, transparent), transparent 45%),
        var(--color-bg);
    "
  >
    <div
      class="flex flex-col gap-3 border-b px-4 py-4 sm:flex-row sm:items-end sm:justify-between sm:px-5"
      style="border-color: color-mix(in srgb, var(--color-primary) 14%, var(--color-border));"
    >
      <div>
        <p
          class="text-[0.7rem] font-semibold uppercase tracking-[0.24em]"
          style="color: var(--color-primary);"
        >
          Scheduled
        </p>
        <h2 class="mt-1 text-lg font-semibold" style="color: var(--color-text);">
          Scheduled DAGs
        </h2>
        <p class="mt-1 text-sm" style="color: var(--color-text-secondary);">
          Live from `dags.getScheduled()`. Click a status chip to pause or resume.
        </p>
      </div>
      <div
        class="inline-flex items-center rounded-full px-3 py-1 text-xs font-medium"
        style="
          background-color: color-mix(in srgb, var(--color-primary) 12%, transparent);
          color: var(--color-text);
        "
      >
        {scheduledPlans.length} {scheduledPlans.length === 1 ? "scheduled dag" : "scheduled dags"}
      </div>
    </div>

    {#if scheduledPlans.length === 0}
      <div class="px-4 py-10 text-center sm:px-5">
        <p class="text-sm font-medium" style="color: var(--color-text-secondary);">
          No scheduled DAGs found.
        </p>
      </div>
    {:else}
      <div class="space-y-3 p-4 sm:hidden">
        {#each scheduledPlans as plan}
          {@const statusLabel = getScheduledStatusLabel(plan)}
          {@const scheduleDisplay = formatScheduleText(plan)}
          {@const isTogglePending = pendingScheduleToggleId === plan.id}
          <div
            class="rounded-xl border p-4"
            style="border-color: var(--color-border); background-color: color-mix(in srgb, var(--color-bg) 88%, white 12%);"
          >
            <div class="flex items-start justify-between gap-3">
              <div class="min-w-0">
                <a
                  href="/plans/{plan.id}"
                  class="block truncate text-sm font-semibold"
                  style="color: var(--color-text);"
                >
                  {plan.dagTitle || "Untitled Plan"}
                </a>
                <p class="mt-1 truncate text-xs" style="color: var(--color-text-secondary);">
                  {plan.id}
                </p>
              </div>
              <form
                method="POST"
                action="?/toggleScheduledPlanStatus"
                use:enhance={enhanceScheduledStatusToggle}
              >
                <input type="hidden" name="planId" value={plan.id} />
                <input
                  type="hidden"
                  name="scheduleAction"
                  value={getScheduledToggleAction(statusLabel)}
                />
                <button
                  type="submit"
                  class="rounded-full px-2.5 py-1 text-[0.7rem] font-medium capitalize transition-opacity disabled:cursor-not-allowed disabled:opacity-70"
                  style="
                    background-color: {getStatusColor(statusLabel).bg};
                    color: {getStatusColor(statusLabel).text};
                  "
                  disabled={isTogglePending}
                  aria-label={getScheduledToggleTitle(statusLabel)}
                  title={getScheduledToggleTitle(statusLabel)}
                >
                  {isTogglePending ? "Updating..." : statusLabel}
                </button>
              </form>
            </div>
            <dl class="mt-4 grid grid-cols-2 gap-3 text-sm">
              <div>
                <dt class="text-xs uppercase tracking-wide" style="color: var(--color-text-secondary);">
                  Cron (UTC)
                </dt>
                <dd class="mt-1 font-mono text-xs" style="color: var(--color-text);">
                  {plan.cronSchedule ?? "—"}
                </dd>
              </div>

              <div class="col-span-2">
                <dt class="text-xs uppercase tracking-wide" style="color: var(--color-text-secondary);">
                  Local time
                </dt>
                <dd
                  class="mt-1 text-sm"
                  style="color: var(--color-text);"
                  title={scheduleDisplay.title}
                >
                  {scheduleDisplay.text || "—"}
                </dd>
              </div>
            </dl>
          </div>
        {/each}
      </div>

      <div class="hidden overflow-x-auto sm:block">
        <table class="min-w-full text-left text-sm">
          <thead>
            <tr style="color: var(--color-text-secondary);">
              <th class="px-5 py-3 font-medium">DAG</th>
              <th class="px-5 py-3 font-medium">Status</th>
              <th class="px-5 py-3 font-medium">Cron (UTC)</th>
              <th class="px-5 py-3 font-medium">Local time</th>

            </tr>
          </thead>
          <tbody>
            {#each scheduledPlans as plan}
              {@const statusLabel = getScheduledStatusLabel(plan)}
              {@const scheduleDisplay = formatScheduleText(plan)}
              {@const isTogglePending = pendingScheduleToggleId === plan.id}
              <tr
                class="align-top"
                style="border-top: 1px solid color-mix(in srgb, var(--color-primary) 10%, var(--color-border));"
              >
                <td class="px-5 py-4">
                  <a
                    href="/plans/{plan.id}"
                    class="block max-w-[16rem] truncate font-semibold"
                    style="color: var(--color-text);"
                  >
                    {plan.dagTitle || "Untitled Plan"}
                  </a>
                  <a
                    href="/runs/{plan.id}"
                    class="mt-1 inline-flex text-xs"
                    style="color: var(--color-primary);"
                  >
                    View runs
                  </a>
                </td>
                <td class="px-5 py-4">
                  <form
                    method="POST"
                    action="?/toggleScheduledPlanStatus"
                    use:enhance={enhanceScheduledStatusToggle}
                    class="inline-flex"
                  >
                    <input type="hidden" name="planId" value={plan.id} />
                    <input
                      type="hidden"
                      name="scheduleAction"
                      value={getScheduledToggleAction(statusLabel)}
                    />
                    <button
                      type="submit"
                      class="rounded-full px-2.5 py-1 text-xs font-medium capitalize transition-opacity disabled:cursor-not-allowed disabled:opacity-70"
                      style="
                        background-color: {getStatusColor(statusLabel).bg};
                        color: {getStatusColor(statusLabel).text};
                      "
                      disabled={isTogglePending}
                      aria-label={getScheduledToggleTitle(statusLabel)}
                      title={getScheduledToggleTitle(statusLabel)}
                    >
                      {isTogglePending ? "Updating..." : statusLabel}
                    </button>
                  </form>
                </td>
                <td class="px-5 py-4">
                  <code class="font-mono text-xs" style="color: var(--color-text);">
                    {plan.cronSchedule ?? "—"}
                  </code>
                </td>

                <td class="px-5 py-4" style="color: var(--color-text);" title={scheduleDisplay.title}>
                  {scheduleDisplay.text || "—"}
                </td>

              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    {/if}
  </section>
</section>
