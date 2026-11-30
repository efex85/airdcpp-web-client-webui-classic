import { describe, expect, it } from 'vitest';
import { LIMIT, LIMIT_MS, TvLoader, type LoaderDeps, type LoaderState } from '../src/lib/tvLoader';
import {
  choiceOptions,
  choiceSummary,
  allSources,
  collectEpisodes,
  dateSearch,
  dayTitle,
  defaultSearch,
  episodeCode,
  episodeSearch,
  filterEpisodes,
  loadOrder,
  localTime,
  parseSchedule,
  rangeDates,
  sanitizeChoices,
  sanitizeSources,
  scheduleUrl,
  searchName,
  sourceDates,
  zonedTime,
  type DayData,
  type TvEpisode,
  type TvRow,
} from '../src/lib/tvSchedule';
import { deviceZone, sanitizeTvSettings, withQuality, zoneNames, zoneOf } from '../src/lib/tvSettings';

// The shapes of TVmaze's answers, with the fields that are used
const networkItem = {
  id: 1,
  url: 'https://www.tvmaze.com/episodes/1/a',
  name: 'Pilot',
  season: 1,
  number: 2,
  type: 'regular',
  airdate: '2026-11-30',
  airtime: '20:00',
  airstamp: '2026-12-01T01:00:00+00:00',
  show: {
    name: "Grey's Anatomy",
    url: 'https://www.tvmaze.com/shows/1/greys',
    type: 'Scripted',
    language: 'English',
    genres: ['Drama', 'Medical'],
    network: { name: 'ABC' },
    webChannel: null,
  },
};
const streamingItem = {
  id: 2,
  url: 'https://www.tvmaze.com/episodes/2/b',
  name: 'Episode 3',
  season: 2,
  number: 3,
  type: 'regular',
  airdate: '2026-11-30',
  airtime: '',
  airstamp: '2026-11-30T12:00:00+00:00',
  _embedded: {
    show: { name: 'The Champions', type: 'Reality', language: null, genres: [], network: null, webChannel: { name: 'YouTube' } },
  },
};

const episode = (change: Partial<TvEpisode> = {}): TvEpisode => ({ ...parseSchedule([networkItem], 'US')[0], ...change });
const row = (change: Partial<TvEpisode> = {}): TvRow => {
  const e = episode(change);
  return { ...e, day: e.airdate, time: localTime(e.start, 'Europe/Stockholm') };
};

describe('TVmaze addresses', () => {
  it('asks for a country or for the global streaming services', () => {
    expect(scheduleUrl('US', '2026-11-30')).toBe('https://api.tvmaze.com/schedule?country=US&date=2026-11-30');
    expect(scheduleUrl('web', '2026-11-30')).toBe('https://api.tvmaze.com/schedule/web?date=2026-11-30&country=');
  });

  it('offers global streaming, the US, the UK and the Nordic countries', () => {
    expect(allSources().sort()).toEqual(['DK', 'FI', 'GB', 'IS', 'NO', 'SE', 'US', 'web']);
    expect(allSources()[0]).toBe('web');
    // A country chosen earlier that is no longer offered
    expect(sanitizeSources(['DE', 'SE'])).toEqual(['SE']);
  });

  it('keeps only known sources', () => {
    expect(sanitizeSources(null)).toEqual(['web', 'US']);
    expect(sanitizeSources(['SE', 'xx', 'SE', 'web', 4])).toEqual(['SE', 'web']);
    expect(sanitizeSources([])).toEqual([]);
  });
});

