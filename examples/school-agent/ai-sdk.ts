import { UserContext } from '@teaql/teaql';
import { ToolLoopAgent } from 'ai';

import { createTeaQLTools } from '../../src/index.js';
import { schoolCapabilities } from './capabilities.js';
import type { SchoolRepository } from './database.js';

export function createSchoolAgent(repository: SchoolRepository) {
  // Construct this trusted context on the server for each request or session.
  const context = new UserContext().insertResource('schoolRepository', repository);

  return new ToolLoopAgent({
    model: 'openai/gpt-5.4',
    instructions:
      'Use only the provided business tools. Never invent SQL or database field names.',
    tools: createTeaQLTools({ context, capabilities: schoolCapabilities }),
  });
}
