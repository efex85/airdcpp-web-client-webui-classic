// The searches of other users that Search Spy has seen, counted like in the Windows client
import type { IncomingSearch } from '../api/types';

export const MAX_ROWS = 500;
/** The average is counted over the last minute */
export const AVERAGE_SECONDS = 60;
export const NO_WORDS = '(no search words)';

export interface SpyHub {
  url: string;
  name: string;
}

export interface SpyRow {
  text: string;
  count: number;
  /** The hubs that the string has arrived from, the latest first */
  hubs: SpyHub[];
  /** When the string was searched for the last time (Unix time) */
  time: number;
}

/** The text of a search in the list */
export const spyText = ({ pattern, file_type, extensions }: IncomingSearch['query']): string => {
  if (file_type === 'tth') {
    return `TTH:${pattern}`;
  }

  return pattern || extensions.map((e) => `*.${e.replace(/^\./, '')}`).join(' ') || NO_WORDS;
};

/** The search to open for a row; none for a row without anything to search for */
export const spySearch = (text: string): { pattern: string; fileType?: string } | null => {
  if (text === NO_WORDS) {
    return null;
  }

  return text.startsWith('TTH:') ? { pattern: text.slice(4), fileType: 'tth' } : { pattern: text };
};

export const hubNames = (row: SpyRow) => row.hubs.map((h) => h.name).join(', ');

export class SpyLog {
  private rows = new Map<string, SpyRow>();
  /** Searches received in each of the last seconds */
  private seconds = new Array<number>(AVERAGE_SECONDS).fill(0);
  private current = 0;
  total = 0;
  hits = 0;

  add({ hub, query, results }: IncomingSearch, time: number) {
    const text = spyText(query);
    this.total++;
    this.hits += results.length ? 1 : 0;
    this.seconds[this.current]!++;

    const latest = { url: hub.hub_url, name: hub.name };
    const row = this.rows.get(text);
    if (row) {
      const hubs = [latest, ...row.hubs.filter((h) => h.url !== latest.url)];
      this.rows.set(text, { text, count: row.count + 1, hubs, time });
      return;
    }

    if (this.rows.size >= MAX_ROWS) {
      this.dropLeast();
    }

    this.rows.set(text, { text, count: 1, hubs: [latest], time });
  }

  /** Makes room by removing the string with the fewest searches, the oldest of them */
  private dropLeast() {
    let least: SpyRow | undefined;
    for (const row of this.rows.values()) {
      if (!least || row.count < least.count || (row.count === least.count && row.time < least.time)) {
        least = row;
      }
    }

    if (least) {
      this.rows.delete(least.text);
    }
  }

  /** To be called every second */
  tick() {
    this.current = (this.current + 1) % AVERAGE_SECONDS;
    this.seconds[this.current] = 0;
  }

  /** Searches per second */
  average() {
    return this.seconds.reduce((sum, n) => sum + n, 0) / AVERAGE_SECONDS;
  }

  hitRatio() {
    return this.total ? this.hits / this.total : 0;
  }

  list() {
    return [...this.rows.values()];
  }
}
