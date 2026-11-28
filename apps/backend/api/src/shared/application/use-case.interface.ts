/** Marker interface for application use-cases. */
export interface UseCase<I, O> {
  execute(input: I): Promise<O>;
}