describe('days', () => {
  it('gives the next calendar month, also into the next year', () => {
    const next = rangeDates('nextmonth', '2026-11-30');
    expect([next[0], next.at(-1), next.length]).toEqual(['2026-12-01', '2026-12-31', 31]);
    expect(rangeDates('nextmonth', '2026-12-31')[0]).toBe('2027-01-01');
    // January 31 is followed by February, not March
    expect(rangeDates('nextmonth', '2027-01-31')).toHaveLength(28);
    expect(rangeDates('nextmonth', '2027-01-31')[0]).toBe('2027-02-01');
    expect(new Set(rangeDates('nextmonth', '2026-02-15')).size).toBe(31);
  });

  it('gives today, the week from Monday and the calendar month', () => {
    expect(rangeDates('today', '2026-11-30')).toEqual(['2026-11-30']);
    // 30 November 2026 is a Monday
    expect(rangeDates('week', '2026-11-30')).toEqual([
      '2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06',
    ]);
    // A Sunday belongs to the week that began six days earlier
    expect(rangeDates('week', '2026-11-29')[0]).toBe('2026-11-23');
    const month = rangeDates('month', '2026-02-10');
    expect([month[0], month.at(-1), month.length]).toEqual(['2026-02-01', '2026-02-28', 28]);
    expect(rangeDates('month', '2028-02-10')).toHaveLength(29);
    // The clocks change at the end of March
    expect(new Set(rangeDates('month', '2026-03-15')).size).toBe(31);
  });

  it('fetches today first, then the coming days and then the past ones', () => {
    expect(loadOrder(['2026-11-01', '2026-11-02', '2026-11-03', '2026-11-04'], '2026-11-03')).toEqual([
      '2026-11-03', '2026-11-04', '2026-11-02', '2026-11-01',
    ]);
  });

  it('names the days', () => {
    expect(dayTitle('2026-11-30', '2026-11-30')).toBe('Monday 30 November (today)');
    expect(dayTitle('2026-12-01', '2026-11-30')).toBe('Tuesday 1 December');
  });
});

