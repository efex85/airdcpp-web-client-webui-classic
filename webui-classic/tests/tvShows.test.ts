import { describe, expect, it, vi } from 'vitest';
import { parseSchedule } from '../src/lib/tvSchedule';
import {
  addShows,
  isMine,
  parseShowSearch,
  removeShows,
  sanitizeMyShows,
  searchShows,
  searchUrl,
  showIds,
  showOf,
} from '../src/lib/tvShows';

const episode = (showId: number) =>
  parseSchedule(
    [
      {
        id: 1,
        name: 'Pilot',
        season: 1,
        number: 1,
        airdate: '2026-12-04',
        airtime: '20:00',
        airstamp: '2026-12-04T19:00:00+00:00',
        show: {
          id: showId,
          name: 'Some Show',
          url: 'https://www.tvmaze.com/shows/5/some-show',
          externals: { imdb: 'tt123' },
          language: 'English',
        },
      },
    ],
    'US',
  )[0];

describe('My shows', () => {
  it('keeps the id of the show of an episode', () => {
    expect(episode(5).showId).toBe(5);
    expect(showOf(episode(5))).toEqual({
      id: '5',
      name: 'Some Show',
      url: 'https://www.tvmaze.com/shows/5/some-show',
      imdbUrl: 'https://www.imdb.com/title/tt123/',
    });
    expect(showOf(episode(0))).toBeNull();
  });

  it('recognizes the episodes of the shows in the list', () => {
    const ids = showIds([{ id: '5', name: 'A', url: '', imdbUrl: '' }]);
    expect(isMine(episode(5), ids)).toBe(true);
    expect(isMine(episode(6), ids)).toBe(false);
    expect(isMine(episode(0), ids)).toBe(false);
  });

  it('cleans up a stored list', () => {
    const list = sanitizeMyShows([
      { id: '5', name: 'A', url: 'https://example.com/x', imdbUrl: 'javascript:alert(1)' },
      { id: '5', name: 'Again' },
      { id: 'x1', name: 'Bad id' },
      { id: '7', name: ' ' },
      { id: 8, name: 'Number id' },
      null,
      { id: '9', name: 'B', url: 'https://www.tvmaze.com/shows/9/b' },
    ]);
    expect(list).toEqual([
      { id: '5', name: 'A', url: '', imdbUrl: '' },
      { id: '9', name: 'B', url: 'https://www.tvmaze.com/shows/9/b', imdbUrl: '' },
    ]);
    expect(sanitizeMyShows('nonsense')).toEqual([]);
  });

  it('adds and removes shows', () => {
    const a = { id: '1', name: 'A', url: '', imdbUrl: '' };
    const b = { id: '2', name: 'B', url: '', imdbUrl: '' };
    expect(addShows([a], [a, b])).toEqual([a, b]);
    expect(removeShows([a, b], [a])).toEqual([b]);
    expect(removeShows([a], [b])).toEqual([a]);
  });

  it('reads the answer of the show search', () => {
    const found = parseShowSearch([
      {
        score: 1,
        show: {
          id: 3,
          name: 'FBI',
          url: 'https://www.tvmaze.com/shows/3/fbi',
          premiered: '2018-09-25',
          status: 'Running',
          network: { name: 'CBS' },
          webChannel: null,
          externals: { imdb: 'tt7587890' },
        },
      },
      { score: 0.5, show: { id: 4, name: 'Streamed', webChannel: { name: 'Netflix' } } },
      { score: 0.1, show: { name: 'No id' } },
    ]);
    expect(found).toEqual([
      {
        id: '3',
        name: 'FBI',
        url: 'https://www.tvmaze.com/shows/3/fbi',
        imdbUrl: 'https://www.imdb.com/title/tt7587890/',
        year: '2018',
        status: 'Running',
        channel: 'CBS',
      },
      { id: '4', name: 'Streamed', url: '', imdbUrl: '', year: '', status: '', channel: 'Netflix' },
    ]);
    expect(() => parseShowSearch({})).toThrow();
  });

  it('searches with an encoded query and reports problems', async () => {
    expect(searchUrl('law & order')).toBe('https://api.tvmaze.com/search/shows?q=law%20%26%20order');
    const ok = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => [] });
    expect(await searchShows('x', ok)).toEqual([]);
    expect(ok.mock.calls[0][1]).toMatchObject({ credentials: 'omit', referrerPolicy: 'no-referrer' });
    const limited = vi.fn().mockResolvedValue({ ok: false, status: 429 });
    await expect(searchShows('x', limited)).rejects.toThrow('pause');
    const broken = vi.fn().mockResolvedValue({ ok: false, status: 500 });
    await expect(searchShows('x', broken)).rejects.toThrow('500');
  });
});
