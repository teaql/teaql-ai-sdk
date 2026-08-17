export class TeaQLToolConfigurationError extends Error {
  override readonly name = 'TeaQLToolConfigurationError';
}

export class TeaQLToolExecutionError extends Error {
  override readonly name = 'TeaQLToolExecutionError';
  readonly code = 'TEAQL_TOOL_EXECUTION_FAILED';

  constructor(
    readonly capability: string,
    message: string,
    options?: ErrorOptions,
  ) {
    super(message, options);
  }
}
