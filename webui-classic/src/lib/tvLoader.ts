// Fetches the days of the TV schedule one at a time, within the limit of TVmaze, and keeps them
import { dayKey, parseSchedule, scheduleUrl, type DayData } from './tvSchedule';

/** TVmaze keeps its own answers for an hour. Past days change less. */
export const MAX_AGE_MS = 60 * 60 * 1000;
export const PAST_MAX_AGE_MS = 24 * 60 * 60 * 1000;

/** TVmaze allows at least 20 requests in 10 seconds; stay a little below that */
export const LIMIT = 18;
export const LIMIT_MS = 10_000;
const ATTEMPTS = 4;

export interface Wanted {
  source: string;
  date: string;
}

export interface DayCache {
  get: (key: string) => Promise<DayData | undefined>;
  set: (key: string, data: DayData) => Promise<void>;
}

export interface LoaderState {
  days: Record<string, DayData>;
  /** How many of the wanted days are up to date; null when nothing is being fetched */
  progress: { done: number; total: number } | null;
  error: string | null;
}

export interface LoaderDeps {
  fetch: (url: string) => Promise<{ ok: boolean; status: number; json: () => Promise<unknown> }>;
  cache: DayCache;
  now: () => number;
  sleep: (ms: number) => Promise<void>;
  publish: (change: Partial<LoaderState>) => void;
}

/** The server couldn't be reached at all: trying the other days wouldn't help */
class Unreachable extends Error {}

export class TvLoader {
  private days: Record<string, DayData> = {};
  private wanted: Wanted[] = [];
  private today = '';
  /** Days that have failed since they were last asked for */
  private failed = new Set<string>();
  /** Days fetched before this moment are fetched again */
  private outdated = new Map<string, number>();
  private sent: number[] = [];
  private running = false;
  private latest = 0;

  constructor(private deps: LoaderDeps) {}

  /** Replaces the list of wanted days; they are fetched in its order. An empty list stops the fetching. */
  async want(wanted: Wanted[], today: string, refresh = false): Promise<void> {
    const call = ++this.latest;
    if (!wanted.length) {
      this.wanted = [];
      return;
    }

    // What is stored is shown first, and only what is missing or old is fetched
    const stored = await Promise.all(
      wanted
        .map((w) => dayKey(w.source, w.date))
        .filter((key) => !this.days[key])
        .map(async (key) => [key, await this.deps.cache.get(key).catch(() => undefined)] as const),
    );
    if (call !== this.latest) {
      return;
    }

    const found = stored.filter((s): s is readonly [string, DayData] => !!s[1] && !this.days[s[0]]);
    if (found.length) {
      this.days = { ...this.days, ...Object.fromEntries(found) };
      this.deps.publish({ days: this.days });
    }

    this.wanted = wanted;
    this.today = today;
    this.failed.clear();
    if (refresh) {
      wanted.forEach((w) => this.outdated.set(dayKey(w.source, w.date), this.deps.now()));
    }

    this.deps.publish({ error: null });
    await this.run();
  }

  private isFresh({ source, date }: Wanted) {
    const key = dayKey(source, date);
    const data = this.days[key];
    if (!data || data.fetched < (this.outdated.get(key) ?? 0)) {
      return false;
    }

    return this.deps.now() - data.fetched < (date < this.today ? PAST_MAX_AGE_MS : MAX_AGE_MS);
  }

  private publishProgress() {
    this.deps.publish({
      progress: { done: this.wanted.filter((w) => this.isFresh(w)).length, total: this.wanted.length },
    });
  }

  private async run() {
    if (this.running) {
      // The running loop takes the new list
      return;
    }

    this.running = true;
    try {
      for (;;) {
        // The list may change while a day is being fetched
        const next = this.wanted.find((w) => !this.isFresh(w) && !this.failed.has(dayKey(w.source, w.date)));
        if (!next) {
          break;
        }

        this.publishProgress();
        const key = dayKey(next.source, next.date);
        try {
          const data = await this.fetchDay(next);
          if (!data) {
            continue;
          }

          this.days = { ...this.days, [key]: data };
          this.deps.publish({ days: this.days });
          void this.deps.cache.set(key, data).catch(() => undefined);
        } catch (e) {
          this.failed.add(key);
          this.deps.publish({ error: (e as Error).message });
          if (e instanceof Unreachable) {
            this.wanted.forEach((w) => this.failed.add(dayKey(w.source, w.date)));
          }
        }
      }
    } finally {
      this.running = false;
      this.deps.publish({ progress: null });
    }
  }

  private isWanted({ source, date }: Wanted) {
    return this.wanted.some((w) => w.source === source && w.date === date);
  }

  /** Waits until another request may be sent */
  private async turn() {
    for (;;) {
      const now = this.deps.now();
      this.sent = this.sent.filter((t) => now - t < LIMIT_MS);
      if (this.sent.length < LIMIT) {
        return;
      }

      await this.deps.sleep(LIMIT_MS - (now - this.sent[0]));
    }
  }

  /** null if the day isn't wanted any more by the time it could be fetched */
  private async fetchDay(day: Wanted): Promise<DayData | null> {
    for (let attempt = 1; ; attempt++) {
      await this.turn();
      if (!this.isWanted(day)) {
        return null;
      }

      this.sent.push(this.deps.now());

      let response;
      let json: unknown;
      try {
        response = await this.deps.fetch(scheduleUrl(day.source, day.date));
        if (response.ok) {
          json = await response.json();
        }
      } catch {
        throw new Unreachable('TVmaze could not be reached');
      }

      if (response.ok) {
        return { fetched: this.deps.now(), episodes: parseSchedule(json, day.source) };
      }

      // Too many requests
      if (response.status !== 429 || attempt === ATTEMPTS) {
        throw new Error(`TVmaze answered with error ${response.status}`);
      }

      await this.deps.sleep(LIMIT_MS);
    }
  }
}
