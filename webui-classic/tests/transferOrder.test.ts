import { describe, expect, test } from 'vitest';
import type { Transfer } from '../src/api/types';
import { sortItems } from '../src/lib/table';
import { createTransferOrder, HOLD } from '../src/lib/transferOrder';

const transfer = (id: number, download: boolean, status: Transfer['status']['id']) =>
  ({ id, download, status: { id: status, str: status } }) as Transfer;

const sorted = (items: Transfer[], rank: (t: Transfer) => number) =>
  sortItems(items, rank, false).map((t) => t.id);

describe('the order of the transfers', () => {
  const items = [
    transfer(1, false, 'finished'),
    transfer(2, false, 'running'),
    transfer(3, true, 'waiting'),
    transfer(4, true, 'running'),
    transfer(5, true, 'failed'),
    transfer(6, false, 'running'),
    transfer(7, true, 'running'),
  ];

  test('is running downloads, running uploads, then the others as they were', () => {
    const { rank, expires } = createTransferOrder()(items, 1000);
    expect(sorted(items, rank)).toEqual([4, 7, 2, 6, 1, 3, 5]);
    expect(expires).toBeNull();
  });

  test('keeps a row in place between two parts', () => {
    const order = createTransferOrder();
    const list = (status: Transfer['status']['id']) => [transfer(1, true, 'waiting'), transfer(2, false, status)];
    expect(sorted(list('running'), order(list('running'), 0).rank)).toEqual([2, 1]);

    const idle = order(list('finished'), 1000);
    expect(sorted(list('finished'), idle.rank)).toEqual([2, 1]);
    expect(idle.expires).toBe(1000 + HOLD);
    // Looking again doesn't give it more time
    expect(order(list('finished'), 2000).expires).toBe(1000 + HOLD);

    const after = order(list('finished'), 1000 + HOLD);
    expect(sorted(list('finished'), after.rank)).toEqual([1, 2]);
    expect(after.expires).toBeNull();
    // And it doesn't come back by itself
    expect(sorted(list('finished'), order(list('finished'), 2000 + HOLD).rank)).toEqual([1, 2]);
  });

  test('gives a full pause to a row that ran again', () => {
    const order = createTransferOrder();
    order([transfer(1, true, 'running')], 0);
    order([transfer(1, true, 'finished')], 100);
    order([transfer(1, true, 'running')], 200);
    expect(order([transfer(1, true, 'finished')], 5000).expires).toBe(5000 + HOLD);
  });

  test('moves a failed or waiting transfer down at once', () => {
    for (const status of ['failed', 'waiting'] as const) {
      const order = createTransferOrder();
      order([transfer(1, true, 'running')], 0);
      const { rank, expires } = order([transfer(1, true, status)], 100);
      expect(rank(transfer(1, true, status))).toBe(2);
      expect(expires).toBeNull();
    }
  });

  test('forgets removed transfers', () => {
    const order = createTransferOrder();
    order([transfer(1, true, 'running')], 0);
    order([], 100);
    expect(order([transfer(1, true, 'finished')], 200).expires).toBeNull();
  });

  test('does not move a transfer up that finished without having been seen running', () => {
    const { rank } = createTransferOrder()([transfer(1, true, 'finished')], 0);
    expect(rank(transfer(1, true, 'finished'))).toBe(2);
  });
});
