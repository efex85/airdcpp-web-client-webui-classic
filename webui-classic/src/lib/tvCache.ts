// Fetched days of the TV schedule, kept by the browser. A month is too much for the storage of the settings.
import type { DayCache } from './tvLoader';
import type { DayData } from './tvSchedule';

const DATABASE = 'airdcpp-classic-tv';
const VERSION = 1;
const STORE = 'days';
/** Raised when the stored episodes change: older ones are then fetched again */
const FORMAT = 2;

const done = <T>(request: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

const open = (oldest: string) => {
  const request = indexedDB.open(DATABASE, VERSION);
  request.onupgradeneeded = () => {
    const db = request.result;
    if (db.objectStoreNames.contains(STORE)) {
      db.deleteObjectStore(STORE);
    }

    db.createObjectStore(STORE);
  };

  return done(request).then((db) => {
    const days = db.transaction(STORE, 'readwrite').objectStore(STORE);
    const keys = days.getAllKeys();
    // Keys are written as "US|2026-11-30"
    keys.onsuccess = () => keys.result.filter((k) => String(k).split('|')[1] < oldest).forEach((k) => days.delete(k));
    return db;
  });
};

/**
 * Days before `oldest` are removed when the cache is opened. Without a database (some private windows), every
 * operation fails, and the schedule is only kept while the page is open.
 */
export const openCache = (oldest: string): DayCache => {
  let database: Promise<IDBDatabase> | null = null;

  const store = (db: IDBDatabase, mode: IDBTransactionMode) => db.transaction(STORE, mode).objectStore(STORE);
  const opened = async () => (database ??= open(oldest));

  return {
    get: async (key) => {
      const db = await opened();
      const stored = await done<(DayData & { format?: number }) | undefined>(store(db, 'readonly').get(key));
      return stored?.format === FORMAT ? stored : undefined;
    },
    set: async (key, data) => {
      const db = await opened();
      await done(store(db, 'readwrite').put({ ...data, format: FORMAT }, key));
    },
  };
};
