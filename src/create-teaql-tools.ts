import { tool, type ToolSet } from 'ai';

import { TeaQLToolConfigurationError, TeaQLToolExecutionError } from './errors.js';
import type {
  AIToolOptions,
  AnyTeaQLCapability,
  CreateTeaQLToolsOptions,
  TeaQLToolRisk,
} from './types.js';

const TOOL_NAME = /^[A-Za-z][A-Za-z0-9_-]{0,63}$/;

export function createTeaQLTools(options: CreateTeaQLToolsOptions): ToolSet {
  const allowed = normalizeAllowlist(options.allow, options.capabilities);
  const tools: ToolSet = {};
  const seen = new Set<string>();

  for (const capability of options.capabilities) {
    validateCapability(capability, seen);
    seen.add(capability.name);
    if (!allowed.has(capability.name)) continue;

    const risk = capability.risk ?? 'read';
    const needsApproval = capability.needsApproval;
    const definition = {
      description: capability.description,
      inputSchema: capability.inputSchema,
      ...(capability.outputSchema === undefined
        ? {}
        : { outputSchema: capability.outputSchema }),
      metadata: {
        source: 'teaql',
        capability: capability.name,
        risk,
      },
      ...(needsApproval === undefined
        ? {}
        : {
            needsApproval:
              typeof needsApproval === 'function'
                ? (input: unknown) => needsApproval(input)
                : needsApproval,
          }),
      execute: (input: unknown, executionOptions: AIToolOptions) =>
        executeCapability(options, capability, risk, input, executionOptions),
    };

    tools[capability.name] = tool(definition);
  }

  return tools;
}

async function executeCapability(
  options: CreateTeaQLToolsOptions,
  capability: AnyTeaQLCapability,
  risk: TeaQLToolRisk,
  input: unknown,
  executionOptions: AIToolOptions,
): Promise<unknown> {
  const startedAt = Date.now();
  await options.onEvent?.({
    type: 'started',
    capability: capability.name,
    risk,
    toolCallId: executionOptions.toolCallId,
    startedAt,
  });

  try {
    const result = await capability.execute({
      context: options.context,
      input,
      toolCallId: executionOptions.toolCallId,
      ...(executionOptions.abortSignal === undefined
        ? {}
        : { abortSignal: executionOptions.abortSignal }),
    });
    await options.onEvent?.({
      type: 'succeeded',
      capability: capability.name,
      risk,
      toolCallId: executionOptions.toolCallId,
      startedAt,
      durationMs: Date.now() - startedAt,
    });
    return result;
  } catch (error) {
    await options.onEvent?.({
      type: 'failed',
      capability: capability.name,
      risk,
      toolCallId: executionOptions.toolCallId,
      startedAt,
      durationMs: Date.now() - startedAt,
      error,
    });
    const message =
      options.mapError?.(error, capability) ??
      `The ${capability.name} business operation could not be completed.`;
    throw new TeaQLToolExecutionError(capability.name, message, { cause: error });
  }
}

function normalizeAllowlist(
  allow: CreateTeaQLToolsOptions['allow'],
  capabilities: readonly AnyTeaQLCapability[],
): ReadonlySet<string> {
  if (allow === undefined) return new Set(capabilities.map(({ name }) => name));
  const known = new Set(capabilities.map(({ name }) => name));
  const selected = new Set(allow);
  for (const name of selected) {
    if (!known.has(name)) {
      throw new TeaQLToolConfigurationError(
        `TeaQL capability allowlist contains an unknown name: ${name}.`,
      );
    }
  }
  return selected;
}

function validateCapability(
  capability: AnyTeaQLCapability,
  seen: ReadonlySet<string>,
): void {
  if (!TOOL_NAME.test(capability.name)) {
    throw new TeaQLToolConfigurationError(
      `Invalid TeaQL capability name: ${capability.name}. Use 1-64 letters, numbers, underscores, or hyphens.`,
    );
  }
  if (!capability.description.trim()) {
    throw new TeaQLToolConfigurationError(
      `TeaQL capability ${capability.name} requires a description.`,
    );
  }
  if (seen.has(capability.name)) {
    throw new TeaQLToolConfigurationError(
      `Duplicate TeaQL capability name: ${capability.name}.`,
    );
  }
}