describe('episodes', () => {
  it('reads network and streaming items', () => {
    const [network] = parseSchedule([networkItem], 'US');
    expect(network).toMatchObject({ show: "Grey's Anatomy", channel: 'ABC', airtime: '20:00', genres: ['Drama', 'Medical'] });
    expect(network.start).toBe(Date.parse('2026-12-01T01:00:00+00:00'));

    const [streaming] = parseSchedule([streamingItem], 'web');
    expect(streaming).toMatchObject({ show: 'The Champions', channel: 'YouTube', language: '', genres: [] });
    // No time is given, so none is shown
    expect(streaming.start).toBeNull();
    expect(localTime(streaming.start, 'UTC')).toBe('');
  });

  it('skips unusable items and rejects other answers', () => {
    expect(parseSchedule([null, {}, { id: 3 }, networkItem], 'US')).toHaveLength(1);
    expect(() => parseSchedule({ message: 'no' }, 'US')).toThrow('Unexpected');
  });

  it('leaves out other languages, but not episodes without one', () => {
    const items = ['English', 'Danish', 'Finnish', 'Icelandic', 'Norwegian', 'Swedish', null, 'Spanish', 'German'].map(
      (language, id) => ({ ...networkItem, id, show: { ...networkItem.show, language } }),
    );
    expect(parseSchedule(items, 'US').map((e) => e.language)).toEqual([
      'English', 'Danish', 'Finnish', 'Icelandic', 'Norwegian', 'Swedish', '',
    ]);
  });

  it('links to IMDb when TVmaze knows the series there', () => {
    const withImdb = (imdb: unknown) =>
      parseSchedule([{ ...networkItem, show: { ...networkItem.show, externals: { imdb } } }], 'US')[0].imdbUrl;
    expect(withImdb('tt38652227')).toBe('https://www.imdb.com/title/tt38652227/');
    expect([null, '', 'tt12/../x', 'https://example.org', 5].map(withImdb)).toEqual(['', '', '', '', '']);
    expect(episode().imdbUrl).toBe('');
  });

  it('only keeps addresses of TVmaze', () => {
    const [e] = parseSchedule([{ ...networkItem, url: 'javascript:alert(1)' }], 'US');
    expect(e.url).toBe('');
  });

  it('shows the day and time in the chosen time zone', () => {
    const start = Date.parse('2026-12-01T01:00:00+00:00');
    expect(localTime(start, 'Europe/Stockholm')).toBe('Tue 02:00');
    expect(localTime(start, 'America/New_York')).toBe('Mon 20:00');
    expect(localTime(start, 'UTC')).toBe('Tue 01:00');
    expect(localTime(start, 'Asia/Kolkata')).toBe('Tue 06:30');
    // Midnight is 00, and summer time is followed
    expect(localTime(Date.parse('2026-11-30T23:00:00Z'), 'Europe/Stockholm')).toBe('Tue 00:00');
    expect(localTime(Date.parse('2026-07-01T22:30:00Z'), 'Europe/Stockholm')).toBe('Thu 00:30');
    expect(zonedTime(Date.parse('2026-12-31T23:30:00Z'), 'Europe/Stockholm').date).toBe('2027-01-01');
  });

  it('writes episode numbers', () => {
    expect(episodeCode(episode())).toBe('S01E02');
    expect(episodeCode(episode({ season: 22, number: 118 }))).toBe('S22E118');
    expect(episodeCode(episode({ number: null, special: true }))).toBe('Special');
    expect(episodeCode(episode({ number: null }))).toBe('');
  });

  it('builds searches', () => {
    expect(searchName("Grey's Anatomy")).toBe('Greys Anatomy');
    expect(searchName('Law & Order: Special Victims Unit (US)')).toBe('Law Order Special Victims Unit US');
    expect(searchName('Allt för Sverige')).toBe('Allt för Sverige');
    expect(searchName('???')).toBe('???');
    expect(episodeSearch(episode())).toBe('Greys Anatomy S01E02');
    expect(dateSearch(episode())).toBe('Greys Anatomy 2026 11 30');
    expect(defaultSearch(episode())).toBe('Greys Anatomy S01E02');
    // Numbered by year: found by the date
    expect(episodeSearch(episode({ season: 2026 }))).toBeNull();
    expect(defaultSearch(episode({ season: 2026 }))).toBe('Greys Anatomy 2026 11 30');
    expect(defaultSearch(episode({ number: null }))).toBe('Greys Anatomy');
  });

  it('asks for the days of TVmaze before and after the shown ones', () => {
    expect(sourceDates(['2026-11-30'])).toEqual(['2026-11-29', '2026-11-30', '2026-12-01']);
    const month = sourceDates(rangeDates('nextmonth', '2026-12-05'));
    expect([month[0], month.at(-1), month.length]).toEqual(['2026-12-31', '2027-02-01', 33]);
  });
});

