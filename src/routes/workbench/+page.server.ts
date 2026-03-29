import type { Actions, PageServerLoad } from './$types';
import { Buffer } from 'node:buffer';
import { fail, redirect } from '@sveltejs/kit';
import { createApiClient } from '$lib/server/api';
import { env } from '$env/dynamic/private';

interface ExecutionSummary {
        id: string;
        status?: string;
        startedAt?: string;
}

interface AttachmentExtractionResult {
        attachmentContext: string;
        attachments: Record<string, unknown>[];
}

const MAX_ATTACHMENTS = 5;
const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024;
const MAX_TEXT_CHARS = 12_000;
const MAX_INLINE_BINARY_BYTES = 300_000;
const EXECUTION_ID_PATTERN = /^exec_[\w-]+$/;

const TEXT_EXTENSIONS = new Set([
        '.txt',
        '.md',
        '.csv',
        '.json',
        '.xml',
        '.yml',
        '.yaml',
        '.ts',
        '.tsx',
        '.js',
        '.jsx',
        '.html',
        '.css',
]);

const TERMINAL_EXECUTION_STATUSES = new Set([
        'completed',
        'success',
        'failed',
        'cancelled',
]);

function normalizeStatus(status: unknown): string {
        if (typeof status !== 'string') return '';
        return status.toLowerCase();
}

function toTimestamp(value: unknown): number {
        if (typeof value !== 'string') return 0;
        const parsed = Date.parse(value);
        return Number.isFinite(parsed) ? parsed : 0;
}

function getFileExtension(filename: string): string {
        const index = filename.lastIndexOf('.');
        if (index < 0) return '';
        return filename.slice(index).toLowerCase();
}

function isTextLikeFile(file: File): boolean {
        if (file.type.startsWith('text/')) return true;
        return TEXT_EXTENSIONS.has(getFileExtension(file.name));
}

function extractClarificationQuery(metadata: Record<string, unknown>): string | null {
        const result = (metadata.result ?? null) as Record<string, unknown> | null;
        const query = result?.clarification_query ?? result?.clarificationQuery;
        if (typeof query !== 'string') return null;
        const value = query.trim();
        return value.length > 0 ? value : null;
}

function extractGoalText(metadata: Record<string, unknown>): string {
        const goalText = metadata.goalText;
        if (typeof goalText === 'string' && goalText.trim().length > 0) {
                return goalText;
        }
        const goal = (metadata.goal ?? null) as Record<string, unknown> | null;
        const nestedGoalText = goal?.text;
        if (typeof nestedGoalText === 'string') {
                return nestedGoalText;
        }
        return '';
}

function isTerminalExecution(status: unknown): boolean {
        return TERMINAL_EXECUTION_STATUSES.has(normalizeStatus(status));
}

function normalizeExecutionId(value: unknown): string | null {
        if (typeof value !== 'string') return null;
        return EXECUTION_ID_PATTERN.test(value) ? value : null;
}

function getActiveExecutionId(executions: Record<string, unknown>[]): string | null {
        for (const execution of executions) {
                const id = execution.id;
                if (typeof id !== 'string' || id.length === 0) continue;
                if (!isTerminalExecution(execution.status)) {
                        return id;
                }
        }
        return null;
}

function toFileList(value: FormDataEntryValue[]): File[] {
        return value.filter((entry): entry is File => entry instanceof File && entry.size > 0);
}

async function extractAttachmentContext(files: File[]): Promise<AttachmentExtractionResult> {
        const contextSections: string[] = [];
        const attachments: Record<string, unknown>[] = [];

        for (const file of files) {
                if (file.size > MAX_FILE_SIZE_BYTES) {
                        throw new Error(`${file.name} exceeds the 5MB limit`);
                }

                const mimeType = file.type || 'application/octet-stream';
                const baseAttachment: Record<string, unknown> = {
                        name: file.name,
                        mimeType,
                        sizeBytes: file.size,
                };

                if (isTextLikeFile(file)) {
                        const text = await file.text();
                        const excerpt = text.slice(0, MAX_TEXT_CHARS);
                        attachments.push({
                                ...baseAttachment,
                                kind: 'text',
                                content: excerpt,
                                truncated: text.length > MAX_TEXT_CHARS,
                        });
                        contextSections.push(
                                [
                                        `#### ${file.name}`,
                                        '```text',
                                        excerpt,
                                        '```',
                                        text.length > MAX_TEXT_CHARS
                                                ? '_Content truncated for prompt safety._'
                                                : '',
                                ]
                                        .filter(Boolean)
                                        .join('\n')
                        );
                        continue;
                }

                const binaryAttachment: Record<string, unknown> = {
                        ...baseAttachment,
                        kind: 'binary',
                };

                if (file.size <= MAX_INLINE_BINARY_BYTES) {
                        const bytes = Buffer.from(await file.arrayBuffer());
                        binaryAttachment.encoding = 'base64';
                        binaryAttachment.content = bytes.toString('base64');
                } else {
                        binaryAttachment.note =
                                'File too large to inline in request payload; metadata only.';
                }

                attachments.push(binaryAttachment);
                contextSections.push(
                        `- ${file.name} (${mimeType}, ${(file.size / 1024).toFixed(1)} KB)`
                );
        }

        if (contextSections.length === 0) {
                return { attachmentContext: '', attachments: [] };
        }

        return {
                attachmentContext: [
                        '### User-Provided Attachments',
                        'Use the following attachment context while planning and executing this task.',
                        ...contextSections,
                ].join('\n\n'),
                attachments,
        };
}

