import { RefreshCw, SlidersHorizontal, Star, Tv, X } from 'lucide-react';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { copyText, openSearch } from '../actions';
import { DataTable, type Column, type RowMenu } from '../components/DataTable';
import { useAccess } from '../lib/access';
import {
  allSources,
  CHOICE_FIELDS,
  choiceOptions,
  choiceSummary,
  choiceText,
  dateSearch,
  dayKey,
  dayTitle,
  DEFAULT_COLUMNS,
  defaultSearch,
  episodeCode,
  episodeSearch,
  filterEpisodes,
  noChoice,
  rangeDates,
  searchName,
  sourceDates,
  sourceName,
  TVMAZE_SITE,
  type ChoiceField,
  type TvRange,
  type TvRow,
} from '../lib/tvSchedule';
import { withQuality, zoneOf } from '../lib/tvSettings';
import {
  addShows,
  isMine,
  removeShows,
  searchShows,
  showIds,
  showOf,
  type MyShow,
  type ShowResult,
} from '../lib/tvShows';
import { useIsMobile } from '../lib/useIsMobile';
import { myShowsDoc, tvDoc, useDoc } from '../store/docs';
import {
  pauseSchedule,
  resetChoices,
  setChoice,
  setMineOnly,
  setRange,
  setSources,
  shownEpisodes,
  updateSchedule,
  useTv,
} from '../store/tv';
import { showCustomDialog } from '../store/ui';

/** Old schedules are fetched again while the window is open */
const CHECK_MS = 60_000;
/** Longer lists of choices can be searched */
const SEARCHABLE = 12;

const RANGES: [TvRange, string][] = [
  ['today', 'Today'],
  ['week', 'This week'],
  ['month', 'This month'],
  ['nextmonth', 'Next month'],
];

/** A link in a row, which does nothing to the row itself */
const link = (url: string, label: string) =>
  url ? (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      onMouseDown={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => e.key === 'Enter' && e.stopPropagation()}
    >
      {label}
    </a>
  ) : (
    ''
  );

const COLUMNS: Column<TvRow>[] = [
  {
    id: 'time',
    title: 'Your time',
    width: 85,
    mobile: 'right',
    // Episodes without a time come last
    value: (e) => e.start ?? Number.MAX_SAFE_INTEGER,
    render: (e) => e.time,
  },
  { id: 'show', title: 'Show', width: 260, value: (e) => e.show },
  { id: 'code', title: 'Episode', width: 85, mobile: 'detail', keep: true, value: episodeCode },
  { id: 'name', title: 'Title', width: 230, mobile: 'detail', value: (e) => e.name },
  { id: 'channel', title: 'Channel', width: 140, mobile: 'detail', keep: true, value: (e) => e.channel },
  { id: 'type', title: 'Type', width: 90, value: (e) => e.showType },
  { id: 'genres', title: 'Genres', width: 180, value: (e) => e.genres.join(', ') },
  { id: 'language', title: 'Language', width: 90, value: (e) => e.language },
  { id: 'airtime', title: 'Channel time', width: 90, defaultHidden: true, value: (e) => e.airtime },
  { id: 'airdate', title: 'Air date', width: 85, defaultHidden: true, value: (e) => e.airdate },
  {
    id: 'tvmaze',
    title: 'TVmaze',
    width: 65,
    value: (e) => (e.url || e.showUrl ? 'TVmaze' : ''),
    render: (e) => link(e.url || e.showUrl, 'TVmaze'),
  },
  {
    id: 'imdb',
    title: 'IMDb',
    width: 55,
    value: (e) => (e.imdbUrl ? 'IMDb' : ''),
    render: (e) => link(e.imdbUrl, 'IMDb'),
  },
];

const useShownEpisodes = () => {
  const range = useTv((s) => s.range);
  const today = useTv((s) => s.today);
  const sources = useTv((s) => s.sources);
  const days = useTv((s) => s.days);
  const zone = zoneOf(useDoc(tvDoc));
  return useMemo(() => shownEpisodes({ range, today, sources, days }, zone), [range, today, sources, days, zone]);
};

