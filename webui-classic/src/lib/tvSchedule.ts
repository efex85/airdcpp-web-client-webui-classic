// TV episodes from the schedules of TVmaze (https://www.tvmaze.com/api, licensed CC BY-SA 4.0)

export const TVMAZE_SITE = 'https://www.tvmaze.com';
const TVMAZE_API = 'https://api.tvmaze.com';

export type TvRange = 'today' | 'week' | 'month' | 'nextmonth';

/* Sources: the schedule of a country, or the one of the streaming services that aren't tied to a country */

export const GLOBAL_STREAMING = 'web';
export const DEFAULT_SOURCES = [GLOBAL_STREAMING, 'US'];

/** The United States, the United Kingdom and the Nordic countries */
export const COUNTRIES = ['US', 'GB', 'DK', 'FI', 'IS', 'NO', 'SE'];

/** Episodes in other languages are left out. Those without a language are kept: they may well be in one of these. */
export const LANGUAGES = ['English', 'Danish', 'Finnish', 'Icelandic', 'Norwegian', 'Swedish'];
const wantedLanguage = (language: string) => !language || LANGUAGES.includes(language);

export const sourceName = (source: string): string =>
  source === GLOBAL_STREAMING
    ? 'Global streaming'
    : (new Intl.DisplayNames(['en'], { type: 'region' }).of(source) ?? source);

/** All sources, in the order in which they are offered */
export const allSources = (): string[] => [
  GLOBAL_STREAMING,
  ...[...COUNTRIES].sort((a, b) => sourceName(a).localeCompare(sourceName(b))),
];

export const sanitizeSources = (value: unknown): string[] =>
  Array.isArray(value)
    ? [...new Set(value.filter((s): s is string => s === GLOBAL_STREAMING || COUNTRIES.includes(s)))]
    : [...DEFAULT_SOURCES];

export const scheduleUrl = (source: string, date: string): string =>
  source === GLOBAL_STREAMING
    ? // An empty country leaves out the streaming services of single countries
      `${TVMAZE_API}/schedule/web?date=${date}&country=`
    : `${TVMAZE_API}/schedule?country=${source}&date=${date}`;

/* Days, written as 2026-11-30 */

const pad = (n: number) => String(n).padStart(2, '0');

export const dateKey = (d: Date): string => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** Noon of the day, which stays on the same day when the clocks are changed */
const dayOf = (key: string): Date => {
  const [year, month, day] = key.split('-').map(Number);
  return new Date(year, month - 1, day, 12);
};

export const addDays = (key: string, days: number): string => {
  const d = dayOf(key);
  d.setDate(d.getDate() + days);
  return dateKey(d);
};

/** Today, the week from Monday to Sunday, or this or the next calendar month */
export const rangeDates = (range: TvRange, today: string): string[] => {
  if (range === 'today') {
    return [today];
  }

  const d = dayOf(today);
  if (range === 'week') {
    const monday = addDays(today, -((d.getDay() + 6) % 7));
    return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  }

  const month = d.getMonth() + (range === 'nextmonth' ? 1 : 0);
  const first = dateKey(new Date(d.getFullYear(), month, 1, 12));
  const count = new Date(d.getFullYear(), month + 1, 0).getDate();
  return Array.from({ length: count }, (_, i) => addDays(first, i));
};

/** The order in which the days are fetched: today, then the coming days, then the past ones from the latest */
export const loadOrder = (dates: string[], today: string): string[] => [
  ...dates.filter((d) => d >= today).sort(),
  ...dates.filter((d) => d < today).sort().reverse(),
];

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

export const dayTitle = (key: string, today: string): string => {
  const d = dayOf(key);
  const title = `${WEEKDAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}`;
  return key === today ? `${title} (today)` : title;
};

/* Episodes */

export interface TvEpisode {
  id: number;
  url: string;
  show: string;
  showUrl: string;
  /** Page of the series on IMDb, '' if TVmaze doesn't know it */
  imdbUrl: string;
  /** Title of the episode */
  name: string;
  season: number | null;
  number: number | null;
  special: boolean;
  /** The day as the channel counts it */
  airdate: string;
  /** Time at the channel, '' if none is given */
  airtime: string;
  /** When it airs, in milliseconds; null without a time */
  start: number | null;
  channel: string;
  showType: string;
  genres: string[];
  language: string;
}