async function loadExecutions(token: string, dagId: string): Promise<Record<string, unknown>[]> {
        const client = createApiClient(token);
        const result = await client.dags.executionbyDagId({ id: dagId });
        const rawExecutions = ((result as { executions?: unknown[] }).executions ?? []) as ExecutionSummary[];
        const enriched = await Promise.allSettled(
                rawExecutions.map(async (execution) => {
                        if (!execution.id) return execution as unknown as Record<string, unknown>;
                        const details = await client.executions.getById({ id: execution.id });
                        return {
                                ...execution,
                                ...details,
                        } as Record<string, unknown>;
                })
        );

        return enriched
                .map((item, index) => {
                        if (item.status === 'fulfilled') {
                                return item.value;
                        }
                        return rawExecutions[index] as unknown as Record<string, unknown>;
                })
                .filter((execution) => typeof execution.id === 'string' && execution.id.length > 0)
                .sort((left, right) => toTimestamp(right.startedAt) - toTimestamp(left.startedAt));
}

async function resolveExecutionId(token: string, dagId: string): Promise<string | null> {
        try {
                const executions = await loadExecutions(token, dagId);
                const activeExecutionId = getActiveExecutionId(executions);
                if (activeExecutionId) {
                        return activeExecutionId;
                }

                const firstExecutionId = executions[0]?.id;
                return typeof firstExecutionId === 'string' ? normalizeExecutionId(firstExecutionId) : null;
        } catch {
                return null;
        }
}

export const load: PageServerLoad = async ({ cookies, url }) => {
        const token = cookies.get('auth_token');
        if (!token) {
                redirect(303, '/signin?redirectTo=/workbench');
        }

        try {
                const client = createApiClient(token);
                const dagId = url.searchParams.get('dagId')?.trim() || null;
                const agentResult = await client.agents.list({ status: 'active' }).catch(() => ({ agents: [] }));
                const agentNames = (Array.isArray(agentResult.agents) ? agentResult.agents : [])
                        .map((agent: { name?: string }) => agent.name)
                        .filter((name: string | undefined): name is string => !!name);

                if (!dagId) {
                        return {
                        	dagId: null,
                        	agentNames,
                        	defaultAgentName: env.DEFAULT_AGENT_NAME || 'DecomposerV9',
                        	clarificationQuery: null,
                        	clarificationGoalText: '',
                        	executions: [],
                        	activeExecutionId: null,
                        	error: null,
                        };
                }

                const dag = await client.dags.getById({ id: dagId });
                const metadata = ((dag as { metadata?: Record<string, unknown> }).metadata ?? {}) as Record<
                        string,
                        unknown
                >;
                const clarificationQuery = extractClarificationQuery(metadata);
                const clarificationGoalText = extractGoalText(metadata);
                const executions = await loadExecutions(token, dagId);

                return {
                		dagId,
                		agentNames,
                		defaultAgentName: env.DEFAULT_AGENT_NAME || 'DecomposerV9',
                		clarificationQuery,
                		clarificationGoalText,
                		executions,
                		activeExecutionId: getActiveExecutionId(executions),
                		error: null,
                	};
        } catch (err: unknown) {
                const error = err as { response?: { data?: { message?: string } } };
                return {
                        dagId: null,
                        	agentNames: [],
                        	defaultAgentName: env.DEFAULT_AGENT_NAME || 'DecomposerV9',
                        	clarificationQuery: null,
                        	clarificationGoalText: '',
                        	executions: [],
                        	activeExecutionId: null,
                        	error: error.response?.data?.message || 'Failed to load workbench state',
                };
        }
};

