// The buttons at the bottom of the menu on phones
import {
  ArrowDownUp,
  Download,
  FolderOpen,
  FolderSync,
  History,
  House,
  ListFilter,
  Radar,
  ScrollText,
  Search,
  Settings,
  Star,
  Tv,
  UserStar,
  Zap,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { openOwnList, openUnusedSearch, quickConnect, refreshShare, showWindow } from '../actions';
import { toggleAway } from '../actions/mainMenu';
import { AWAY_HINTS } from '../lib/away';
import { LOG_ALERT_HINTS } from '../lib/logAlert';
import { quickButtons, type QuickFunctionId } from '../lib/quickAccess';
import { activate, lastUsedWindow, useApp, windowType, type WindowType } from '../store/app';
import { quickDoc, tvDoc, useDoc } from '../store/docs';
import { openSettings } from '../store/settingsNav';
import { AwayIcon } from './AwayIcon';
import { LogDot, useLogAlert } from './LogDot';

const SIZE = 20;

interface Button {
  /** Not for away mode, which has a picture that changes */
  icon?: ReactNode;
  run: () => unknown;
  /** The kind of window that the button shows */
  window?: WindowType;
}

const showLastUsed = () => {
  const key = lastUsedWindow();
  if (key) {
    activate(key);
  }
};

const BUTTONS: Record<QuickFunctionId, Button> = {
  away: { run: toggleAway },
  search: { icon: <Search size={SIZE} className="i-search" />, run: openUnusedSearch, window: 'search' },
  queue: { icon: <Download size={SIZE} className="i-down" />, run: () => showWindow('queue'), window: 'queue' },
  transfers: {
    icon: <ArrowDownUp size={SIZE} className="i-up" />,
    run: () => showWindow('transfers'),
    window: 'transfers',
  },
  home: { icon: <House size={SIZE} className="i-info" />, run: () => showWindow('home'), window: 'home' },
  syslog: { icon: <ScrollText size={SIZE} className="i-info" />, run: () => showWindow('syslog'), window: 'syslog' },
  favorites: { icon: <Star size={SIZE} className="i-star" />, run: () => showWindow('favorites'), window: 'favorites' },
  favorite_users: {
    icon: <UserStar size={SIZE} className="i-star" />,
    run: () => showWindow('favorite_users'),
    window: 'favorite_users',
  },
  adl: { icon: <ListFilter size={SIZE} className="i-search" />, run: () => showWindow('adl'), window: 'adl' },
  spy: { icon: <Radar size={SIZE} className="i-search" />, run: () => showWindow('spy'), window: 'spy' },
  tv: { icon: <Tv size={SIZE} className="i-info" />, run: () => showWindow('tv'), window: 'tv' },
  settings: { icon: <Settings size={SIZE} />, run: () => openSettings(), window: 'settings' },
  own_list: { icon: <FolderOpen size={SIZE} className="i-folder" />, run: openOwnList },
  quick_connect: { icon: <Zap size={SIZE} className="i-warn" />, run: quickConnect },
  refresh_share: { icon: <FolderSync size={SIZE} className="i-ok" />, run: () => refreshShare() },
  last_window: { icon: <History size={SIZE} />, run: showLastUsed },
};

/** `onOpen` closes the menu when a button has done something else than turning away mode on or off */
export const QuickBar = ({ onOpen }: { onOpen: () => void }) => {
  const away = useApp((s) => s.away);
  const active = useApp((s) => windowType(s.active));
  const homeEnabled = useApp((s) => s.homeEnabled);
  const canGoBack = useApp(() => !!lastUsedWindow());
  const tvEnabled = useDoc(tvDoc).enabled;
  // A button for something that is disabled is left out
  const shown = quickButtons(useDoc(quickDoc)).filter(({ id }) => id !== 'tv' || tvEnabled);
  const logAlert = useLogAlert();
  if (!shown.length) {
    return null;
  }

  return (
    <nav className="drawer-quick" aria-label="Quick access">
      {shown.map(({ id, short, name }) => {
        const button = BUTTONS[id];
        const alert = id === 'syslog' ? logAlert : null;
        return (
          <button
            key={id}
            type="button"
            title={id === 'away' ? AWAY_HINTS[away] : alert ? LOG_ALERT_HINTS[alert] : name}
            aria-pressed={id === 'away' ? away !== 'off' : undefined}
            aria-current={button.window && active === button.window ? 'page' : undefined}
            disabled={(id === 'home' && !homeEnabled) || (id === 'last_window' && !canGoBack)}
            onClick={() => {
              void button.run();
              // The menu stays open for away mode, so that the change can be seen
              if (id !== 'away') {
                onOpen();
              }
            }}
          >
            <span className="quick-icon">
              {id === 'away' ? <AwayIcon state={away} /> : button.icon}
              <LogDot alert={alert} />
            </span>
            <span className="quick-title">{short}</span>
          </button>
        );
      })}
    </nav>
  );
};