describe('days in the chosen time zone', () => {
  const at = (id: number, airstamp: string, airdate: string) => episode({ id, start: Date.parse(airstamp), airdate });
  const fetched = (episodes: TvEpisode[]) => ({ fetched: 0, episodes });
  const days = {
    // A late evening show, filed by TVmaze under the day after the date that it states
    'US|2026-11-29': fetched([at(1, '2026-11-29T20:00:00-05:00', '2026-11-29')]),
    'US|2026-11-30': fetched([
      at(2, '2026-11-30T00:00:00-05:00', '2026-11-29'),
      at(3, '2026-11-30T20:00:00-05:00', '2026-11-30'),
      at(4, '2026-11-30T12:30:00-05:00', '2026-11-30'),
      episode({ id: 5, start: null, airdate: '2026-11-30' }),
    ]),
    'US|2026-12-01': fetched([episode({ id: 6, start: null, airdate: '2026-12-01' })]),
  };
  const ids = (date: string, zone: string) =>
    collectEpisodes([date], ['US'], days, zone).map((r) => r.id).sort();

  it('lists an episode on the day that it starts there', () => {
    // In Sweden, Monday evening in New York is Tuesday, and Sunday evening is Monday
    expect(ids('2026-11-30', 'Europe/Stockholm')).toEqual([1, 2, 4, 5]);
    expect(ids('2026-12-01', 'Europe/Stockholm')).toEqual([3, 6]);
    expect(ids('2026-11-30', 'America/New_York')).toEqual([2, 3, 4, 5]);
    expect(ids('2026-11-29', 'America/New_York')).toEqual([1]);
    expect(ids('2026-12-01', 'Pacific/Auckland')).toEqual([3, 4, 6]);
  });

  it('keeps episodes without a time on their release date', () => {
    for (const zone of ['Pacific/Honolulu', 'Pacific/Kiritimati']) {
      expect(ids('2026-11-30', zone)).toContain(5);
    }
  });

  it('gives each row its day and time', () => {
    const rows = collectEpisodes(['2026-12-01'], ['US'], days, 'Europe/Stockholm');
    expect(rows.map((r) => [r.id, r.day, r.time, r.airdate])).toEqual([
      [3, '2026-12-01', 'Tue 02:00', '2026-11-30'],
      [6, '2026-12-01', '', '2026-12-01'],
    ]);
  });

  it('lists an episode once, and only those of the chosen sources', () => {
    const twice = {
      'US|2026-11-30': fetched([at(1, '2026-11-30T12:00:00Z', '2026-11-30')]),
      'US|2026-12-01': fetched([at(1, '2026-11-30T12:00:00Z', '2026-11-30')]),
      'SE|2026-11-30': fetched([at(9, '2026-11-30T12:00:00Z', '2026-11-30')]),
    };
    expect(collectEpisodes(['2026-11-30', '2026-12-01'], ['US'], twice, 'UTC').map((r) => r.id)).toEqual([1]);
  });
});

describe('settings', () => {
  it('starts enabled, with the zone of the device and 1080p', () => {
    expect(sanitizeTvSettings(null)).toEqual({ enabled: true, timezone: 'auto', quality: '1080p' });
    expect(zoneOf(sanitizeTvSettings(null))).toBe(deviceZone());
  });

  it('keeps usable values only', () => {
    const chosen = { enabled: false, timezone: 'Europe/Stockholm', quality: '' };
    expect(sanitizeTvSettings(chosen)).toEqual(chosen);
    expect(zoneOf(chosen)).toBe('Europe/Stockholm');
    expect(sanitizeTvSettings({ enabled: 'no', timezone: 'Mars/Olympus', quality: 7 })).toEqual(sanitizeTvSettings(null));
    expect(sanitizeTvSettings({ quality: 'x'.repeat(500) }).quality).toHaveLength(100);
  });

  it('offers the time zones, with UTC first', () => {
    const zones = zoneNames();
    expect(zones[0]).toBe('UTC');
    expect(zones).toContain('Europe/Stockholm');
    expect(zones.filter((z) => z === 'UTC')).toHaveLength(1);
  });

  it('adds the quality after a search', () => {
    expect(withQuality('Greys Anatomy S22E08', '1080p')).toBe('Greys Anatomy S22E08 1080p');
    expect(withQuality('Greys Anatomy', '  2160p   WEB ')).toBe('Greys Anatomy 2160p WEB');
    expect(withQuality('Greys Anatomy', '')).toBe('Greys Anatomy');
    expect(withQuality('Greys Anatomy', '   ')).toBe('Greys Anatomy');
  });
});

