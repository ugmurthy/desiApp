import cronstrue from 'cronstrue';

export interface CronScheduleDisplay {
        text: string;
        title: string;
}

export interface CronScheduleSubmission {
        cronScheduleUtc: string | null;
        error: string | null;
}

interface ConvertedCronResult {
        expression: string;
        converted: boolean;
}

function normalizeModulo(value: number, modulo: number): number {
        return ((value % modulo) + modulo) % modulo;
}

function parseCronPartAsNumber(part: string, min: number, max: number): number | null {
        if (!/^\d+$/.test(part)) return null;
        const numeric = Number(part);
        if (!Number.isInteger(numeric) || numeric < min || numeric > max) return null;
        return numeric;
}

function parseDayOfWeekValue(value: string): number | null {
        const normalized = value.trim().toUpperCase();
        const dayMap: Record<string, number> = {
                SUN: 0,
                MON: 1,
                TUE: 2,
                WED: 3,
                THU: 4,
                FRI: 5,
                SAT: 6
        };

        if (normalized in dayMap) {
                return dayMap[normalized];
        }

        if (!/^\d+$/.test(normalized)) return null;
        const numeric = Number(normalized);
        if (!Number.isInteger(numeric) || numeric < 0 || numeric > 7) return null;
        return numeric === 7 ? 0 : numeric;
}

function expandDayRange(start: number, end: number): number[] {
        if (start <= end) {
                return Array.from({ length: end - start + 1 }, (_, index) => start + index);
        }

        const tail = Array.from({ length: 7 - start }, (_, index) => start + index);
        const head = Array.from({ length: end + 1 }, (_, index) => index);
        return [...tail, ...head];
}

function shiftDayOfWeekField(dayOfWeek: string, dayShift: number): string | null {
        if (dayShift === 0 || dayOfWeek === '*') return dayOfWeek;
        if (dayOfWeek.includes('/') || dayOfWeek.includes('#') || dayOfWeek.includes('L')) {
                return null;
        }

        const shiftedDays = new Set<number>();
        const tokens = dayOfWeek.split(',').map((token) => token.trim()).filter(Boolean);
        if (tokens.length === 0) return null;

        for (const token of tokens) {
                if (token.includes('-')) {
                        const [startRaw, endRaw] = token.split('-');
                        const start = parseDayOfWeekValue(startRaw ?? '');
                        const end = parseDayOfWeekValue(endRaw ?? '');
                        if (start === null || end === null) return null;

                        for (const day of expandDayRange(start, end)) {
                                shiftedDays.add(normalizeModulo(day + dayShift, 7));
                        }
                        continue;
                }

                const parsed = parseDayOfWeekValue(token);
                if (parsed === null) return null;
                shiftedDays.add(normalizeModulo(parsed + dayShift, 7));
        }

        if (shiftedDays.size === 0) return null;
        return [...shiftedDays].sort((left, right) => left - right).join(',');
}

function convertUtcCronExpressionToLocal(cronExpression: string, localOffsetMinutes: number): ConvertedCronResult {
        const parts = cronExpression.trim().split(/\s+/);
        if (parts.length !== 5) {
                return { expression: cronExpression, converted: false };
        }

        const [minutePart, hourPart, dayOfMonthPart, monthPart, dayOfWeekPart] = parts;
        const minute = parseCronPartAsNumber(minutePart, 0, 59);
        const hour = parseCronPartAsNumber(hourPart, 0, 23);
        if (minute === null || hour === null) {
                return { expression: cronExpression, converted: false };
        }

        const totalLocalMinutes = hour * 60 + minute + localOffsetMinutes;
        const dayShift = Math.floor(totalLocalMinutes / 1440);
        const normalizedDayMinutes = normalizeModulo(totalLocalMinutes, 1440);
        const localHour = Math.floor(normalizedDayMinutes / 60);
        const localMinute = normalizedDayMinutes % 60;

        // Day/month fields can cross boundaries after timezone shifts.
        // Convert only when we can do it deterministically without changing semantics.
        if (dayShift !== 0 && (dayOfMonthPart !== '*' || monthPart !== '*')) {
                return { expression: cronExpression, converted: false };
        }

        const shiftedDayOfWeek = shiftDayOfWeekField(dayOfWeekPart, dayShift);
        if (shiftedDayOfWeek === null) {
                return { expression: cronExpression, converted: false };
        }

        return {
                expression: `${localMinute} ${localHour} ${dayOfMonthPart} ${monthPart} ${shiftedDayOfWeek}`,
                converted: true
        };
}

function toHumanReadableCron(cronExpression: string): string {
        try {
                return cronstrue.toString(cronExpression, {
                        throwExceptionOnParseError: true,
                        use24HourTimeFormat: false
                });
        } catch {
                return cronExpression;
        }
}

export function formatUtcCronScheduleForLocalDisplay(
        cronExpression: string,
        localOffsetMinutes: number,
        localTimeZone: string
): CronScheduleDisplay {
        const cron = cronExpression.trim();
        if (!cron) {
                return { text: '', title: '' };
        }

        const converted = convertUtcCronExpressionToLocal(cron, localOffsetMinutes);
        if (!converted.converted) {
                const utcText = toHumanReadableCron(cron);
                return {
                        text: `${utcText} (UTC)`,
                        title: `UTC cron: ${cron}`
                };
        }

        const localText = toHumanReadableCron(converted.expression);
        return {
                text: `${localText} (${localTimeZone})`,
                title: `UTC cron: ${cron}`
        };
}

export function convertLocalCronToUtcForSubmission(
        cronExpression: string,
        localOffsetMinutes: number
): CronScheduleSubmission {
        const cron = cronExpression.trim();
        if (!cron) {
                return {
                        cronScheduleUtc: null,
                        error: null
                };
        }

        const converted = convertUtcCronExpressionToLocal(cron, -localOffsetMinutes);
        if (!converted.converted) {
                return {
                        cronScheduleUtc: null,
                        error: 'Unsupported cron format. Use 5-part cron with fixed numeric minute and hour (example: 30 9 * * 1-5).'
                };
        }

        return {
                cronScheduleUtc: converted.expression,
                error: null
        };
}