const SourceList = ({ close }: { close: () => void }) => {
  const sources = useTv((s) => s.sources);

  const toggle = (source: string, on: boolean) =>
    setSources(allSources().filter((s) => (s === source ? on : sources.includes(s))));

  return (
    <>
      <div className="dialog-body">
        <p>The schedules to show. Each of them is fetched for every day, so more of them take longer to load.</p>
        <div className="tv-choices">
          {allSources().map((source) => (
            <label key={source} className="check-field">
              <input type="checkbox" checked={sources.includes(source)} onChange={(e) => toggle(source, e.target.checked)} />
              {sourceName(source)}
            </label>
          ))}
        </div>
      </div>
      <div className="dialog-buttons">
        <button type="button" onClick={close}>
          Done
        </button>
      </div>
    </>
  );
};

const ChoiceList = ({ field, title, close }: { field: ChoiceField; title: string; close: () => void }) => {
  const choice = useTv((s) => s.choices[field]);
  const episodes = useShownEpisodes();
  const [find, setFind] = useState('');
  const options = choiceOptions(episodes, field, choice.values);
  const found = options.filter((o) => choiceText(o.value).toLowerCase().includes(find.toLowerCase()));

  const toggle = (value: string, on: boolean) =>
    setChoice(field, {
      ...choice,
      values: on ? [...choice.values, value] : choice.values.filter((v) => v !== value),
    });

  const mode = (exclude: boolean, label: string) => (
    <label className="check-field">
      <input
        type="radio"
        name={`tv-${field}`}
        checked={choice.exclude === exclude}
        onChange={() => setChoice(field, { ...choice, exclude })}
      />
      {label}
    </label>
  );

  return (
    <>
      <div className="dialog-body">
        <div className="tv-mode">
          {mode(false, 'Show only the ticked')}
          {mode(true, 'Hide the ticked')}
        </div>
        {options.length > SEARCHABLE && (
          <input
            type="search"
            placeholder="Find..."
            aria-label={`Find ${title.toLowerCase()}`}
            value={find}
            onChange={(e) => setFind(e.target.value)}
          />
        )}
        <div className="tv-choices">
          {found.map(({ value, episodes }) => (
            <label key={value} className="check-field">
              <input
                type="checkbox"
                checked={choice.values.includes(value)}
                onChange={(e) => toggle(value, e.target.checked)}
              />
              <span>{choiceText(value)}</span>
              <span className="tv-count">{episodes}</span>
            </label>
          ))}
        </div>
      </div>
      <div className="dialog-buttons">
        <button type="button" disabled={!choice.values.length} onClick={() => setChoice(field, noChoice())}>
          Clear
        </button>
        <button type="button" onClick={close}>
          Done
        </button>
      </div>
    </>
  );
};

const byName = (a: MyShow, b: MyShow) =>
  a.name.localeCompare(b.name, undefined, { sensitivity: 'base', numeric: true });

