import { Clock } from '../application/ports/clock';

export class SystemClock implements Clock {
  now(): Date {
    return new Date();
  }
}

/** Fake clock for tests — advance manually. */
export class FakeClock implements Clock {
  private current: Date;
  constructor(start: Date | string = '2026-11-10T05:00:00.000Z') {
    this.current = new Date(start);
  }
  now(): Date {
    return new Date(this.current);
  }
  advanceMs(ms: number): void {
    this.current = new Date(this.current.getTime() + ms);
  }
  advanceHours(h: number): void {
    this.advanceMs(h * 3_600_000);
  }
  set(date: Date | string): void {
    this.current = new Date(date);
  }
}
