import { ArrowDown, ArrowUp } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { browseUser, copyText, openSearch, userMenu } from '../actions';
import { remoteMenu } from '../actions/menus';
import { removeBundles, removeQueuedFiles, removeUsersFromQueue } from '../actions/queue';
import type { Transfer } from '../api/types';
import { DataTable, type Column, type RowMenu } from '../components/DataTable';
import { hasAccess } from '../lib/access';
import { formatDuration, formatSize, formatSpeed, percent } from '../lib/format';
import { createTransferOrder } from '../lib/transferOrder';
import { buildTransferRows, expandedBundles, type TransferRow } from '../lib/transferTree';
import { reportError } from '../store/app';
import { useLiveList } from '../store/live';
import { useLocalSettings } from '../store/localSettings';
import { bundles as bundleList, socket, transfers } from '../store/session';
import type { MenuEntry } from '../store/ui';
import { Progress } from '../components/Progress';

const COLUMNS: Column<TransferRow>[] = [
  { id: 'user', title: 'User', width: 150, value: (t) => t.user },
  { id: 'name', title: 'Bundle/Filename', width: 250, mobile: 'detail', value: (t) => t.name },
  { id: 'hub', title: 'Hub', width: 150, value: (t) => t.hub },
  {
    id: 'status',
    title: 'Status',
    width: 190,
    mobile: 'detail',
    value: (t) => t.status.str,
    render: (t) =>
      t.status.id === 'running' && t.size > 0 ? (
        <Progress value={percent(t.bytes, t.size)} text={t.status.str} upload={!t.download} />
      ) : (
        t.status.str
      ),
  },
  {
    id: 'left',
    title: 'Time left',
    width: 70,
    align: 'right',
    value: (t) => t.left,
    render: (t) => (t.left >= 0 ? formatDuration(t.left) : ''),
  },
  {
    id: 'speed',
    title: 'Speed',
    width: 90,
    align: 'right',
    mobile: 'right',
    value: (t) => t.speed,
    render: (t) => formatSpeed(t.speed),
  },
  {
    id: 'size',
    title: 'Size',
    width: 85,
    align: 'right',
    mobile: 'right',
    value: (t) => t.size,
    render: (t) => formatSize(t.size),
  },
  { id: 'path', title: 'Path', width: 280, value: (t) => t.path },
  { id: 'ip', title: 'IP', width: 110, value: (t) => t.ip },
  {
    id: 'transferred',
    title: 'Transferred',
    width: 90,
    align: 'right',
    defaultHidden: true,
    value: (t) => t.bytes,
    render: (t) => formatSize(t.bytes),
  },
  { id: 'encryption', title: 'Encryption', width: 200, defaultHidden: true, value: (t) => t.encryption },
];

const action = (items: Transfer[], name: 'force' | 'disconnect', title: string) =>
  items.forEach((t) => void socket.post(`transfers/${t.id}/${name}`).catch(reportError(title)));

/** Downloads that can still be removed from the queue */
const queued = (items: Transfer[]) => items.filter((t) => t.download && t.status?.id !== 'finished');

const queueEntries = (items: Transfer[]): MenuEntry[] => {
  if (!hasAccess('queue_edit')) {
    return [];
  }

  const downloads = queued(items);
  const files = downloads.filter((t) => t.queue_file_id && t.target);
  const users = downloads.flatMap((t) => (t.user ? [t.user] : []));
  return [
    { label: 'Remove file from queue', disabled: !files.length, onClick: () => void removeQueuedFiles(files) },
    { label: 'Remove user from queue', disabled: !users.length, onClick: () => void removeUsersFromQueue(users) },
  ];
};

/** The transfers that rows stand for (all connections of a bundle) */
const transfersOf = (rows: TransferRow[]): Transfer[] => [
  ...new Map(rows.flatMap((r) => (r.transfer ? [r.transfer] : r.children)).map((t) => [t.id, t])).values(),
];

