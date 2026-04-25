export type RuntimeHandler<TInput = unknown, TOutput = unknown> = (input: TInput) => TOutput;

export class RuntimeRegistry {
  private readonly functions = new Map<string, RuntimeHandler>();

  registerFunction<TInput, TOutput>(name: string, handler: RuntimeHandler<TInput, TOutput>): void {
    this.functions.set(name, handler as RuntimeHandler);
  }

  trigger<TOutput>(name: string, input: unknown): TOutput {
    const handler = this.functions.get(name);
    if (!handler) {
      throw new Error(`Function not registered: ${name}`);
    }
    return handler(input) as TOutput;
  }
}
