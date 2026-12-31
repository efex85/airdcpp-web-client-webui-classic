// The download transfers grouped by bundle, as the Windows client lists them: a row for each bundle with the
// transfers (connections) of the bundle below it
import type { HintedUser, QueueBundle, Transfer } from '../api/types';
import { formatSize } from './format';
import { bundlesFor } from './queueFile';

export interface TransferRow {
  /** Unique, and the key of the row */
  id: string;
  /** The key of the bundle row that the transfer is listed under */
  parent: string | null;
  /** Set for a transfer row */
  transfer: Transfer | null;
  /** Set for a bundle row */
  bundle: QueueBundle | null;
  /** The transfers of a bundle row */
  children: Transfer[];
  download: boolean;
  user: string;
  /** Set for a bundle row with a single user */
  hinted: HintedUser | null;
  name: string;
  /** The hubs of a transfer, the number of connections of a bundle */
  hub: string;
  status: { id: Transfer['status']['id']; str: string };
  bytes: number;
  size: number;
  speed: number;
  /** Seconds, -1 while nothing runs */
  left: number;
  path: string;
  ip: string;
  encryption: string;
}

/**
 * The bundle rows that are open
 * @param openByDefault bundles are open unless closed (the setting to expand them automatically)
 * @param toggled the bundles that have been opened or closed against that
 */
export const expandedBundles = (
  openByDefault: boolean,
  bundleKeys: string[],
  toggled: ReadonlySet<string>,
): ReadonlySet<string> => (openByDefault ? new Set(bundleKeys.filter((key) => !toggled.has(key))) : toggled);

export const bundleKey = (id: number) => `b${id}`;

const transferRow = (t: Transfer, parent: string | null): TransferRow => ({
  id: `t${t.id}`,
  parent,
  transfer: t,
  bundle: null,
  children: [],
  download: t.download,
  user: t.user?.nicks ?? '',
  hinted: null,
  name: t.name ?? '',
  hub: t.user?.hub_names ?? '',
  status: { id: t.status?.id ?? 'waiting', str: t.status?.str ?? '' },
  bytes: t.bytes_transferred,
  size: t.size,
  speed: t.speed,
  left: t.status?.id === 'running' ? t.seconds_left : -1,
  path: t.target ?? '',
  ip: t.ip?.str ?? '',
  encryption: t.encryption?.str ?? '',
});

const users = (count: number) => `${count} ${count === 1 ? 'user' : 'users'}`;

/** The bundle that a download belongs to; the innermost if bundles contain each other */
const bundleOf = (t: Transfer, bundles: QueueBundle[]): QueueBundle | null => {
  if (!t.download || !t.target) {
    return null;
  }

  return bundlesFor(bundles, t.target).reduce<QueueBundle | null>(
    (best, b) => (!best || b.target.length > best.target.length ? b : best),
    null,
  );
};

const bundleRow = (bundle: QueueBundle, children: Transfer[]): TransferRow => {
  const running = children.filter((t) => t.status?.id === 'running');
  const nicks = new Set(children.map((t) => t.user?.nicks ?? ''));
  const online = bundle.sources?.online ?? 0;
  const single = nicks.size === 1 && online <= 1 ? children[0] : null;
  // Without a running connection, the status of the transfer that is closest to running
  const shown =
    running[0] ??
    children.find((t) => t.status?.id !== 'finished') ??
    children[0];
  const done = bundle.downloaded_bytes;
  const status = running.length
    ? {
        id: 'running' as const,
        str: `Downloaded ${formatSize(done)} (${bundle.size > 0 ? Math.min(100, (done * 100) / bundle.size).toFixed(1) : '0.0'}%)`,
      }
    : { id: shown.status?.id ?? 'waiting', str: shown.status?.str ?? '' };

  return {
    id: bundleKey(bundle.id),
    parent: null,
    transfer: null,
    bundle,
    children,
    download: true,
    user: single ? (single.user?.nicks ?? '') : users(online),
    hinted: single?.user ?? null,
    name: bundle.name,
    hub: `${running.length} ${running.length === 1 ? 'connection' : 'connections'}`,
    status,
    bytes: done,
    size: bundle.size,
    speed: running.reduce((sum, t) => sum + t.speed, 0),
    left: running.length ? bundle.seconds_left : -1,
    path: bundle.target,
    ip: single && children.length === 1 ? (single.ip?.str ?? '') : '',
    encryption: single && children.length === 1 ? (single.encryption?.str ?? '') : '',
  };
};

/** Downloads of a queued bundle are listed under a row for the bundle; the other transfers stay as they are */
export const buildTransferRows = (transfers: Transfer[], bundles: QueueBundle[]): TransferRow[] => {
  const grouped = new Map<number, { bundle: QueueBundle; children: Transfer[] }>();
  const loose: Transfer[] = [];
  for (const t of transfers) {
    const bundle = bundleOf(t, bundles);
    if (!bundle) {
      loose.push(t);
      continue;
    }

    const group = grouped.get(bundle.id) ?? { bundle, children: [] };
    group.children.push(t);
    grouped.set(bundle.id, group);
  }

  return [
    ...[...grouped.values()].flatMap(({ bundle, children }) => [
      bundleRow(bundle, children),
      ...children.map((t) => transferRow(t, bundleKey(bundle.id))),
    ]),
    ...loose.map((t) => transferRow(t, null)),
  ];
};