const menu =
  (expandAll: () => void, collapseAll: () => void) =>
  (rows: TransferRow[]): RowMenu => {
    const items = transfersOf(rows);
    const bundles = rows.flatMap((r) => (r.bundle ? [r.bundle] : []));
    const onlyBundles = bundles.length === rows.length;
    const user = onlyBundles && rows.length === 1 ? rows[0].hinted : null;
    const searchable = onlyBundles && bundles.length === 1;
    return {
      entries: [
        ...(onlyBundles
          ? [
              ...(user ? [...userMenu(user), 'separator' as const] : []),
              {
                label: 'Copy path',
                onClick: () => void copyText(bundles.map((b) => b.target).join('\n')),
              },
              {
                label: bundles[0]?.type.id === 'directory' ? 'Search for directory' : 'Search for file',
                disabled: !searchable,
                onClick: () => openSearch({ pattern: bundles[0].name }),
              },
              'separator' as const,
              {
                label: 'Force connection attempt (all)',
                onClick: () => action(items, 'force', 'Force'),
              },
              { label: 'Disconnect all', onClick: () => action(items, 'disconnect', 'Disconnect') },
              'separator' as const,
              { label: 'Expand all', onClick: expandAll },
              { label: 'Collapse all', onClick: collapseAll },
              ...(hasAccess('queue_edit')
                ? [
                    'separator' as const,
                    ...(user ? [{ label: 'Remove user from queue', onClick: () => void removeUsersFromQueue([user]) }] : []),
                    { label: 'Remove bundle from queue', onClick: () => void removeBundles(bundles) },
                  ]
                : []),
            ]
          : [
              ...(items.length === 1 && items[0].user ? userMenu(items[0].user) : []),
              'separator' as const,
              {
                label: 'Force connection attempt',
                disabled: !items.some((t) => t.download),
                onClick: () =>
                  action(
                    items.filter((t) => t.download),
                    'force',
                    'Force',
                  ),
              },
              { label: 'Disconnect', onClick: () => action(items, 'disconnect', 'Disconnect') },
              'separator' as const,
              ...queueEntries(items),
              'separator' as const,
              { label: 'Copy path', onClick: () => void copyText(items.map((t) => t.target).join('\n')) },
            ]),
      ],
      more: () =>
        remoteMenu(
          'transfer',
          items.map((t) => t.id),
        ),
    };
  };

/** The transfers with the ranks that keep the active ones on top */
const useActiveFirst = (items: TransferRow[]) => {
  const [order] = useState(createTransferOrder);
  /** Counts the held rows that have run out of time */
  const [expired, setExpired] = useState(0);
  const result = useMemo(
    // A new list, so that the table sorts it again
    () => ({ items: [...items], ...order(items, Date.now()) }),
    [items, expired],
  );

  useEffect(() => {
    if (result.expires === null) {
      return undefined;
    }

    const timer = setTimeout(() => setExpired((n) => n + 1), Math.max(0, result.expires - Date.now()));
    return () => clearTimeout(timer);
  }, [result]);

  return result;
};

export const Transfers = () => {
  const transferItems = useLiveList(transfers);
  const bundleItems = useLiveList(bundleList);
  const rowsAll = useMemo(() => buildTransferRows(transferItems, bundleItems), [transferItems, bundleItems]);
  const { items, rank } = useActiveFirst(rowsAll);
  // Bundles are collapsed until they are opened, as in the Windows client, unless the setting opens them. The set
  // has the bundles that differ from that, so that new bundles follow the setting.
  const openByDefault = useLocalSettings((s) => s.expand_bundles);
  const [toggled, setToggled] = useState<ReadonlySet<string>>(new Set());
  useEffect(() => setToggled(new Set()), [openByDefault]);
  const bundleKeys = useMemo(() => rowsAll.filter((r) => r.bundle).map((r) => r.id), [rowsAll]);
  const expanded = useMemo(
    () => expandedBundles(openByDefault, bundleKeys, toggled),
    [openByDefault, bundleKeys, toggled],
  );
  const toggle = useCallback(
    (key: string) =>
      setToggled((old) => {
        const next = new Set(old);
        if (!next.delete(key)) {
          next.add(key);
        }

        return next;
      }),
    [],
  );
  const expandAll = useCallback(
    () => setToggled(openByDefault ? new Set() : new Set(bundleKeys)),
    [openByDefault, bundleKeys],
  );
  const collapseAll = useCallback(
    () => setToggled(openByDefault ? new Set(bundleKeys) : new Set()),
    [openByDefault, bundleKeys],
  );
  const tree = useMemo(() => ({ parentOf: (r: TransferRow) => r.parent, expanded, onToggle: toggle }), [expanded, toggle]);
  return (
    <DataTable
      id="transfers"
      label="Transfers"
      columns={COLUMNS}
      items={items}
      itemKey={(r) => r.id}
      rank={rank}
      tree={tree}
      icon={(r) =>
        r.download ? (
          <ArrowDown size={13} className="i-down" aria-label="Download" />
        ) : (
          <ArrowUp size={13} className="i-up" aria-label="Upload" />
        )
      }
      menu={menu(expandAll, collapseAll)}
      onActivate={(r) =>
        r.bundle
          ? toggle(r.id)
          : r.transfer?.user && !r.transfer.user.flags.includes('self') && void browseUser(r.transfer.user)
      }
      mobileTap="menu"
      empty="No transfers"
    />
  );
};
