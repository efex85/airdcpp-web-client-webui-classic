// Fetched days of the TV schedule, kept by the browser. A month is too much for the storage of the settings.
import type { DayCache } from './tvLoader';
import type { DayData } from './tvSchedule';

const DATABASE = 'airdcpp-classic-tv';
/** Raised when the stored episodes change: the old ones are then thrown away */
const VERSION = 1;
const STORE = 'days';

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
      return done<DayData | undefined>(store(db, 'readonly').get(key));
    },
    set: async (key, data) => {
      const db = await opened();
      await done(store(db, 'readwrite').put(data, key));
    },
  };
};
