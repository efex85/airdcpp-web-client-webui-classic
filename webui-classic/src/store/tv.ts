// The TV schedule window: what is shown, the filters (remembered in this browser) and the fetched days
import { create } from 'zustand';
import { load, save } from '../lib/storage';
import { openCache } from '../lib/tvCache';
import { TvLoader, type LoaderState } from '../lib/tvLoader';
import {
  addDays,
  collectEpisodes,
  loadOrder,
  rangeDates,
  sanitizeChoices,
  sanitizeSources,
  sourceDates,
  zonedTime,
  type Choice,
  type ChoiceField,
  type Choices,
  type TvRange,
} from '../lib/tvSchedule';
import { zoneOf } from '../lib/tvSettings';
import { tvDoc } from './docs';

/** Stored days older than this are removed */
const KEEP_DAYS = 45;

/** The date in the chosen time zone */
const currentDate = () => zonedTime(Date.now(), zoneOf(tvDoc.value)).date;

interface TvState extends LoaderState {
  range: TvRange;
  /** The date in the chosen time zone */
  today: string;
  sources: string[];
  choices: Choices;
  /** Only the episodes of the shows in the list */
  mineOnly: boolean;
}

export const useTv = create<TvState>(() => ({
  days: {},
  progress: null,
  error: null,
  range: 'today',
  today: currentDate(),
  sources: sanitizeSources(load('tvSources', null)),
  choices: sanitizeChoices(load('tvFilters', null)),
  mineOnly: load<unknown>('tvMine', false) === true,
}));

/** The episodes of the chosen days and sources, before filtering */
export const shownEpisodes = (s: Pick<TvState, 'range' | 'today' | 'sources' | 'days'>, zone: string) =>
  collectEpisodes(rangeDates(s.range, s.today), s.sources, s.days, zone);

export const setRange = (range: TvRange) => useTv.setState({ range });

export const setSources = (sources: string[]) => {
  useTv.setState({ sources });
  save('tvSources', sources);
};

export const setMineOnly = (mineOnly: boolean) => {
  useTv.setState({ mineOnly });
  save('tvMine', mineOnly);
};

export const setChoice = (field: ChoiceField, choice: Choice) => {
  const choices = { ...useTv.getState().choices, [field]: choice };
  useTv.setState({ choices });
  save('tvFilters', choices);
};

export const resetChoices = () => {
  const choices = sanitizeChoices(null);
  useTv.setState({ choices });
  save('tvFilters', choices);
};

let loader: TvLoader | null = null;

const getLoader = () =>
  (loader ??= new TvLoader({
    // Nothing about this web interface is sent along, beyond what the browser can't leave out
    fetch: (url) =>
      fetch(url, { credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(20_000) }),
    cache: openCache(addDays(currentDate(), -KEEP_DAYS)),
    now: () => Date.now(),
    sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    publish: (change) => useTv.setState(change),
  }));

/** Fetches what the window shows and isn't up to date. `refresh` fetches all of it again. */
export const updateSchedule = (refresh = false) => {
  const today = currentDate();
  useTv.setState({ today });
  const { range, sources } = useTv.getState();
  const wanted = loadOrder(sourceDates(rangeDates(range, today)), today).flatMap((date) =>
    sources.map((source) => ({ source, date })),
  );
  // Yesterday's schedules hold episodes of today in some time zones, so they are kept as fresh as today's
  void getLoader().want(wanted, addDays(today, -1), refresh);
};

/** Stops fetching while the window isn't shown */
export const pauseSchedule = () => void getLoader().want([], useTv.getState().today);
