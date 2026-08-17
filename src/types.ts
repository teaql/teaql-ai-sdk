import type { UserContext } from '@teaql/teaql';
import type { FlexibleSchema, ToolExecutionOptions } from 'ai';

export type TeaQLToolRisk = 'read' | 'write' | 'privileged';

export interface TeaQLCapabilityExecution<Input> {
  readonly context: UserContext;
  readonly input: Input;
  readonly toolCallId: string;
  readonly abortSignal?: AbortSignal;
}

export interface TeaQLCapability<Input, Output> {
  readonly name: string;
  readonly description: string;
  readonly inputSchema: FlexibleSchema<Input>;
  readonly outputSchema?: FlexibleSchema<Output>;
  readonly risk?: TeaQLToolRisk;
  readonly needsApproval?: boolean | ((input: Input) => boolean | PromiseLike<boolean>);
  execute(execution: TeaQLCapabilityExecution<Input>): Output | PromiseLike<Output>;
}

// Type erasure is required when capabilities with different schemas share one registry.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyTeaQLCapability = TeaQLCapability<any, any>;

export type TeaQLToolEvent =
  | {
      readonly type: 'started';
      readonly capability: string;
      readonly risk: TeaQLToolRisk;
      readonly toolCallId: string;
      readonly startedAt: number;
    }
  | {
      readonly type: 'succeeded';
      readonly capability: string;
      readonly risk: TeaQLToolRisk;
      readonly toolCallId: string;
      readonly startedAt: number;
      readonly durationMs: number;
    }
  | {
      readonly type: 'failed';
      readonly capability: string;
      readonly risk: TeaQLToolRisk;
      readonly toolCallId: string;
      readonly startedAt: number;
      readonly durationMs: number;
      readonly error: unknown;
    };

export interface CreateTeaQLToolsOptions {
  /** A trusted server-side TeaQL context. It is never included in the model schema. */
  readonly context: UserContext;
  /** The complete allowlist of business capabilities exposed to this agent. */
  readonly capabilities: readonly AnyTeaQLCapability[];
  /** Optional runtime allowlist applied after capability registration. */
  readonly allow?: ReadonlySet<string> | readonly string[];
  readonly onEvent?: (event: TeaQLToolEvent) => void | PromiseLike<void>;
  readonly mapError?: (error: unknown, capability: AnyTeaQLCapability) => string;
}

export type AIToolOptions = ToolExecutionOptions<Record<string, never>>;
