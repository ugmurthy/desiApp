import type { PageServerLoad, Actions } from './$types';
import { redirect, fail } from '@sveltejs/kit';
import { createApiClient } from '$lib/server/api';

const artifactToolNames = new Set(['writeFile', 'readFile', 'write_file', 'read_file']);
const artifactPathKeys = [
        'filePath',
        'file_path',
        'artifact',
        'artifactPath',
        'artifactPaths',
        'artifact_path',
        'artifact_paths',
        'fullPath',
        'full_path',
        'sourcePath',
        'source_path',
        'inputPath',
        'input_path',
        'file',
        'filename',
        'targetPath',
        'outputPath'
];

const genericArtifactPathKeys = ['path'];

const artifactContentKeys = [
        'content',
        'data',
        'body',
        'text',
        'markdown',
        'result',
        'output',
        'value',
        'fileContent',
        'file_content'
];

function isRecord(value: unknown): value is Record<string, unknown> {
        return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function resolveToolName(record: Record<string, unknown>): string | null {
        const directCandidates = [
                record.tool,
                record.toolName,
                record.tool_name,
                record.toolOrPromptName,
                record.tool_or_prompt_name,
                record.toolOrPrompt,
                record.prompt,
                record.promptName,
                record.prompt_name,
                record.name
        ];

        for (const candidate of directCandidates) {
                if (typeof candidate === 'string') return candidate;
                if (isRecord(candidate)) {
                        const nestedName = candidate.name ?? candidate.toolName ?? candidate.prompt;
                        if (typeof nestedName === 'string') return nestedName;
                }
        }

        return null;
}

function collectArtifactPathsFromValue(
        value: unknown,
        allowGenericPath: boolean,
        depth = 0
): string[] {
        console.log('collectArtifactPathsFromValue', value, allowGenericPath, depth);   
        if (depth > 4 || value == null) return [];
        if (Array.isArray(value)) {
                return value.flatMap((item) =>
                        collectArtifactPathsFromValue(item, allowGenericPath, depth + 1)
                );
        }
        if (!isRecord(value)) return [];

        const paths: string[] = [];
        const allowedKeys = allowGenericPath
                ? [...artifactPathKeys, ...genericArtifactPathKeys]
                : artifactPathKeys;

        for (const [key, entry] of Object.entries(value)) {
                if (!allowedKeys.includes(key)) continue;
                if (typeof entry === 'string' && entry.trim()) {
                        paths.push(entry.trim());
                } else if (Array.isArray(entry)) {
                        for (const item of entry) {
                                if (typeof item === 'string' && item.trim()) {
                                        paths.push(item.trim());
                                }
                        }
                }
        }

        for (const entry of Object.values(value)) {
                if (isRecord(entry) || Array.isArray(entry)) {
                        paths.push(...collectArtifactPathsFromValue(entry, allowGenericPath, depth + 1));
                }
        }

        return paths;
}

function hasArtifactSignals(record: Record<string, unknown>): boolean {
        return (
                'artifact' in record ||
                'artifacts' in record ||
                'artifactPath' in record ||
                'artifactPaths' in record ||
                'artifact_path' in record ||
                'artifact_paths' in record
        );
}

function normalizeArtifactPath(path: string): string | null {
        const trimmed = path.trim();
        if (!trimmed) return null;
        const artifactsMarker = '/artifacts/';
        if (trimmed.includes(artifactsMarker)) {
                const parts = trimmed.split(artifactsMarker);
                return parts[parts.length - 1] || null;
        }
        if (trimmed.startsWith('/')) {
                const segments = trimmed.split('/').filter(Boolean);
                return segments.length ? segments[segments.length - 1] : null;
        }
        return trimmed;
}

function collectArtifactPaths(payload: Record<string, unknown>): string[] {
        const rawSteps =
                (payload.sub_steps as unknown[]) ??
                (payload.subSteps as unknown[]) ??
                (payload.steps as unknown[]);
        if (!Array.isArray(rawSteps)) return [];

        const paths = new Set<string>();

        for (const step of rawSteps) {
                if (!isRecord(step)) continue;
                const toolName = resolveToolName(step);
                const allowGenericPath =
                        (toolName != null && artifactToolNames.has(toolName)) ||
                        hasArtifactSignals(step);
                const stepPaths = collectArtifactPathsFromValue(step, allowGenericPath);
                const paramCandidates = [
                        step.toolOrPromptParams,
                        step.toolParams,
                        step.params
                ];
                for (const candidate of paramCandidates) {
                        if (isRecord(candidate)) {
                                stepPaths.push(...collectArtifactPathsFromValue(candidate, allowGenericPath));
                        }
                }
                if (typeof step.result === 'string') {
                        try {
                                const parsed = JSON.parse(step.result) as unknown;
                                stepPaths.push(...collectArtifactPathsFromValue(parsed, allowGenericPath));
                        } catch {
                                // Ignore non-JSON result strings.
                        }
                }
                for (const path of stepPaths) {
                        const normalized = normalizeArtifactPath(path);
                        if (normalized) paths.add(normalized);
                }
	}

        return Array.from(paths);
}

function extractArtifactContent(payload: unknown): unknown {
        if (payload == null) return null;
        if (typeof payload === 'string') return payload;
        if (isRecord(payload)) {
                if (isRecord(payload.artifact) && 'content' in payload.artifact) {
                        return (payload.artifact as Record<string, unknown>).content;
                }
                for (const key of artifactContentKeys) {
                        const value = payload[key];
                        if (typeof value === 'string') return value;
                        if (value != null && key === 'content') return value;
                }
        }
        return payload;
}

export const load: PageServerLoad = async ({ cookies, params }) => {
	const token = cookies.get('auth_token');
	if (!token) {
		redirect(303, '/signin');
	}

	try {
		const client = createApiClient(token);
		const [result, dagDetails] = await Promise.all([
			client.dags.executionbyDagId({ id: params.id }),
			client.dags.getById({ id: params.id })
		]);
		return {
			plan: {
				dagId: (result.dagId as string) ?? params.id,
				dagTitle: (result.dagTitle as string) ?? 'Untitled Plan',
				dagStatus: (result.dagStatus as string) ?? 'unknown',
				executions: Array.isArray(result.executions) ? result.executions : []
			},
			dagDetails,
			error: null
		};
	} catch (err: unknown) {
		const error = err as { response?: { data?: { message?: string } } };
		return {
			plan: null,
			dagDetails: null,
			error: error.response?.data?.message || 'Failed to load plan details'
		};
	}
};

export const actions: Actions = {
	execute: async ({ cookies, params, request }) => {
		const token = cookies.get('auth_token');
		if (!token) {
			redirect(303, '/signin');
		}

		const formData = await request.formData();
		const body: Record<string, unknown> = {};
		const provider = formData.get('provider')?.toString()?.trim();
		const model = formData.get('model')?.toString()?.trim();
		if (provider) body.provider = provider;
		if (model) body.model = model;

		try {
			const client = createApiClient(token);
			const result = await client.dags.execute({
				id: params.id,
				body: Object.keys(body).length > 0 ? body : undefined
			});
			const executionId = (result as { executionId?: string }).executionId ?? (result as { id?: string }).id;
			return { status: 'executed', executionId };
		} catch (err: unknown) {
			const error = err as { response?: { data?: { message?: string } } };
			return fail(500, {
				error: error.response?.data?.message || 'Failed to execute plan'
			});
		}
	},

	delete: async ({ cookies, params }) => {
		const token = cookies.get('auth_token');
		if (!token) {
			redirect(303, '/signin');
		}

		try {
			const client = createApiClient(token);
			await client.dags.deleteById({ id: params.id });
			return { status: 'deleted' };
		} catch (err: unknown) {
			const error = err as { response?: { data?: { message?: string } } };
			return fail(500, {
				error: error.response?.data?.message || 'Failed to delete plan'
			});
		}
	},

	executionDetails: async ({ cookies, request }) => {
		const token = cookies.get('auth_token');
		if (!token) {
			redirect(303, '/signin');
		}

		const formData = await request.formData();
		const executionId = formData.get('executionId')?.toString();
		if (!executionId) {
			return fail(400, { error: 'Missing execution ID', executionAction: 'details' });
		}

		try {
			const client = createApiClient(token);
			const details = await client.executions.getById({ id: executionId });
			return { executionAction: 'details', executionId, payload: details };
		} catch (err: unknown) {
			const error = err as { response?: { data?: { message?: string } } };
			return fail(500, {
				error: error.response?.data?.message || 'Failed to load execution details',
				executionAction: 'details'
			});
		}
	},

        executionSteps: async ({ cookies, request }) => {
		const token = cookies.get('auth_token');
		if (!token) {
			redirect(303, '/signin');
		}

		const formData = await request.formData();
		const executionId = formData.get('executionId')?.toString();
		if (!executionId) {
			return fail(400, { error: 'Missing execution ID', executionAction: 'steps' });
		}

		try {
			const client = createApiClient(token);
			const details = await client.executions.getSubSteps({ id: executionId });
			return { executionAction: 'steps', executionId, payload: details };
		} catch (err: unknown) {
			const error = err as { response?: { data?: { message?: string } } };
			return fail(500, {
				error: error.response?.data?.message || 'Failed to load execution steps',
				executionAction: 'steps'
			});
		}
        },

        executionArtifacts: async ({ cookies, request }) => {
                const token = cookies.get('auth_token');
                if (!token) {
                        redirect(303, '/signin');
                }

                const formData = await request.formData();
                const executionId = formData.get('executionId')?.toString();
                if (!executionId) {
                        return fail(400, { error: 'Missing execution ID', executionAction: 'artifacts' });
                }

                try {
                        const client = createApiClient(token);
                        const stepsPayload = await client.executions.getSubSteps({ id: executionId });
                        const paths = collectArtifactPaths(stepsPayload);
                        const artifacts = await Promise.all(
                                paths.map(async (path) => {
                                        try {
                                                const payload = await client.artifacts({ path });
                                                return { path, content: extractArtifactContent(payload) };
                                        } catch (err: unknown) {
                                                const error = err as { response?: { data?: { message?: string } } };
                                                return {
                                                        path,
                                                        error: error.response?.data?.message || 'Failed to load artifact'
                                                };
                                        }
                                })
                        );
                        return {
                                executionAction: 'artifacts',
                                executionId,
                                artifacts,
                                stepsPayload: paths.length > 0 ? stepsPayload : null
                        };
                } catch (err: unknown) {
                        const error = err as { response?: { data?: { message?: string } } };
                        return fail(500, {
                                error: error.response?.data?.message || 'Failed to load execution artifacts',
                                executionAction: 'artifacts'
                        });
                }
        },

        executionStats: async ({ cookies, request }) => {
                const token = cookies.get('auth_token');
                if (!token) {
                        redirect(303, '/signin');
                }

                const formData = await request.formData();
                const executionId = formData.get('executionId')?.toString();
                if (!executionId) {
                        return fail(400, { error: 'Missing execution ID', executionAction: 'stats' });
                }

                try {
                        const client = createApiClient(token);
                        const payload = await client.costs.getExecutionsById({ id: executionId });
                        return { executionAction: 'stats', executionId, payload };
                } catch (err: unknown) {
                        const error = err as { response?: { data?: { message?: string } } };
                        return fail(500, {
                                error: error.response?.data?.message || 'Failed to load execution stats',
                                executionAction: 'stats'
                        });
                }
        },

        executionDelete: async ({ cookies, request }) => {
		const token = cookies.get('auth_token');
		if (!token) {
			redirect(303, '/signin');
		}

		const formData = await request.formData();
		const executionId = formData.get('executionId')?.toString();
		if (!executionId) {
			return fail(400, { error: 'Missing execution ID', executionAction: 'delete' });
		}

		try {
			const client = createApiClient(token);
			await client.executions.deleteById({ id: executionId });
			return { executionAction: 'delete', executionId };
		} catch (err: unknown) {
			const error = err as { response?: { data?: { message?: string } } };
			return fail(500, {
				error: error.response?.data?.message || 'Failed to delete execution',
				executionAction: 'delete'
			});
		}
	}
};
