import { UserContext } from '@teaql/teaql';
import type { ToolSet } from 'ai';

import { createTeaQLTools } from '../../src/index.js';
import { schoolCapabilities } from './capabilities.js';
import { createSchoolRepository } from './database.js';

const repository = createSchoolRepository();
const context = new UserContext();
context.userIdentifier = 'demo-user';
context.insertResource('schoolRepository', repository);

const tools = createTeaQLTools({
  context,
  capabilities: schoolCapabilities,
  onEvent: (event) => {
    console.log(`[teaql] ${event.type} ${event.capability}`);
  },
});

async function invoke(tools: ToolSet, name: string, input: unknown): Promise<unknown> {
  const selected = tools[name];
  if (selected?.execute === undefined) throw new Error(`Tool is not executable: ${name}`);
  return selected.execute(input, {
    toolCallId: `demo-${name}`,
    messages: [],
    abortSignal: new AbortController().signal,
    context: {},
  });
}

console.log('Model-visible tools:', Object.keys(tools));
console.log('Write approval required:', tools.updateSchoolContactPhone?.needsApproval);

const missing = await invoke(tools, 'findSchoolsMissingContact', {
  schoolType: 'SECONDARY',
});
console.log('Missing contacts:', missing);

const updated = await invoke(tools, 'updateSchoolContactPhone', {
  schoolId: 1,
  contactPhone: '+1-555-0100',
  auditReason: 'User approved contact correction',
});
console.log('Persisted result:', updated);
console.log('Audit log:', repository.auditLog());