export const actions: Actions = {
        createExecute: async ({ cookies, request }) => {
                const token = cookies.get('auth_token');
                if (!token) {
                        redirect(303, '/signin?redirectTo=/workbench');
                }

                const formData = await request.formData();
                const goalText = formData.get('goalText')?.toString()?.trim();
                const agentName = formData.get('agentName')?.toString()?.trim() || env.DEFAULT_AGENT_NAME || 'DecomposerV9';
                const attachmentFiles = toFileList(formData.getAll('attachments'));

                if (!goalText) {
                        return fail(400, { action: 'createExecute', error: 'Task text is required' });
                }

                if (attachmentFiles.length > MAX_ATTACHMENTS) {
                        return fail(400, {
                                action: 'createExecute',
                                error: `You can upload up to ${MAX_ATTACHMENTS} files per task`,
                        });
                }

                let attachmentContext = '';
                let attachments: Record<string, unknown>[] = [];
                try {
                        const extracted = await extractAttachmentContext(attachmentFiles);
                        attachmentContext = extracted.attachmentContext;
                        attachments = extracted.attachments;
                } catch (err: unknown) {
                        const message = err instanceof Error ? err.message : 'Failed to process uploaded files';
                        return fail(400, {
                                action: 'createExecute',
                                error: message,
                        });
                }

                const body: Record<string, unknown> = {
                        goalText: attachmentContext
                                ? `${goalText}\n\n---\n\n${attachmentContext}`
                                : goalText,
                        agentName,
                };

                const provider = formData.get('provider')?.toString()?.trim();
                const model = formData.get('model')?.toString()?.trim();
                const cronSchedule = formData.get('cronSchedule')?.toString()?.trim();

                if (provider) body.provider = provider;
                if (model) body.model = model;
                if (cronSchedule) {
                        body.cronSchedule = cronSchedule;
                        body.scheduleActive = true;
                }
                if (attachments.length > 0) body.attachments = attachments;

                try {
                        const client = createApiClient(token, { timeout: 0 });
                        	const result = await client.dags.createExecute({ body });
                        console.log('[createExecute] raw result:', JSON.stringify(result, null, 2));
                        const status = (result as { status?: string }).status;
                        const dagId = (result as { dagId?: string }).dagId ?? null;
                        const rawExecutionId =
                                (result as { executionId?: string }).executionId ??
                                (result as { id?: string }).id ??
                                null;
                        let executionId = normalizeExecutionId(rawExecutionId);
                        if (!executionId && dagId) {
                                executionId = await resolveExecutionId(token, dagId);
                        }
                        const clarificationQuery =
                        		(result as { clarificationQuery?: string }).clarificationQuery ??
                        		(result as { clarification_query?: string }).clarification_query ??
                        		null;
                        console.log('[createExecute] parsed:', { status, dagId, executionId, clarificationQuery });

                        	if (status === 'pending' || status === 'clarification_needed' || status === 'clarification_required') {
                        		console.log('[createExecute] returning PENDING path');
                        		return {
                        			action: 'createExecute',
                        			status: 'pending',
                        			dagId,
                        			executionId,
                        			clarificationQuery,
                        		};
                        	}

                        	console.log('[createExecute] returning SUCCESS path');
                        	return {
                        		action: 'createExecute',
                        		status: 'success',
                        		dagId,
                        		executionId,
                        		clarificationQuery,
                        	};
                } catch (err: unknown) {
                const error = err as { response?: { data?: { message?: string } } };
                return fail(500, {
                        action: 'createExecute',
                        error: error.response?.data?.message || 'Failed to create and execute task',
                });
                }
        },

        resumeClarification: async ({ cookies, request }) => {
                const token = cookies.get('auth_token');
                if (!token) {
                        redirect(303, '/signin?redirectTo=/workbench');
                }

                const formData = await request.formData();
                const dagId = formData.get('dagId')?.toString()?.trim();
                const userResponse = formData.get('userResponse')?.toString()?.trim();

                if (!dagId || !userResponse) {
                        return fail(400, {
                                action: 'resumeClarification',
                                error: 'Clarification response is required',
                        });
                }

                try {
                        const client = createApiClient(token);
                        const result = await client.dags.resumeClarification({
                                id: dagId,
                                body: { userResponse },
                        });
                        const status = (result as { status?: string }).status;
                        const rawExecutionId =
                                (result as { executionId?: string }).executionId ??
                                (result as { id?: string }).id ??
                                null;
                        let executionId = normalizeExecutionId(rawExecutionId);
                        if (!executionId) {
                                executionId = await resolveExecutionId(token, dagId);
                        }
                        const clarificationQuery =
                        	(result as { clarificationQuery?: string }).clarificationQuery ??
                        	(result as { clarification_query?: string }).clarification_query ??
                        	null;

                        	if (status === 'pending' || status === 'clarification_needed' || status === 'clarification_required') {
                        		return {
                        			action: 'resumeClarification',
                        			status: 'pending',
                        			dagId,
                        			executionId,
                        			clarificationQuery,
                        		};
                        	}

                        	// No further clarification needed — execute the DAG and stream events
                        	if (dagId && !executionId) {
                        		try {
                        			const execResult = await client.dags.execute({ id: dagId, body: {} });
                        			const rawExecId =
                        				(execResult as { executionId?: string }).executionId ??
                        				(execResult as { id?: string }).id ??
                        				null;
                        			executionId = normalizeExecutionId(rawExecId);
                        			if (!executionId) {
                        				executionId = await resolveExecutionId(token, dagId);
                        			}
                        		} catch (execErr: unknown) {
                        			console.error('[resumeClarification] execute failed:', execErr);
                        		}
                        	}

                        	return {
                        		action: 'resumeClarification',
                        		status: 'success',
                        		dagId,
                        		executionId,
                        		clarificationQuery,
                        	};
                } catch (err: unknown) {
                        const error = err as { response?: { data?: { message?: string } } };
                        return fail(500, {
                                action: 'resumeClarification',
                                error: error.response?.data?.message || 'Failed to submit clarification',
                        });
                }
        },

        viewArtifacts: async ({ cookies, request }) => {
                const token = cookies.get('auth_token');
                if (!token) {
                        redirect(303, '/signin?redirectTo=/workbench');
                }

                const formData = await request.formData();
                const executionId = formData.get('executionId')?.toString()?.trim();
                if (!executionId) {
                        return fail(400, {
                                action: 'viewArtifacts',
                                error: 'Execution ID is required',
                        });
                }

                try {
                        const client = createApiClient(token);
                        const payload = await client.executions.getSubSteps({ id: executionId }) as {
                                subSteps?: unknown[];
                                sub_steps?: unknown[];
                        };
                        const rawSteps = (payload.subSteps ?? payload.sub_steps ?? []) as Record<string, unknown>[];
                        const filePaths = rawSteps
                                .filter((step) => step.toolOrPromptName === 'writeFile' || step.toolOrPromptName === 'readFile')
                                .map((step) => (step.toolOrPromptParams as Record<string, unknown>)?.path as string)
                                .filter((path): path is string => Boolean(path));
                        const uniquePaths = [...new Set(filePaths)];

                        if (uniquePaths.length === 0) {
                                return { action: 'viewArtifacts', executionId, artifacts: [] };
                        }

                        const artifacts = await Promise.allSettled(
                                uniquePaths.map(async (path) => {
                                        const result = await client.artifacts({ path });
                                        return {
                                                path,
                                                content: (result as { artifact?: { content?: string } }).artifact?.content ?? null,
                                        };
                                })
                        );

                        const resolved = artifacts.map((item, index) =>
                                item.status === 'fulfilled'
                                        ? item.value
                                        : { path: uniquePaths[index], content: null }
                        );

                        return {
                                action: 'viewArtifacts',
                                executionId,
                                artifacts: resolved,
                        };
                } catch (err: unknown) {
                        const error = err as { response?: { data?: { message?: string } } };
                        return fail(500, {
                                action: 'viewArtifacts',
                                error: error.response?.data?.message || 'Failed to load artifacts',
                        });
                }
        },

        viewTrace: async ({ cookies, request }) => {
                const token = cookies.get('auth_token');
                if (!token) {
                        redirect(303, '/signin?redirectTo=/workbench');
                }

                const formData = await request.formData();
                const executionId = formData.get('executionId')?.toString()?.trim();
                if (!executionId) {
                        return fail(400, {
                                action: 'viewTrace',
                                error: 'Execution ID is required',
                        });
                }

                try {
                        const client = createApiClient(token);
                        const payload = await client.executions.getSubSteps({ id: executionId });
                        return {
                                action: 'viewTrace',
                                executionId,
                                payload,
                        };
                } catch (err: unknown) {
                        const error = err as { response?: { data?: { message?: string } } };
                        return fail(500, {
                                action: 'viewTrace',
                                error: error.response?.data?.message || 'Failed to load execution trace',
                        });
                }
        },
};
