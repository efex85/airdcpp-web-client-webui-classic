import { Search } from 'lucide-react';
import { copyText, openSearch } from '../actions';
import { DataTable, type Column, type RowMenu } from '../components/DataTable';
import { useAccess } from '../lib/access';
import { formatTime } from '../lib/format';
import { hubNames, spySearch, userNames, type SpyRow } from '../lib/spy';
import { setIgnoreTth, useSpy } from '../store/spy';

/** A column with a list of names; all of them can be read when they don't fit */
const namesColumn = (id: string, title: string, width: number, text: (r: SpyRow) => string): Column<SpyRow> => ({
  id,
  title,
  width,
  mobile: 'detail',
  value: text,
  render: (r) => <span title={text(r)}>{text(r)}</span>,
});

const COLUMNS: Column<SpyRow>[] = [
  { id: 'string', title: 'Search string', width: 420, value: (r) => r.text },
  { id: 'count', title: 'Count', width: 70, align: 'right', mobile: 'right', value: (r) => r.count },
  { id: 'time', title: 'Time', width: 90, mobile: 'detail', value: (r) => r.time, render: (r) => formatTime(r.time) },
  namesColumn('user', 'User', 200, userNames),
  namesColumn('hub', 'Hub', 220, hubNames),
];

const search = (row: SpyRow) => {
  const target = spySearch(row.text);
  if (target) {
    openSearch(target);
  }
};

export const SearchSpy = () => {
  const { rows, total, hits, hitRatio, average, ignoreTth } = useSpy();
  const canSearch = useAccess()('search');

  const menu = (items: SpyRow[]): RowMenu => ({
    entries: [
      {
        label: 'Search',
        bold: true,
        disabled: items.length !== 1 || !spySearch(items[0].text),
        onClick: () => search(items[0]),
      },
      { label: 'Copy', onClick: () => void copyText(items.map((r) => r.text).join('\n')) },
    ],
  });

  return (
    <div className="view">
      <div className="view-main">
        <DataTable
          id="spy"
          label="Incoming searches"
          columns={COLUMNS}
          items={rows}
          itemKey={(r) => r.text}
          icon={() => <Search size={13} className="i-search" />}
          defaultSort={{ column: 'count', desc: true }}
          onActivate={search}
          menu={menu}
          mobileTap="menu"
          empty={canSearch ? 'Waiting for searches…' : 'You are not allowed to see the searches'}
        />
      </div>
      <div className="view-buttons spy-status">
        <label className="check-field">
          <input type="checkbox" checked={ignoreTth} onChange={(e) => setIgnoreTth(e.target.checked)} />
          <span>Ignore TTH searches</span>
        </label>
        <span className="grow" />
        <span>Total: {total}</span>
        <span title="Searches per second during the last minute">Average: {average.toFixed(2)}</span>
        <span title="Searches that matched own files">Hit count: {hits}</span>
        <span>Hit ratio: {Math.round(hitRatio * 100)} %</span>
      </div>
    </div>
  );
};
