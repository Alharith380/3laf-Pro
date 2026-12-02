import { OutboxPublisher } from './outbox.publisher';

describe('OutboxPublisher', () => {
  it('prioritises fresh events so failing rows cannot starve the queue', async () => {
    const findMany = jest.fn().mockResolvedValue([]);
    const prisma = { outboxEvent: { findMany } };
    const bus = { publish: jest.fn() };
    const publisher = new OutboxPublisher(prisma as never, bus as never);

    await publisher.tick(25);

    expect(findMany).toHaveBeenCalledWith({
      where: { publishedAt: null },
      orderBy: [{ attempts: 'asc' }, { occurredAt: 'asc' }],
      take: 25,
      select: { id: true },
    });
  });

  it('does not overlap ticks while a batch is still running', async () => {
    let release: (value: { id: string }[]) => void = () => {};
    const findMany = jest
      .fn()
      .mockReturnValue(new Promise((resolve) => (release = resolve)));
    const prisma = {
      outboxEvent: { findMany },
      $transaction: jest.fn(),
    };
    const bus = { publish: jest.fn() };
    const publisher = new OutboxPublisher(prisma as never, bus as never);

    const first = publisher.tick();
    await expect(publisher.tick()).resolves.toBe(0);
    release([]);
    await expect(first).resolves.toBe(0);
    expect(findMany).toHaveBeenCalledTimes(1);
  });
});
