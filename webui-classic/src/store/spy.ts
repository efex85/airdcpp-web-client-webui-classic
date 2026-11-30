// Collects the searches of other users while the Search Spy window is open
import { create } from 'zustand';
import type { IncomingSearch } from '../api/types';
import { hasAccess } from '../lib/access';
import { SpyLog, spyText, type SpyRow } from '../lib/spy';
import { load, save } from '../lib/storage';
import { reportError, useApp } from './app';
import { socket } from './session';

const EVENT = 'search_incoming_search';
/** Busy hubs send many searches a second */
const REDRAW_MS = 500;

interface SpyState {
  rows: SpyRow[];
  total: number;
  hits: number;
  hitRatio: number;
  average: number;
  ignoreTth: boolean;
}

const EMPTY = { rows: [], total: 0, hits: 0, hitRatio: 0, average: 0 };

export const useSpy = create<SpyState>(() => ({ ...EMPTY, ignoreTth: load('spyIgnoreTth', false) }));

export const setIgnoreTth = (ignoreTth: boolean) => {
  useSpy.setState({ ignoreTth });
  save('spyIgnoreTth', ignoreTth);
};

let log = new SpyLog();
let changed = false;
/** The removal of the listener of the current connection */
let listener: Promise<(() => void) | null> | null = null;
let timers: ReturnType<typeof setInterval>[] = [];

const publish = () => {
  changed = false;
  useSpy.setState({
    rows: log.list(),
    total: log.total,
    hits: log.hits,
    hitRatio: log.hitRatio(),
    average: log.average(),
  });
};

const received = (search: IncomingSearch) => {
  // TTH searches are not counted at all when they are ignored
  if (useSpy.getState().ignoreTth && spyText(search.query).startsWith('TTH:')) {
    return;
  }

  log.add(search, Math.floor(Date.now() / 1000));
  changed = true;
};

const start = () => {
  listener = socket.listen('search', EVENT, received).catch((e) => {
    reportError('Search Spy')(e);
    return null;
  });
  timers = [
    setInterval(() => changed && publish(), REDRAW_MS),
    setInterval(() => {
      log.tick();
      changed ||= log.average() !== useSpy.getState().average;
    }, 1000),
  ];
};

const stopListening = () => {
  timers.forEach(clearInterval);
  timers = [];
  listener = null;
};

const sync = () => {
  const { connection, tabs } = useApp.getState();
  const open = tabs.includes('spy');
  if (connection === 'connected' && open && hasAccess('search')) {
    if (!listener) {
      start();
    }

    return;
  }

  if (listener) {
    if (connection === 'connected') {
      // The window was closed: the client doesn't need to send the searches anymore
      void listener.then((remove) => remove?.());
      void socket.unlisten('search', [EVENT]);
    }

    // The listeners of a lost connection are gone with it
    stopListening();
  }

  // A closed window (and another login) starts from the beginning; a reconnect keeps the list
  if ((!open || connection === 'login' || connection === 'connecting') && log.total) {
    log = new SpyLog();
    publish();
  }
};

useApp.subscribe((s, previous) => {
  if (s.connection !== previous.connection || s.tabs !== previous.tabs) {
    sync();
  }
});