const text = (value: unknown): string => (typeof value === 'string' ? value : '');
const count = (value: unknown): number | null => (typeof value === 'number' ? value : null);

/** Only addresses of TVmaze are opened */
const siteUrl = (value: unknown): string => (text(value).startsWith(`${TVMAZE_SITE}/`) ? text(value) : '');

const imdbUrl = (id: unknown): string => (/^tt\d+$/.test(text(id)) ? `https://www.imdb.com/title/${text(id)}/` : '');

export const parseSchedule = (json: unknown, source: string): TvEpisode[] => {
  if (!Array.isArray(json)) {
    throw new Error('Unexpected answer from TVmaze');
  }

  return json.flatMap((item: any): TvEpisode[] => {
    // The streaming schedule has the show in another place
    const show = item?.show ?? item?._embedded?.show;
    if (typeof item?.id !== 'number' || !text(show?.name) || !wantedLanguage(text(show.language))) {
      return [];
    }

    const channels = [show.network, show.webChannel];
    if (source === GLOBAL_STREAMING) {
      channels.reverse();
    }

    // Without a time, the timestamp doesn't tell when the episode is released
    const start = text(item.airtime) ? Date.parse(text(item.airstamp)) : NaN;
    return [
      {
        id: item.id,
        url: siteUrl(item.url),
        show: text(show.name),
        showUrl: siteUrl(show.url),
        imdbUrl: imdbUrl(show.externals?.imdb),
        name: text(item.name),
        season: count(item.season),
        number: count(item.number),
        special: text(item.type).includes('special'),
        airdate: text(item.airdate),
        airtime: text(item.airtime),
        start: Number.isNaN(start) ? null : start,
        channel: text(channels[0]?.name) || text(channels[1]?.name),
        showType: text(show.type),
        genres: Array.isArray(show.genres) ? show.genres.map(text).filter(Boolean) : [],
        language: text(show.language),
      },
    ];
  });
};

export const episodeCode = (e: TvEpisode): string =>
  e.season !== null && e.number !== null ? `S${pad(e.season)}E${pad(e.number)}` : e.special ? 'Special' : '';

/** Day of the week and time where the browser is, e.g. "Tue 02:00"; '' without a time */
export const localTime = (start: number | null): string => {
  if (start === null) {
    return '';
  }

  const d = new Date(start);
  return `${WEEKDAYS[d.getDay()].slice(0, 3)} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

/* Searching hubs */

/** A title as it is usually written in file names: without apostrophes and punctuation */
export const searchName = (title: string): string =>
  title
    .replace(/['’‘`´]/g, '')
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ')
    .trim() || title;

/** Season numbers that are years belong to shows whose episodes are known by their date */
const numberedByYear = (e: TvEpisode) => e.season !== null && e.season >= 1900;

/** "Show name S01E02"; null for episodes without such a number */
export const episodeSearch = (e: TvEpisode): string | null =>
  e.season !== null && e.number !== null && !numberedByYear(e) ? `${searchName(e.show)} ${episodeCode(e)}` : null;

/** "Show name 2026 11 30"; null without a date */
export const dateSearch = (e: TvEpisode): string | null =>
  e.airdate ? `${searchName(e.show)} ${e.airdate.replace(/-/g, ' ')}` : null;

export const defaultSearch = (e: TvEpisode): string =>
  episodeSearch(e) ?? (numberedByYear(e) ? dateSearch(e) : null) ?? searchName(e.show);

/* Filters */

export type ChoiceField = 'channel' | 'type' | 'genre' | 'language';

/** Ticked values of a filter. Nothing ticked shows everything. */
export interface Choice {
  values: string[];
  /** Hide the ticked ones instead of showing only them */
  exclude: boolean;
}

export type Choices = Record<ChoiceField, Choice>;

export const CHOICE_FIELDS: [ChoiceField, string][] = [
  ['channel', 'Channel'],
  ['type', 'Type'],
  ['genre', 'Genre'],
  ['language', 'Language'],
];

export const noChoice = (): Choice => ({ values: [], exclude: false });

