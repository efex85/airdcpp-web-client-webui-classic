// The buttons at the bottom of the menu on phones
import { ArrowDownUp, Download, Search } from 'lucide-react';
import { openUnusedSearch, showWindow } from '../actions';
import { toggleAway } from '../actions/mainMenu';
import { AWAY_HINTS } from '../lib/away';
import { useApp, windowType } from '../store/app';
import { AwayIcon } from './AwayIcon';

const SIZE = 20;

/** `onOpen` closes the menu when a button has shown a window */
export const QuickBar = ({ onOpen }: { onOpen: () => void }) => {
  const away = useApp((s) => s.away);
  const active = useApp((s) => windowType(s.active));

  const windows = [
    { title: 'Search', type: 'search', icon: <Search size={SIZE} className="i-search" />, show: openUnusedSearch },
    {
      title: 'Queue',
      type: 'queue',
      icon: <Download size={SIZE} className="i-down" />,
      show: () => showWindow('queue'),
    },
    {
      title: 'Transfers',
      type: 'transfers',
      icon: <ArrowDownUp size={SIZE} className="i-up" />,
      show: () => showWindow('transfers'),
    },
  ];

  return (
    <nav className="drawer-quick" aria-label="Quick access">
      {/* The menu stays open, so that the change can be seen */}
      <button type="button" title={AWAY_HINTS[away]} aria-pressed={away !== 'off'} onClick={() => void toggleAway()}>
        <span className="quick-icon">
          <AwayIcon state={away} />
        </span>
        <span className="quick-title">Away</span>
      </button>
      {windows.map((w) => (
        <button
          key={w.type}
          type="button"
          aria-current={active === w.type ? 'page' : undefined}
          onClick={() => {
            w.show();
            onOpen();
          }}
        >
          <span className="quick-icon">{w.icon}</span>
          <span className="quick-title">{w.title}</span>
        </button>
      ))}
    </nav>
  );
};