describe('filters', () => {
  const list = [
    row({ id: 1 }),
    row({ id: 2, show: 'Evening News', name: 'Monday', showType: 'News', genres: [], channel: 'CBS' }),
  ];
  const none = sanitizeChoices(null);
  const ids = (search: string, change: object = {}) =>
    filterEpisodes(list, search, { ...none, ...change }).map((e) => e.id);

  it('searches every column that is shown', () => {
    // Episode number, channel, type, genres, language and your time
    expect(ids('s01e02')).toEqual([1, 2]);
    expect(ids('cbs')).toEqual([2]);
    expect(ids('scripted greys')).toEqual([1]);
    expect(ids('medical')).toEqual([1]);
    expect(ids('english abc')).toEqual([1]);
    expect(ids('tue 02:00')).toEqual([1, 2]);
    // Hidden columns are left out unless they are shown
    expect(ids('20:00')).toEqual([]);
    expect(filterEpisodes(list, '20:00', none, ['airtime']).map((e) => e.id)).toEqual([1, 2]);
    expect(filterEpisodes(list, 'cbs', none, ['show'])).toEqual([]);
    // The links aren't searched
    expect(ids('tvmaze')).toEqual([]);
    expect(ids('imdb')).toEqual([]);
  });

  it('searches show names and titles', () => {
    expect(ids('')).toEqual([1, 2]);
    expect(ids('greys pil')).toEqual([1]);
    expect(ids("grey's")).toEqual([1]);
    expect(ids('news monday')).toEqual([2]);
    expect(ids('absent')).toEqual([]);
  });

  it('shows or hides the ticked values', () => {
    expect(ids('', { type: { values: ['News'], exclude: false } })).toEqual([2]);
    expect(ids('', { type: { values: ['News'], exclude: true } })).toEqual([1]);
    // Any of the genres counts
    expect(ids('', { genre: { values: ['Medical'], exclude: false } })).toEqual([1]);
    expect(ids('', { genre: { values: ['Medical'], exclude: true } })).toEqual([2]);
    expect(ids('', { genre: { values: [''], exclude: false } })).toEqual([2]);
    expect(ids('', { channel: { values: ['ABC', 'CBS'], exclude: false }, type: { values: ['News'], exclude: true } })).toEqual([1]);
  });

  it('lists the choices with their numbers, and ticked ones that are absent', () => {
    expect(choiceOptions(list, 'genre', ['Western'])).toEqual([
      { value: 'Drama', episodes: 1 },
      { value: 'Medical', episodes: 1 },
      { value: 'Western', episodes: 0 },
      { value: '', episodes: 1 },
    ]);
  });

  it('summarizes a filter', () => {
    expect(choiceSummary('Type', { values: [], exclude: true })).toBe('Type: all');
    expect(choiceSummary('Type', { values: ['News', 'Sports'], exclude: true })).toBe('Type: not News +1');
    expect(choiceSummary('Genre', { values: [''], exclude: false })).toBe('Genre: Not given');
  });

  it('forgets chosen languages that are no longer offered', () => {
    expect(sanitizeChoices({ language: { values: ['Spanish', 'Swedish', ''], exclude: false } }).language.values).toEqual([
      'Swedish',
      '',
    ]);
  });

  it('ignores damaged stored filters', () => {
    expect(sanitizeChoices({ type: { values: [1, 'News'], exclude: 'yes' }, genre: 5 }).type).toEqual({
      values: ['News'],
      exclude: false,
    });
  });
});