export const sanitizeChoices = (value: unknown): Choices => {
  const source = (value && typeof value === 'object' ? value : {}) as Record<string, any>;
  return Object.fromEntries(
    CHOICE_FIELDS.map(([field]) => {
      const values = source[field]?.values;
      return [
        field,
        {
          values: Array.isArray(values)
            ? values.filter((v): v is string => typeof v === 'string' && (field !== 'language' || wantedLanguage(v)))
            : [],
          exclude: source[field]?.exclude === true,
        },
      ];
    }),
  ) as Choices;
};

/** What an episode has in a field; '' stands for nothing given */
const valuesOf = (e: TvEpisode, field: ChoiceField): string[] => {
  const values = {
    channel: [e.channel],
    type: [e.showType],
    genre: e.genres,
    language: [e.language],
  }[field];
  return values.length ? values : [''];
};

export const choiceText = (value: string): string => value || 'Not given';

/** The values of a field with the number of episodes that have them. Ticked values are always listed. */
export const choiceOptions = (episodes: TvEpisode[], field: ChoiceField, ticked: string[]) => {
  const counts = new Map<string, number>(ticked.map((v) => [v, 0]));
  for (const e of episodes) {
    for (const value of valuesOf(e, field)) {
      counts.set(value, (counts.get(value) ?? 0) + 1);
    }
  }

  return [...counts]
    .map(([value, episodes]) => ({ value, episodes }))
    .sort((a, b) => Number(!a.value) - Number(!b.value) || a.value.localeCompare(b.value));
};

/** What the button of a filter says, e.g. "Type: not News +1" */
export const choiceSummary = (title: string, { values, exclude }: Choice): string => {
  if (!values.length) {
    return `${title}: all`;
  }

  const more = values.length > 1 ? ` +${values.length - 1}` : '';
  return `${title}: ${exclude ? 'not ' : ''}${choiceText(values[0])}${more}`;
};

/** What the text filter reads in each column */
const COLUMN_TEXT: Record<string, (e: TvEpisode) => string> = {
  time: (e) => localTime(e.start),
  // The name as written and as in file names, so that "greys" finds "Grey's"
  show: (e) => `${e.show}\n${searchName(e.show)}`,
  code: episodeCode,
  name: (e) => e.name,
  channel: (e) => e.channel,
  type: (e) => e.showType,
  genres: (e) => e.genres.join(', '),
  language: (e) => e.language,
  airtime: (e) => e.airtime,
  airdate: (e) => e.airdate,
};

/** The columns that are shown from the start */
export const DEFAULT_COLUMNS = ['time', 'show', 'code', 'name', 'channel', 'type', 'genres', 'language'];

/** Every word of the text filter has to be in one of the given columns */
export const filterEpisodes = <T extends TvEpisode>(
  episodes: T[],
  search: string,
  choices: Choices,
  columns: string[] = DEFAULT_COLUMNS,
): T[] => {
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  const texts = columns.flatMap((id) => COLUMN_TEXT[id] ?? []);
  const active = CHOICE_FIELDS.map(([field]) => field).filter((field) => choices[field].values.length);
  return episodes.filter((e) => {
    const row = words.length ? texts.map((text) => text(e)).join('\n').toLowerCase() : '';
    return (
      words.every((w) => row.includes(w)) &&
      active.every((field) => {
        const { values, exclude } = choices[field];
        return valuesOf(e, field).some((v) => values.includes(v)) !== exclude;
      })
    );
  });
};

/* The list */

export interface DayData {
  /** When it was fetched, in milliseconds */
  fetched: number;
  episodes: TvEpisode[];
}

export const dayKey = (source: string, date: string): string => `${source}|${date}`;

export interface TvRow extends TvEpisode {
  /** The day of the schedule that lists the episode */
  day: string;
}

/** The episodes of the given days and sources; one that is listed twice appears on the first of its days */
export const collectEpisodes = (dates: string[], sources: string[], days: Record<string, DayData>): TvRow[] => {
  const seen = new Set<number>();
  const rows: TvRow[] = [];
  for (const day of dates) {
    for (const source of sources) {
      for (const episode of days[dayKey(source, day)]?.episodes ?? []) {
        if (!seen.has(episode.id)) {
          seen.add(episode.id);
          rows.push({ ...episode, day });
        }
      }
    }
  }

  return rows;
};
