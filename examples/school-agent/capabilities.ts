import { defineTeaQLCapability } from '../../src/index.js';
import { z } from 'zod';

import type { SchoolRepository } from './database.js';

export const schoolCapabilities = [
  defineTeaQLCapability({
    name: 'findSchoolsMissingContact',
    description:
      'Find schools of a given type whose contact phone is explicitly null. This is read-only.',
    inputSchema: z.object({
      schoolType: z
        .enum(['PRIMARY', 'SECONDARY'])
        .describe('The governed TeaQL school type, not a database value.'),
    }),
    outputSchema: z.array(
      z.object({
        id: z.number(),
        name: z.string(),
        schoolType: z.enum(['PRIMARY', 'SECONDARY']),
        contactPhone: z.string().nullable(),
        version: z.number(),
      }),
    ),
    risk: 'read',
    execute: ({ context, input }) =>
      context
        .requireResource<SchoolRepository>('schoolRepository')
        .findMissingContact(input.schoolType),
  }),
  defineTeaQLCapability({
    name: 'updateSchoolContactPhone',
    description:
      'Update one school contact phone with an explicit audit reason. Requires user approval.',
    inputSchema: z.object({
      schoolId: z.number().int().positive(),
      contactPhone: z.string().min(5).max(40),
      auditReason: z.string().min(8).max(200),
    }),
    outputSchema: z.object({
      id: z.number(),
      name: z.string(),
      schoolType: z.enum(['PRIMARY', 'SECONDARY']),
      contactPhone: z.string().nullable(),
      version: z.number(),
    }),
    risk: 'write',
    needsApproval: true,
    execute: ({ context, input }) =>
      context
        .requireResource<SchoolRepository>('schoolRepository')
        .updateContactPhone(input.schoolId, input.contactPhone, input.auditReason),
  }),
] as const;
