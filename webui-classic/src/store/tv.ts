// The TV schedule window: what is shown, the filters (remembered in this browser) and the fetched days
import { create } from 'zustand';
import { load, save } from '../lib/storage';
import { openCache } from '../lib/tvCache';
import { TvLoader, type LoaderState } from '../lib/tvLoader';
import {
  addDays,
  collectEpisodes,
  dateKey,
  loadOrder,
  rangeDates,
  sanitizeChoices,
  sanitizeSources,
  type Choice,
  type ChoiceField,
  type Choices,
  type TvRange,
} from '../lib/tvSchedule';

/** Stored days older than this are removed */
const KEEP_DAYS = 45;

interface TvState extends LoaderState {
  range: TvRange;
  /** The date where the browser is */
  today: string;
  sources: string[];
  choices: Choices;
}

export const useTv = create<TvState>(() => ({
  days: {},
  progress: null,
  error: null,
  range: 'today',
  today: dateKey(new Date()),
  sources: sanitizeSources(load('tvSources', null)),
  choices: sanitizeChoices(load('tvFilters', null)),
}));

/** The episodes of the chosen days and sources, before filtering */
export const shownEpisodes = (s: Pick<TvState, 'range' | 'today' | 'sources' | 'days'>) =>
  collectEpisodes(rangeDates(s.range, s.today), s.sources, s.days);

export const setRange = (range: TvRange) => useTv.setState({ range });

export const setSources = (sources: string[]) => {
  useTv.setState({ sources });
  save('tvSources', sources);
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
    cache: openCache(addDays(dateKey(new Date()), -KEEP_DAYS)),
    now: () => Date.now(),
    sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    publish: (change) => useTv.setState(change),
  }));

/** Fetches what the window shows and isn't up to date. `refresh` fetches all of it again. */
export const updateSchedule = (refresh = false) => {
  const today = dateKey(new Date());
  useTv.setState({ today });
  const { range, sources } = useTv.getState();
  const wanted = loadOrder(rangeDates(range, today), today).flatMap((date) =>
    sources.map((source) => ({ source, date })),
  );
  void getLoader().want(wanted, today, refresh);
};

/** Stops fetching while the window isn't shown */
export const pauseSchedule = () => void getLoader().want([], useTv.getState().today);
