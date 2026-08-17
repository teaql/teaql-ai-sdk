import type { TeaQLCapability } from './types.js';

export function defineTeaQLCapability<Input, Output>(
  capability: TeaQLCapability<Input, Output>,
): TeaQLCapability<Input, Output> {
  return Object.freeze(capability);
}
