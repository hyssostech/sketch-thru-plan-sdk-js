/**
 * A request STP refused. The message is STP's own, or says that it gave none
 */
export class StpRefusalError extends Error {
  /**
   * @param message - What to tell the developer
   * @param result - The answer STP gave with the refusal: its reason, a structured result, or null
   * @param method - The method that was refused, when known
   */
  constructor(message: string, readonly result: unknown, readonly method?: string) {
    super(message);
  }
}
