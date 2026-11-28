import { EVENTS } from '../../shared/domain/constants';
import {
  KINDS,
  NOTIFICATION_TYPES,
  STAGE_KINDS,
} from './outbox-event-handlers';

describe('Outbox → notification mapping (Sprint 8 coverage)', () => {
  it('maps every EVENTS entry', () => {
    const events = Object.values(EVENTS);
    expect(events).toHaveLength(36);
    for (const event of events) {
      expect(KINDS[event]).toBeDefined();
      expect(KINDS[event].type).toBeTruthy();
    }
  });

  it('covers all 36 contract notification types', () => {
    const produced = new Set<string>([
      ...Object.values(KINDS).map((kind) => kind.type),
      ...Object.values(STAGE_KINDS).map((kind) => kind.type),
    ]);
    expect(NOTIFICATION_TYPES).toHaveLength(36);
    for (const type of NOTIFICATION_TYPES) {
      expect(produced.has(type)).toBe(true);
    }
  });

  it('delivers stage notifications through existing event names', () => {
    expect(STAGE_KINDS.SHIPMENT_LISTED.type).toBe('SHIPMENT_LISTED');
    expect(STAGE_KINDS.LOADING_RECORDED.type).toBe('LOADING_RECORDED');
    expect(STAGE_KINDS.ARRIVED.type).toBe('ARRIVED');
    expect(STAGE_KINDS.CONFIRMATION_DUE.type).toBe('CONFIRMATION_DUE');
  });
});
