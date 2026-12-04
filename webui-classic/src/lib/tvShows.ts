// "My shows" of the TV schedule: the list (the same on all devices of a user) and the search of TVmaze for shows
import { imdbUrl, siteUrl, TVMAZE_API, type TvEpisode } from './tvSchedule';

export interface MyShow {
  /** The id of the show at TVmaze, as text so that lists of shows can be merged */
  id: string;
  name: string;
  url: string;
  imdbUrl: string;
}

export const MAX_SHOWS = 500;

const text = (value: unknown): string => (typeof value === 'string' ? value : '');

export const sanitizeMyShows = (value: unknown): MyShow[] => {
  const seen = new Set<string>();
  return (Array.isArray(value) ? value : [])
    .flatMap((item: any): MyShow[] => {
      const id = text(item?.id);
      if (!/^\d{1,10}$/.test(id) || !text(item?.name).trim() || seen.has(id)) {
        return [];
      }

      seen.add(id);
      return [
        {
          id,
          name: text(item.name).slice(0, 200),
          url: siteUrl(item.url),
          imdbUrl: text(item.imdbUrl).startsWith('https://www.imdb.com/title/tt') ? text(item.imdbUrl) : '',
        },
      ];
    })
    .slice(0, MAX_SHOWS);
};

/** The ids of the shows in the list */
export const showIds = (shows: MyShow[]): Set<string> => new Set(shows.map((s) => s.id));

export const isMine = (episode: Pick<TvEpisode, 'showId'>, ids: Set<string>): boolean =>
  episode.showId > 0 && ids.has(String(episode.showId));

/** The show of an episode as an entry of the list; null if TVmaze didn't give an id */
export const showOf = (e: TvEpisode): MyShow | null =>
  e.showId > 0 ? { id: String(e.showId), name: e.show, url: e.showUrl, imdbUrl: e.imdbUrl } : null;

export interface ShowResult extends MyShow {
  /** Year of the first episode, '' if not known */
  year: string;
  status: string;
  channel: string;
}

export const searchUrl = (query: string): string => `${TVMAZE_API}/search/shows?q=${encodeURIComponent(query)}`;

export const parseShowSearch = (json: unknown): ShowResult[] => {
  if (!Array.isArray(json)) {
    throw new Error('Unexpected answer from TVmaze');
  }

  return json.flatMap((item: any): ShowResult[] => {
    const show = item?.show;
    if (typeof show?.id !== 'number' || !text(show.name)) {
      return [];
    }

    return [
      {
        id: String(show.id),
        name: text(show.name),
        url: siteUrl(show.url),
        imdbUrl: imdbUrl(show.externals?.imdb),
        year: text(show.premiered).slice(0, 4),
        status: text(show.status),
        channel: text(show.network?.name) || text(show.webChannel?.name),
      },
    ];
  });
};

export const searchShows = async (query: string, fetcher: typeof fetch = fetch): Promise<ShowResult[]> => {
  // Nothing about this web interface is sent along, beyond what the browser can't leave out
  const response = await fetcher(searchUrl(query), {
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    signal: AbortSignal.timeout(20_000),
  });
  if (response.status === 429) {
    throw new Error('TVmaze asks for a short pause. Try again in a moment.');
  } else if (!response.ok) {
    throw new Error(`TVmaze answered ${response.status}`);
  }

  return parseShowSearch(await response.json());
};

/** The list with the shows added (the ones that are in it already are left as they are) */
export const addShows = (list: MyShow[], added: MyShow[]): MyShow[] => {
  const ids = showIds(list);
  return sanitizeMyShows([...list, ...added.filter((s) => !ids.has(s.id))]);
};

export const removeShows = (list: MyShow[], removed: MyShow[]): MyShow[] => {
  const ids = showIds(removed);
  return list.filter((s) => !ids.has(s.id));
};