const MyShowsDialog = ({ close }: { close: () => void }) => {
  const shows = useDoc(myShowsDoc);
  const ids = showIds(shows);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<ShowResult[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const find = async () => {
    const text = query.trim();
    if (!text || busy) {
      return;
    }

    setBusy(true);
    setError(null);
    try {
      setResults(await searchShows(text));
    } catch (e) {
      setResults(null);
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const toggle = (show: MyShow) =>
    myShowsDoc.set(ids.has(show.id) ? removeShows(shows, [show]) : addShows(shows, [show]));

  const detail = (r: ShowResult) => [r.year, r.channel, r.status].filter(Boolean).join(' · ');

  return (
    <>
      <div className="dialog-body tv-shows">
        <form
          className="tv-find"
          onSubmit={(e) => {
            e.preventDefault();
            void find();
          }}
        >
          <input
            type="search"
            placeholder="Search TVmaze for a show to add..."
            aria-label="Search for a show"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            autoFocus
          />
          <button type="submit" disabled={busy || !query.trim()}>
            {busy ? 'Searching…' : 'Search'}
          </button>
        </form>
        {error && (
          <div className="tv-error" role="alert">
            {error}
          </div>
        )}
        {results && (
          <>
            <h4>Found</h4>
            <ul className="tv-show-list" aria-label="Found shows">
              {results.map((r) => (
                <li key={r.id}>
                  <span className="tv-show-name">
                    {r.name} <span className="tv-count">{detail(r)}</span>
                  </span>
                  <button type="button" onClick={() => toggle(r)}>
                    {ids.has(r.id) ? 'Remove' : 'Add'}
                  </button>
                </li>
              ))}
              {!results.length && <li className="tv-count">No shows found</li>}
            </ul>
          </>
        )}
        <h4>My shows ({shows.length})</h4>
        <ul className="tv-show-list" aria-label="My shows">
          {[...shows].sort(byName).map((s) => (
            <li key={s.id}>
              <span className="tv-show-name">{s.name}</span>
              <button type="button" title="Remove from My shows" aria-label={`Remove ${s.name}`} onClick={() => toggle(s)}>
                <X size={12} />
              </button>
            </li>
          ))}
          {!shows.length && (
            <li className="tv-count">Nothing yet. Search for a show, or right-click an episode and choose Add.</li>
          )}
        </ul>
      </div>
      <div className="dialog-buttons">
        <button type="button" onClick={close}>
          Done
        </button>
      </div>
    </>
  );
};

const copyLine = (e: TvRow) => [e.show, episodeCode(e), e.name].filter(Boolean).join(' - ');

export const TvSchedule = ({ active }: { active: boolean }) => {
  const range = useTv((s) => s.range);
  const today = useTv((s) => s.today);
  const sources = useTv((s) => s.sources);
  const days = useTv((s) => s.days);
  const choices = useTv((s) => s.choices);
  const mineOnly = useTv((s) => s.mineOnly);
  const progress = useTv((s) => s.progress);
  const error = useTv((s) => s.error);
  const all = useShownEpisodes();
  const [search, setSearch] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  /** The columns that the text filter looks in: those that are shown */
  const [columns, setColumns] = useState(DEFAULT_COLUMNS);
  const mobile = useIsMobile();
  const canSearch = useAccess()('search');
  const settings = useDoc(tvDoc);
  const zone = zoneOf(settings);
  const myShows = useDoc(myShowsDoc);
  const mine = useMemo(() => showIds(myShows), [myShows]);

  // A window that is opened again starts with today
  useEffect(() => () => setRange('today'), []);

  useEffect(() => {
    if (!active) {
      return;
    }

    updateSchedule();
    const timer = setInterval(() => updateSchedule(), CHECK_MS);
    return () => {
      clearInterval(timer);
      pauseSchedule();
    };
  }, [active, range, sources, zone]);

  const rows = useMemo(
    () => filterEpisodes(mineOnly ? all.filter((e) => isMine(e, mine)) : all, search, choices, columns),
    [all, search, choices, columns, mineOnly, mine],
  );
  const groups = useMemo(
    () =>
      range === 'today' ? undefined : rangeDates(range, today).map((day) => ({ id: day, title: dayTitle(day, today) })),
    [range, today],
  );

  const find = (pattern: string) => openSearch({ pattern: withQuality(pattern, settings.quality) });
  const open = (url: string) => window.open(url, '_blank', 'noopener,noreferrer');

  const menu = (items: TvRow[]): RowMenu => {
    const one = items.length === 1 ? items[0] : null;
    const entry = (label: string, pattern: string | null) => ({
      label,
      // The one that a double click runs
      bold: !!one && pattern === defaultSearch(one),
      disabled: !canSearch || !pattern,
      onClick: () => find(pattern!),
    });

    return {
      entries: [
        entry('Search episode', one && episodeSearch(one)),
        entry('Search show', one && searchName(one.show)),
        entry('Search air date', one && dateSearch(one)),
        'separator',
        items.some((e) => e.showId > 0) && items.every((e) => e.showId <= 0 || isMine(e, mine))
          ? {
              label: 'Remove from My shows',
              onClick: () => myShowsDoc.set(removeShows(myShows, items.flatMap((e) => showOf(e) ?? []))),
            }
          : {
              label: 'Add to My shows',
              disabled: !items.some((e) => e.showId > 0),
              onClick: () => myShowsDoc.set(addShows(myShows, items.flatMap((e) => showOf(e) ?? []))),
            },
        { label: 'Copy', onClick: () => void copyText(items.map(copyLine).join('\n')) },
        { label: 'Open on TVmaze', disabled: !(one?.url || one?.showUrl), onClick: () => open(one!.url || one!.showUrl) },
        { label: 'Open on IMDb', disabled: !one?.imdbUrl, onClick: () => open(one!.imdbUrl) },
      ],
    };
  };

  const dialog = (title: string, body: (close: () => void) => ReactNode) =>
    void showCustomDialog(title, (close) => body(() => close(null)));

  const filtered = CHOICE_FIELDS.filter(([field]) => choices[field].values.length).length;
  // Filtered episodes are shown from the first one on
  const filtering = !!search.trim() || filtered > 0 || mineOnly;
  const startAtGroup = filtering ? null : range === 'week' || range === 'month' ? today : undefined;
  const sourceSummary = sources.length
    ? `Sources: ${sourceName(sources[0])}${sources.length > 1 ? ` +${sources.length - 1}` : ''}`
    : 'Sources: none';

  const missing = sourceDates(rangeDates(range, today)).some((day) =>
    sources.some((source) => !days[dayKey(source, day)]),
  );
  const emptyText = !sources.length
    ? 'Choose at least one source'
    : all.length && mineOnly && !myShows.length
      ? 'My shows is empty. Use My shows… to add shows.'
      : all.length
      ? 'No episodes match the filters'
      : missing
        ? (error ?? 'Loading…')
        : 'No episodes';

  return (
    <div className="view">
      <div className="tv-bar">
        <div className="tv-ranges" role="tablist" aria-label="Period">
          {RANGES.map(([id, title]) => (
            <button key={id} type="button" role="tab" aria-selected={range === id} onClick={() => setRange(id)}>
              {title}
            </button>
          ))}
        </div>
        <button
          type="button"
          className={`tv-mine-toggle${mineOnly ? ' active' : ''}`}
          aria-pressed={mineOnly}
          title="Show only the episodes of the shows in My shows"
          onClick={() => setMineOnly(!mineOnly)}
        >
          <Star size={13} /> Only my shows
        </button>
        <input
          type="search"
          placeholder="Filter..."
          aria-label="Filter"
          title="Looks in all columns that are shown"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        {mobile && (
          <button
            type="button"
            className={`tv-toggle${filtered ? ' active' : ''}`}
            aria-expanded={showFilters}
            onClick={() => setShowFilters(!showFilters)}
          >
            <SlidersHorizontal size={14} /> Filters{filtered ? ` (${filtered})` : ''}
          </button>
        )}
        {(!mobile || showFilters) && (
          <div className="tv-filters">
            <button type="button" onClick={() => dialog('My shows', (close) => <MyShowsDialog close={close} />)}>
              My shows… ({myShows.length})
            </button>
            <button type="button" onClick={() => dialog('Sources', (close) => <SourceList close={close} />)}>
              {sourceSummary}
            </button>
            {CHOICE_FIELDS.map(([field, title]) => (
              <button
                key={field}
                type="button"
                className={choices[field].values.length ? 'active' : undefined}
                onClick={() => dialog(title, (close) => <ChoiceList field={field} title={title} close={close} />)}
              >
                {choiceSummary(title, choices[field])}
              </button>
            ))}
            {(filtered > 0 || search) && (
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  resetChoices();
                }}
              >
                Reset filters
              </button>
            )}
          </div>
        )}
      </div>
      <div className="view-main">
        <DataTable
          // Another period is a new list
          key={range}
          id="tv"
          label="TV episodes"
          columns={COLUMNS}
          items={rows}
          itemKey={(e) => String(e.id)}
          icon={(e) =>
            isMine(e, mine) ? (
              <Star size={13} className="tv-star" aria-label="In My shows" />
            ) : (
              <Tv size={13} className="i-info" />
            )
          }
          rowClass={(e) => (isMine(e, mine) ? 'tv-mine' : undefined)}
          groups={groups}
          groupOf={(e) => e.day}
          startAtGroup={startAtGroup}
          restartKey={filtering ? JSON.stringify([search, choices, mineOnly]) : ''}
          nameColumn="show"
          onColumns={setColumns}
          defaultSort={{ column: 'time', desc: false }}
          onActivate={(e) => canSearch && find(defaultSearch(e))}
          menu={menu}
          mobileTap="menu"
          empty={emptyText}
        />
      </div>
      <div className="view-buttons tv-status">
        <span>
          {rows.length === all.length ? `${all.length} episodes` : `${rows.length} of ${all.length} episodes`}
        </span>
        {progress && (
          <span role="status">
            Loading schedules: {progress.done} of {progress.total}
          </span>
        )}
        {error && (
          <span className="tv-error" role="alert">
            {error}
          </span>
        )}
        <span className="grow" />
        <button type="button" title="Fetch the shown days again" onClick={() => updateSchedule(true)}>
          <RefreshCw size={12} /> {error ? 'Try again' : 'Refresh'}
        </button>
        <a href={TVMAZE_SITE} target="_blank" rel="noopener noreferrer" title="Licensed under CC BY-SA 4.0">
          Data from TVmaze (CC BY-SA)
        </a>
      </div>
    </div>
  );
};
