import { generateBlueprintMermaid, type SubTask } from '$lib/utils/mermaid';
import { Marked } from 'marked';
import DOMPurify from 'isomorphic-dompurify';

export interface Execution {
	id: string;
	status: string;
}

export interface Plan {
	dagId: string;
	dagTitle: string;
	dagStatus: string;
	executions: Execution[];
}

export interface UsageStats {
	promptTokens?: number;
	completionTokens?: number;
	totalTokens?: number;
}

export interface GenerationStats {
	latency?: number;
	model?: string;
	generation_time?: number;
	total_cost?: number;
}

export interface PlanningAttempts {
	attempt?: number;
	generationStats: GenerationStats;
	usage?: UsageStats;
}

export interface PlanMetadataResult {
	entities?: Record<string, unknown>[];
	sub_tasks?: Record<string, unknown>[];
	synthesis_plan?: Record<string, unknown> | string | null;
	validation?: Record<string, unknown> | null;
	clarification_query?: string | Record<string, unknown> | null;
}

export interface PlanMetadata {
	goalText?: string;
	result?: PlanMetadataResult;
	planningTotalUsage?: UsageStats | null;
	planningAttempts?: PlanningAttempts[];
	costUsd?: number | null;
	planningTotalCostUsd?: string | number | null;
}

const statusColors: Record<string, { bg: string; text: string }> = {
	active: { bg: 'rgba(34, 197, 94, 0.1)', text: '#16a34a' },
	completed: { bg: 'rgba(34, 197, 94, 0.1)', text: '#16a34a' },
	pending: { bg: 'rgba(234, 179, 8, 0.1)', text: '#ca8a04' },
	paused: { bg: 'rgba(234, 179, 8, 0.1)', text: '#ca8a04' },
	failed: { bg: 'rgba(239, 68, 68, 0.1)', text: '#dc2626' },
	cancelled: { bg: 'rgba(239, 68, 68, 0.1)', text: '#dc2626' },
};

const defaultStatusColor = { bg: 'rgba(148, 163, 184, 0.1)', text: '#64748b' };

export function getStatusColor(status: string) {
	return statusColors[status?.toLowerCase()] ?? defaultStatusColor;
}

export function parseSSEEvents(
	chunk: string,
	buffer: string,
): { events: { type: string; data: string }[]; remaining: string } {
	const text = buffer + chunk;
	const events: { type: string; data: string }[] = [];
	const blocks = text.split('\n\n');
	const remaining = blocks.pop() ?? '';

	for (const block of blocks) {
		if (!block.trim()) continue;
		let eventType = 'message';
		const dataLines: string[] = [];
		for (const line of block.split('\n')) {
			if (line.startsWith('event:')) {
				eventType = line.slice(6).trim();
			} else if (line.startsWith('data:')) {
				dataLines.push(line.slice(5).trim());
			}
		}
		if (dataLines.length > 0) {
			events.push({ type: eventType, data: dataLines.join('\n') });
		}
	}

	return { events, remaining };
}

const marked = new Marked();

export function createPlanMetadata(dagDetails: Record<string, unknown> | null) {
	const metadata = $derived(
		(dagDetails?.metadata ?? null) as PlanMetadata | null,
	);

	const goalHtml = $derived.by(() => {
		
		const goal = metadata?.goalText;
		
		if (typeof goal !== 'string' || !goal) return '';
		const raw = marked.parse(goal, { async: false }) as string;
		return DOMPurify.sanitize(raw);
	});

	const entities = $derived(
		(Array.isArray(metadata?.result?.entities)
			? metadata.result.entities
			: []) as Record<string, unknown>[],
	);

	const subTasks = $derived(
		(Array.isArray(metadata?.result?.sub_tasks)
			? metadata.result.sub_tasks
			: []) as Record<string, unknown>[],
	);

	const graphSubTasks = $derived.by(() => {
		return subTasks
			.map((task, index) => {
				const idValue =
					typeof task.id === 'string'
						? task.id
						: typeof task.taskId === 'string'
							? task.taskId
							: `task_${index + 1}`;
				const description =
					typeof task.description === 'string'
						? task.description
						: typeof task.title === 'string'
							? task.title
							: typeof task.name === 'string'
								? task.name
								: `Task ${index + 1}`;
				const dependenciesRaw = Array.isArray(task.dependencies)
					? task.dependencies
					: Array.isArray(task.depends_on)
						? task.depends_on
						: [];
				const dependencies = dependenciesRaw.filter(
					(dep): dep is string => typeof dep === 'string',
				);

				return { id: idValue, description, dependencies };
			})
			.filter((task) => task.id && task.description);
	});

	const blueprintMermaidCode = $derived.by(() => {
		if (graphSubTasks.length === 0) return '';
		return generateBlueprintMermaid(graphSubTasks as SubTask[]);
	});

	const synthesisPlan = $derived(
		(metadata?.result?.synthesis_plan ?? null) as
			| Record<string, unknown>
			| string
			| null,
	);

	const validation = $derived(
		(metadata?.result?.validation ?? null) as Record<string, unknown> | null,
	);

	const clarificationQuery = $derived(
		(metadata?.result?.clarification_query ?? null) as
			| string
			| Record<string, unknown>
			| null,
	);

	const usage = $derived(
		(metadata?.planningTotalUsage ?? null) as UsageStats | null,
	);

	const planningAttempts = $derived(
		(Array.isArray(metadata?.planningAttempts)
			? metadata.planningAttempts
			: []) as PlanningAttempts[],
	);

	const costUsd = $derived((metadata?.costUsd ?? null) as number | null);

	const totalCost = $derived.by(() => {
		if (metadata?.planningTotalCostUsd == null) return null;
		const value =
			typeof metadata.planningTotalCostUsd === 'number'
				? metadata.planningTotalCostUsd
				: parseFloat(metadata.planningTotalCostUsd);
		return Number.isFinite(value) ? value : null;
	});

	return {
		get metadata() { return metadata; },
		get goalHtml() { return goalHtml; },
		get entities() { return entities; },
		get subTasks() { return subTasks; },
		get graphSubTasks() { return graphSubTasks; },
		get blueprintMermaidCode() { return blueprintMermaidCode; },
		get synthesisPlan() { return synthesisPlan; },
		get validation() { return validation; },
		get clarificationQuery() { return clarificationQuery; },
		get usage() { return usage; },
		get planningAttempts() { return planningAttempts; },
		get costUsd() { return costUsd; },
		get totalCost() { return totalCost; },
	};
}

export function renderMarkdown(value: string): string {
	const raw = marked.parse(value, { async: false }) as string;
	return DOMPurify.sanitize(raw);
}
