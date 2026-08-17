import { UserContext } from '@teaql/teaql';
import type { ToolSet } from 'ai';
import { z } from 'zod';

import {
  createTeaQLTools,
  defineTeaQLCapability,
  TeaQLToolConfigurationError,
  TeaQLToolExecutionError,
  type TeaQLToolEvent,
} from '../src/index.js';

const executionOptions = {
  toolCallId: 'call-1',
  messages: [],
  abortSignal: new AbortController().signal,
  context: {},
};

async function execute(tools: ToolSet, name: string, input: unknown): Promise<unknown> {
  const selected = tools[name];
  if (selected?.execute === undefined) throw new Error(`Tool is not executable: ${name}`);
  return selected.execute(input, executionOptions);
}

describe('createTeaQLTools', () => {
  it('exposes only explicitly allowed capabilities and injects the trusted context', async () => {
    const context = new UserContext().insertResource('tenantId', 'tenant-42');
    const findSchool = defineTeaQLCapability({
      name: 'findSchool',
      description: 'Find a school by its identifier.',
      inputSchema: z.object({ id: z.number().int().positive() }),
      outputSchema: z.object({ id: z.number(), tenant: z.string() }),
      execute: ({ context: trustedContext, input }) => ({
        id: input.id,
        tenant: trustedContext.requireResource<string>('tenantId'),
      }),
    });
    const deleteSchool = defineTeaQLCapability({
      name: 'deleteSchool',
      description: 'Delete a school.',
      inputSchema: z.object({ id: z.number() }),
      risk: 'privileged' as const,
      needsApproval: true,
      execute: ({ input }) => ({ deleted: input.id }),
    });

    const tools = createTeaQLTools({
      context,
      capabilities: [findSchool, deleteSchool],
      allow: ['findSchool'],
    });

    expect(Object.keys(tools)).toEqual(['findSchool']);
    await expect(execute(tools, 'findSchool', { id: 7 })).resolves.toEqual({
      id: 7,
      tenant: 'tenant-42',
    });
    expect(JSON.stringify(tools.findSchool?.inputSchema)).not.toContain('tenant-42');
  });

  it('preserves AI SDK approval and TeaQL metadata', () => {
    const tools = createTeaQLTools({
      context: new UserContext(),
      capabilities: [
        defineTeaQLCapability({
          name: 'changeSchoolType',
          description: 'Change the type of a school.',
          inputSchema: z.object({ schoolId: z.number(), schoolType: z.string() }),
          risk: 'write',
          needsApproval: true,
          execute: () => ({ changed: true }),
        }),
      ],
    });

    expect(tools.changeSchoolType?.needsApproval).toBe(true);
    expect(tools.changeSchoolType?.metadata).toEqual({
      source: 'teaql',
      capability: 'changeSchoolType',
      risk: 'write',
    });
  });

  it('emits lifecycle events and hides internal errors by default', async () => {
    const events: TeaQLToolEvent[] = [];
    const tools = createTeaQLTools({
      context: new UserContext(),
      capabilities: [
        defineTeaQLCapability({
          name: 'failingOperation',
          description: 'Demonstrate safe failure handling.',
          inputSchema: z.object({}),
          execute: () => {
            throw new Error('password=secret database detail');
          },
        }),
      ],
      onEvent: (event) => {
        events.push(event);
      },
    });

    const failure = execute(tools, 'failingOperation', {});
    await expect(failure).rejects.toBeInstanceOf(TeaQLToolExecutionError);
    await expect(failure).rejects.not.toThrow(/password=secret/);
    expect(events.map(({ type }) => type)).toEqual(['started', 'failed']);
  });

  it('rejects invalid and duplicate capability names', () => {
    const capability = defineTeaQLCapability({
      name: 'findSchool',
      description: 'Find a school.',
      inputSchema: z.object({}),
      execute: () => ({}),
    });

    expect(() =>
      createTeaQLTools({
        context: new UserContext(),
        capabilities: [capability, capability],
        allow: [],
      }),
    ).toThrow(TeaQLToolConfigurationError);

    expect(() =>
      createTeaQLTools({
        context: new UserContext(),
        capabilities: [{ ...capability, name: 'bad tool name' }],
      }),
    ).toThrow(TeaQLToolConfigurationError);
  });

  it('rejects misspelled allowlist entries instead of silently exposing nothing', () => {
    const capability = defineTeaQLCapability({
      name: 'findSchool',
      description: 'Find a school.',
      inputSchema: z.object({}),
      execute: () => ({}),
    });

    expect(() =>
      createTeaQLTools({
        context: new UserContext(),
        capabilities: [capability],
        allow: ['findSchools'],
      }),
    ).toThrow(/unknown name: findSchools/);
  });
});
