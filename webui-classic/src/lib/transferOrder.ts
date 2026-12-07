// Active transfers are listed first: running downloads, then running uploads, then everything else
import type { Transfer } from '../api/types';

/** What the order needs to know about a row */
export interface Orderable {
  id: number | string;
  download: boolean;
  status: { id: Transfer['status']['id'] };
}

/**
 * A transfer is made of parts, and the client calls it finished between two of them. It stays with the running
 * ones this long, so that its row doesn't jump down and up again.
 */
export const HOLD = 3000;

export interface TransferRanks {
  /** Lower ranks come first */
  rank: <T extends Orderable>(transfer: T) => number;
  /** When the first of the held rows has to move, null without such rows */
  expires: number | null;
}

/** Keeps track of the transfers that have been running */
export const createTransferOrder = () => {
  /** null: running; a time: finished a part, and stays with the running ones until then */
  const active = new Map<number | string, number | null>();

  return (items: Orderable[], now: number): TransferRanks => {
    const present = new Set<number | string>();
    let expires: number | null = null;
    for (const { id, status } of items) {
      present.add(id);
      if (status.id === 'running') {
        active.set(id, null);
        continue;
      }

      const until = status.id === 'finished' && active.has(id) ? (active.get(id) ?? now + HOLD) : 0;
      if (until > now) {
        active.set(id, until);
        expires = Math.min(expires ?? until, until);
      } else {
        active.delete(id);
      }
    }

    for (const id of active.keys()) {
      if (!present.has(id)) {
        active.delete(id);
      }
    }

    return { rank: (t) => (active.has(t.id) ? (t.download ? 0 : 1) : 2), expires };
  };
};