describe('fetching', () => {
  const setup = (answer: (url: string, n: number) => number | 'offline' = () => 200, stored: Record<string, DayData> = {}) => {
    let time = 1_000_000;
    const requests: { url: string; at: number }[] = [];
    const state: LoaderState = { days: {}, progress: null, error: null };
    const kept: Record<string, DayData> = { ...stored };
    const deps: LoaderDeps = {
      fetch: async (url) => {
        requests.push({ url, at: time });
        const status = answer(url, requests.length);
        if (status === 'offline') {
          throw new TypeError('offline');
        }

        return { ok: status === 200, status, json: async () => [{ ...networkItem, id: requests.length }] };
      },
      cache: { get: async (key) => kept[key], set: async (key, data) => void (kept[key] = data) },
      now: () => time,
      sleep: async (ms) => void (time += ms),
      publish: (change) => Object.assign(state, change),
    };
    return { loader: new TvLoader(deps), requests, state, kept, pass: (ms: number) => (time += ms) };
  };
  const days = (count: number) =>
    Array.from({ length: count }, (_, i) => ({ source: 'US', date: `2026-12-${String(i + 1).padStart(2, '0')}` }));

  it('fetches each day once and keeps it', async () => {
    const t = setup();
    await t.loader.want(days(2), '2026-12-01');
    await t.loader.want(days(2), '2026-12-01');
    expect(t.requests).toHaveLength(2);
    expect(Object.keys(t.kept)).toEqual(['US|2026-12-01', 'US|2026-12-02']);
    expect(t.state.progress).toBeNull();
    expect(t.state.error).toBeNull();
  });

  it('stays within the limit of TVmaze', async () => {
    const t = setup();
    await t.loader.want(days(31).concat(days(31).map((d) => ({ ...d, source: 'web' }))), '2026-12-01');
    expect(t.requests).toHaveLength(62);
    t.requests.slice(LIMIT).forEach((r, i) => expect(r.at - t.requests[i].at).toBeGreaterThanOrEqual(LIMIT_MS));
  });

  it('uses stored days until they are old: an hour, past days a day', async () => {
    const stored = { 'US|2026-12-01': { fetched: 1_000_000, episodes: [] }, 'US|2026-12-02': { fetched: 1_000_000, episodes: [] } };
    const t = setup(undefined, stored);
    await t.loader.want(days(2), '2026-12-02');
    expect(t.requests).toHaveLength(0);
    expect(Object.keys(t.state.days)).toHaveLength(2);

    t.pass(2 * 60 * 60 * 1000);
    await t.loader.want(days(2), '2026-12-02');
    expect(t.requests.map((r) => r.url.slice(-10))).toEqual(['2026-12-02']);

    t.pass(23 * 60 * 60 * 1000);
    await t.loader.want(days(1), '2026-12-02');
    expect(t.requests).toHaveLength(2);
  });

  it('fetches everything again when asked to', async () => {
    const t = setup();
    await t.loader.want(days(2), '2026-12-01');
    t.pass(1000);
    await t.loader.want(days(2), '2026-12-01', true);
    expect(t.requests).toHaveLength(4);
  });

  it('waits and tries again when there were too many requests', async () => {
    const t = setup((_, n) => (n === 1 ? 429 : 200));
    await t.loader.want(days(1), '2026-12-01');
    expect(t.requests).toHaveLength(2);
    expect(t.requests[1].at - t.requests[0].at).toBeGreaterThanOrEqual(LIMIT_MS);
    expect(t.state.error).toBeNull();
  });

  it('goes on after a day that fails', async () => {
    const t = setup((url) => (url.endsWith('2026-12-01') ? 500 : 200));
    await t.loader.want(days(3), '2026-12-01');
    expect(t.requests).toHaveLength(3);
    expect(t.state.error).toBe('TVmaze answered with error 500');
    expect(Object.keys(t.state.days)).toEqual(['US|2026-12-02', 'US|2026-12-03']);
  });

  it('stops when TVmaze cannot be reached, and tries again when asked', async () => {
    let offline = true;
    const t = setup(() => (offline ? 'offline' : 200));
    await t.loader.want(days(5), '2026-12-01');
    expect(t.requests).toHaveLength(1);
    expect(t.state.error).toBe('TVmaze could not be reached');
    offline = false;
    await t.loader.want(days(5), '2026-12-01');
    expect(t.requests).toHaveLength(6);
    expect(t.state.error).toBeNull();
  });

  it('fetches nothing more once stopped', async () => {
    let stop = () => {};
    const t = setup(() => {
      stop();
      return 200;
    });
    stop = () => void t.loader.want([], '2026-12-01');
    await t.loader.want(days(5), '2026-12-01');
    expect(t.requests).toHaveLength(1);
    expect(t.state.progress).toBeNull();
  });
});
