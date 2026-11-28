/** ID generator port. */
export interface IdGenerator {
  next(prefix?: string): string;
}
