/** Clock port — injected so tests can use a fake hour. */
export interface Clock {
  now(): Date;
}
