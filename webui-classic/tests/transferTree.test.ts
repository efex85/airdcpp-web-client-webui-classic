import { describe, expect, test } from 'vitest';
import type { QueueBundle, Transfer } from '../src/api/types';
import { arrangeTree } from '../src/lib/table';
import { buildTransferRows, bundleKey, expandedBundles } from '../src/lib/transferTree';

const transfer = (id: number, target: string, extra: Partial<Transfer> = {}): Transfer =>
  ({
    id,
    name: target.split('/').pop(),
    target,
    download: true,
    size: 1000,
    bytes_transferred: 100,
    speed: 100,
    seconds_left: 5,
    status: { id: 'running', str: 'Running' },
    user: { nicks: `user${id}`, hub_names: 'Hub', flags: [] },
    ip: { str: '1.2.3.4' },
    encryption: null,
    ...extra,
  }) as unknown as Transfer;

const bundle = (id: number, target: string, extra: Partial<QueueBundle> = {}): QueueBundle =>
  ({
    id,
    name: target.replace(/\/$/, '').split('/').pop(),
    target,
    type: { id: target.endsWith('/') ? 'directory' : 'file' },
    size: 10_000,
    downloaded_bytes: 2500,
    seconds_left: 60,
    sources: { online: 2, total: 2, str: '2/2' },
    ...extra,
  }) as unknown as QueueBundle;

describe('the transfers under their bundles', () => {
  const bundles = [bundle(1, '/dl/Show/'), bundle(2, '/dl/single.bin'), bundle(3, '/dl/Show/Extras/')];
  const transfers = [
    transfer(10, '/dl/Show/E01.mkv'),
    transfer(11, '/dl/Show/E02.mkv', { speed: 50 }),
    transfer(12, '/dl/single.bin'),
    transfer(13, '/dl/Show/Extras/x.mkv'),
    transfer(14, '/files/list.xml.bz2'),
    transfer(15, '/dl/Show/E03.mkv', { download: false }),
  ];
  const rows = buildTransferRows(transfers, bundles);
  const row = (id: string) => rows.find((r) => r.id === id)!;

  test('a bundle row for each bundle with transfers, and the transfers as its children', () => {
    expect(rows.filter((r) => r.bundle).map((r) => r.id)).toEqual([bundleKey(1), bundleKey(2), bundleKey(3)]);
    expect(rows.filter((r) => r.parent === bundleKey(1)).map((r) => r.id)).toEqual(['t10', 't11']);
    // A single file is a bundle as well
    expect(row('t12').parent).toBe(bundleKey(2));
    // The innermost bundle gets the file
    expect(row('t13').parent).toBe(bundleKey(3));
  });

  test('transfers that are in no bundle stay as they are', () => {
    expect(row('t14').parent).toBeNull();
    // Uploads aren't grouped
    expect(row('t15').parent).toBeNull();
    expect(rows).toHaveLength(3 + 6);
  });

  test('a bundle row shows the bundle and the sum of its connections', () => {
    const b = row(bundleKey(1));
    expect(b.name).toBe('Show');
    expect(b.size).toBe(10_000);
    expect(b.bytes).toBe(2500);
    expect(b.speed).toBe(150);
    expect(b.left).toBe(60);
    expect(b.hub).toBe('2 connections');
    expect(b.status.str).toBe('Downloaded 2.44 KiB (25.0%)');
    expect(b.user).toBe('2 users');
    expect(b.path).toBe('/dl/Show/');
  });

  test('names the user when there is a single one', () => {
    const one = buildTransferRows([transfer(1, '/dl/single.bin')], [bundle(2, '/dl/single.bin', { sources: { online: 1 } as never })]);
    const b = one.find((r) => r.bundle)!;
    expect(b.user).toBe('user1');
    expect(b.hinted?.nicks).toBe('user1');
    expect(b.hub).toBe('1 connection');
    expect(b.ip).toBe('1.2.3.4');
  });

  test('without a running connection the status of a transfer is shown', () => {
    const waiting = transfer(1, '/dl/single.bin', { status: { id: 'waiting', str: 'Connecting...' }, speed: 0 });
    const b = buildTransferRows([waiting], [bundle(2, '/dl/single.bin')]).find((r) => r.bundle)!;
    expect(b.status).toEqual({ id: 'waiting', str: 'Connecting...' });
    expect(b.left).toBe(-1);
    expect(b.speed).toBe(0);
    expect(b.hub).toBe('0 connections');
  });

  test('a bundle that is not known leaves the transfer alone', () => {
    const only = buildTransferRows([transfer(1, '/dl/other.bin')], bundles);
    expect(only.map((r) => r.parent)).toEqual([null]);
  });
});

describe('arranging a tree', () => {
  const items = [
    { k: 'p1', parent: null },
    { k: 'c1', parent: 'p1' },
    { k: 'x', parent: null },
    { k: 'c2', parent: 'p1' },
    { k: 'p2', parent: null },
    { k: 'c3', parent: 'p2' },
    { k: 'orphan', parent: 'gone' },
  ];
  const arrange = (open: string[]) =>
    arrangeTree(items, (i) => i.k, (i) => i.parent, new Set(open));

  test('keeps the children out of the list while the parent is closed', () => {
    const a = arrange([]);
    expect(a.items.map((i) => i.k)).toEqual(['p1', 'x', 'p2', 'orphan']);
    expect([...a.parents].sort()).toEqual(['p1', 'p2']);
  });

  test('puts the children below their parent when it is open', () => {
    const a = arrange(['p1']);
    expect(a.items.map((i) => i.k)).toEqual(['p1', 'c1', 'c2', 'x', 'p2', 'orphan']);
    expect(a.depth.get('c1')).toBe(1);
    expect(a.depth.get('x')).toBe(0);
    expect(a.parentKey.get('c2')).toBe('p1');
  });
});

describe('automatically expanded bundles', () => {
  const keys = ['b1', 'b2', 'b3'];

  test('opens only the toggled bundles by default', () => {
    expect([...expandedBundles(false, keys, new Set(['b2']))]).toEqual(['b2']);
  });

  test('opens all but the closed ones when the setting is on, also new bundles', () => {
    expect([...expandedBundles(true, keys, new Set(['b2']))]).toEqual(['b1', 'b3']);
    expect([...expandedBundles(true, [...keys, 'b4'], new Set(['b2']))]).toEqual(['b1', 'b3', 'b4']);
  });
});
