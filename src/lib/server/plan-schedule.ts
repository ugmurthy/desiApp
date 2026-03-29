interface ScheduleDetails {
        cronSchedule?: string;
        timezone?: string;
        scheduleActive?: boolean;
}

interface DagsServiceLike {
        getScheduled(options?: { signal?: AbortSignal }): Promise<Record<string, unknown>>;
        getById(params: { id: string }): Promise<Record<string, unknown>>;
}

interface ApiClientLike {
        dags: DagsServiceLike;
}

type DagRecord = Record<string, unknown>;

function getDagId(dag: DagRecord): string | undefined {
        const id = typeof dag.id === 'string' ? dag.id : undefined;
        if (id) return id;
        return typeof dag.dagId === 'string' ? dag.dagId : undefined;
}

function getString(value: unknown): string | undefined {
        if (typeof value !== 'string') return undefined;
        const trimmed = value.trim();
        return trimmed.length > 0 ? trimmed : undefined;
}

function getBoolean(value: unknown): boolean | undefined {
        return typeof value === 'boolean' ? value : undefined;
}

function getObject(value: unknown): Record<string, unknown> | undefined {
        if (typeof value !== 'object' || value === null) return undefined;
        return value as Record<string, unknown>;
}

function extractTimezoneFromDescription(description: string | undefined): string | undefined {
        if (!description) return undefined;

        const ianaMatch = description.match(/\b[A-Za-z][A-Za-z0-9_+-]*\/[A-Za-z0-9_+-]+(?:\/[A-Za-z0-9_+-]+)?\b/);
        if (ianaMatch?.[0]) return ianaMatch[0];

        const utcMatch = description.match(/\b(?:UTC|GMT)(?:[+-]\d{1,2}(?::?\d{2})?)?\b/i);
        if (utcMatch?.[0]) return utcMatch[0].toUpperCase();

        return undefined;
}

function getTimezoneFromMetadata(dag: DagRecord): string | undefined {
        const metadata = getObject(dag.metadata);
        if (!metadata) return undefined;

        const direct = getString(metadata.timezone) ?? getString(metadata.timeZone);
        if (direct) return direct;

        const schedule = getObject(metadata.schedule);
        const scheduleTimezone = schedule
                ? getString(schedule.timezone) ?? getString(schedule.timeZone)
                : undefined;
        if (scheduleTimezone) return scheduleTimezone;

        const cron = getObject(metadata.cron);
        const cronTimezone = cron
                ? getString(cron.timezone) ?? getString(cron.timeZone)
                : undefined;

        return cronTimezone;
}

function getDagArray(value: unknown): DagRecord[] {
        if (!Array.isArray(value)) return [];
        return value.filter((item): item is DagRecord => typeof item === 'object' && item !== null);
}

export function extractDags(result: Record<string, unknown>): DagRecord[] {
        return getDagArray(result.dags);
}

export function extractHasMore(result: Record<string, unknown>): boolean {
        if (typeof result.hasMore === 'boolean') return result.hasMore;
        const pagination = result.pagination;
        if (typeof pagination !== 'object' || pagination === null) return false;
        return typeof (pagination as { hasMore?: unknown }).hasMore === 'boolean'
                ? Boolean((pagination as { hasMore: boolean }).hasMore)
                : false;
}

function getScheduleDetails(dag: DagRecord): ScheduleDetails {
        const cronSchedule = getString(dag.cronSchedule);
        const timezone =
                getString(dag.timezone) ??
                getTimezoneFromMetadata(dag) ??
                extractTimezoneFromDescription(getString(dag.scheduleDescription));
        const scheduleActive = getBoolean(dag.scheduleActive) ?? Boolean(cronSchedule);

        return { cronSchedule, timezone, scheduleActive };
}

async function loadScheduledMap(
        client: ApiClientLike,
        scheduledDags?: DagRecord[]
): Promise<Map<string, ScheduleDetails>> {
        try {
                const dags = scheduledDags ?? extractDags(await client.dags.getScheduled());
                const scheduledById = new Map<string, ScheduleDetails>();

                for (const dag of dags) {
                        const id = getDagId(dag);
                        if (!id) continue;

                        scheduledById.set(id, getScheduleDetails(dag));
                }

                return scheduledById;
        } catch {
                return new Map();
        }
}

async function loadMissingTimezones(
        client: ApiClientLike,
        dagIds: string[]
): Promise<Map<string, string>> {
        if (dagIds.length === 0) return new Map();

        const uniqueDagIds = [...new Set(dagIds)];
        const timezoneEntries = await Promise.all(
                uniqueDagIds.map(async (id) => {
                        try {
                                const dag = await client.dags.getById({ id });
                                const timezone = getString(dag.timezone);
                                return timezone ? ([id, timezone] as const) : null;
                        } catch {
                                return null;
                        }
                })
        );

        return new Map(
                timezoneEntries.filter(
                        (entry): entry is readonly [string, string] => entry !== null
                )
        );
}

export async function enrichPlansWithScheduleDetails(
        client: ApiClientLike,
        dags: DagRecord[],
        options?: { scheduledDags?: DagRecord[] }
): Promise<DagRecord[]> {
        if (dags.length === 0) return dags;

        const scheduledById = await loadScheduledMap(client, options?.scheduledDags);

        const merged = dags.map((dag) => {
                const id = getDagId(dag);
                if (!id) return dag;

                const scheduled = scheduledById.get(id);
                const currentCron = getString(dag.cronSchedule);
                const currentTimezone = getString(dag.timezone) ?? getTimezoneFromMetadata(dag);
                const currentScheduleActive = getBoolean(dag.scheduleActive);

                const cronSchedule = currentCron ?? scheduled?.cronSchedule;
                const timezone = currentTimezone ?? scheduled?.timezone;
                const scheduleActive =
                        currentScheduleActive ??
                        scheduled?.scheduleActive ??
                        (cronSchedule ? true : undefined);

                return {
                        ...dag,
                        cronSchedule: cronSchedule ?? null,
                        timezone: timezone ?? null,
                        scheduleActive: scheduleActive ?? false
                };
        });

        const missingTimezoneDagIds = merged
                .map((dag) => {
                        const id = getDagId(dag);
                        if (!id) return null;
                        const cronSchedule = getString(dag.cronSchedule);
                        const timezone = getString(dag.timezone);
                        const scheduleActive = getBoolean(dag.scheduleActive) ?? Boolean(cronSchedule);

                        if (!scheduleActive || !cronSchedule || timezone) return null;
                        return id;
                })
                .filter((id): id is string => id !== null);

        const timezoneById = await loadMissingTimezones(client, missingTimezoneDagIds);
        if (timezoneById.size === 0) return merged;

        return merged.map((dag) => {
                const id = getDagId(dag);
                if (!id) return dag;

                const timezone = getString(dag.timezone);
                if (timezone) return dag;

                const resolvedTimezone = timezoneById.get(id);
                if (!resolvedTimezone) return dag;

                return {
                        ...dag,
                        timezone: resolvedTimezone
                };
        });
}

export async function loadScheduledPlans(client: ApiClientLike): Promise<DagRecord[]> {
        const scheduledResult = await client.dags.getScheduled();
        const scheduledDags = extractDags(scheduledResult);
        return enrichPlansWithScheduleDetails(client, scheduledDags, { scheduledDags });
}
