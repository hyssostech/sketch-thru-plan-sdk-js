import { stpReleaseServing } from './stpreleases';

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

/**
 * STP did not serve the method at all: it said it has no handler for it, or it refused with no reason, which is
 * how older releases answer a method they do not know. The usual cause is an STP older than the method
 */
export class StpMethodNotServedError extends StpRefusalError {
  /** The first STP release that serves the method, or undefined when that is not documented */
  readonly firstRelease?: string;
  /** What STP said, or undefined when it gave no reason */
  readonly engineReason?: string;

  constructor(message: string, result: unknown, readonly method: string, engineReason?: string) {
    super(message, result, method);
    this.name = 'StpMethodNotServedError';
    this.firstRelease = stpReleaseServing(method);
    this.engineReason = engineReason;
  }
}
