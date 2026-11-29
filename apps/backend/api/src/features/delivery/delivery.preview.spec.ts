import { DeliveryPreview, DeliveryService } from './delivery.service';

type BuildPreview = (
  deal: { id: string; lockedWeightKg: bigint; lockedPriceCents: bigint },
  delivery: {
    loadedWeightKg: bigint | null;
    receivedWeightKg: bigint | null;
  } | null,
  toleranceBps: number,
  overrideReceived?: bigint,
) => DeliveryPreview;

const service = new DeliveryService(
  null as never,
  null as never,
  null as never,
  null as never,
  null as never,
  null as never,
  null as never,
) as unknown as { buildPreview: BuildPreview };

const deal = { id: 'deal-1', lockedWeightKg: 25_000n, lockedPriceCents: 100_000n };
const delivery = (
  loadedWeightKg: bigint | null = null,
  receivedWeightKg: bigint | null = null,
) => ({ loadedWeightKg, receivedWeightKg });

const preview = (
  row: ReturnType<typeof delivery> | null,
  bps = 50,
  override?: bigint,
): DeliveryPreview => service.buildPreview(deal, row, bps, override);

describe('DeliveryService.buildPreview (DLV-2/DLV-7)', () => {
  it('uses the expected weight before any weights are recorded', () => {
    const result = preview(null);
    expect(result).toMatchObject({
      expectedWeightKg: 25_000n,
      loadedWeightKg: null,
      receivedWeightKg: null,
      differenceKg: 0n,
      toleranceKg: 125n,
      withinTolerance: true,
      wouldOpenDispute: false,
      estimatedHoldCents: 0n,
      accountingWeightKg: 25_000n,
    });
  });

  it('compares the loaded weight to the locked weight', () => {
    const result = preview(delivery(25_100n));
    expect(result.differenceKg).toBe(100n);
    expect(result.toleranceKg).toBe(125n);
    expect(result.withinTolerance).toBe(true);
    // Accounting stays on the locked weight until the buyer records receipt.
    expect(result.accountingWeightKg).toBe(25_000n);
  });

  it('accounts on the received weight and tolerates a small shortfall', () => {
    const result = preview(delivery(25_200n, 25_100n));
    expect(result.differenceKg).toBe(-100n);
    expect(result.withinTolerance).toBe(true);
    expect(result.estimatedHoldCents).toBe(0n);
    expect(result.accountingWeightKg).toBe(25_100n);
  });

  it('holds the received gross when the difference exceeds tolerance', () => {
    const result = preview(delivery(25_200n, 24_900n));
    expect(result.differenceKg).toBe(-300n);
    expect(result.withinTolerance).toBe(false);
    expect(result.wouldOpenDispute).toBe(true);
    expect(result.estimatedHoldCents).toBe(2_490_000n);
  });

  it('honours effective-dated tolerance policy (bps)', () => {
    expect(preview(delivery(25_200n, 24_900n), 200).withinTolerance).toBe(true);
    expect(preview(delivery(25_200n, 24_900n), 200).toleranceKg).toBe(500n);
    expect(preview(delivery(25_200n, 25_300n), 200).withinTolerance).toBe(true);
  });

  it('supports a read-only what-if received weight', () => {
    const result = preview(null, 50, 25_100n);
    expect(result.receivedWeightKg).toBe(25_100n);
    expect(result.differenceKg).toBe(100n);
    expect(result.accountingWeightKg).toBe(25_100n);
  });
});
