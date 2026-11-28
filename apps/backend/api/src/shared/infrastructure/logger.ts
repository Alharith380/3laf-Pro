export interface Logger {
  log(msg: string, meta?: unknown): void;
  warn(msg: string, meta?: unknown): void;
  error(msg: string, meta?: unknown): void;
}

export class ConsoleLogger implements Logger {
  log(msg: string, meta?: unknown): void {
    // eslint-disable-next-line no-console
    console.log(`[log] ${msg}`, meta ?? '');
  }
  warn(msg: string, meta?: unknown): void {
    // eslint-disable-next-line no-console
    console.warn(`[warn] ${msg}`, meta ?? '');
  }
  error(msg: string, meta?: unknown): void {
    // eslint-disable-next-line no-console
    console.error(`[error] ${msg}`, meta ?? '');
  }
}

export const appLogger: Logger = new ConsoleLogger();
