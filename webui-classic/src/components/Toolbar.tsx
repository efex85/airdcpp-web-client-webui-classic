import {
  ArrowDownUp,
  ChevronDown,
  Download,
  FolderOpen,
  FolderSync,
  House,
  ListFilter,
  Radar,
  RefreshCw,
  ScrollText,
  Search,
  Settings,
  Star,
  Tv,
  UserStar,
  X,
  Zap,
} from 'lucide-react';
import type { MouseEvent, ReactNode } from 'react';
import {
  closeWindow,
  openOwnList,
  openSearch,
  quickConnect,
  reconnectHub,
  refreshShare,
  toggleWindow,
} from '../actions';
import { favoriteMenu, refreshMenu, toggleAway, toggleTransferPane } from '../actions/mainMenu';
import { AWAY_HINTS } from '../lib/away';
import { LOG_ALERT_HINTS } from '../lib/logAlert';
import { useApp, windowId, windowType } from '../store/app';
import { tvDoc, useDoc } from '../store/docs';
import { openMenu, type MenuEntry } from '../store/ui';
import { AwayIcon } from './AwayIcon';
import { LogDot, useLogAlert } from './LogDot';

interface ButtonProps {
  title: string;
  icon: ReactNode;
  onClick: () => void;
  disabled?: boolean;
  pressed?: boolean;
  /** Tooltip, where it says more than the name of the button */
  hint?: string;
  className?: string;
}

const Button = ({ title, icon, onClick, disabled, pressed, hint, className }: ButtonProps) => (
  <button
    type="button"
    className={className ? `tool ${className}` : 'tool'}
    title={hint ?? title}
    aria-label={title}
    aria-pressed={pressed}
    disabled={disabled}
    onClick={onClick}
  >
    {icon}
  </button>
);

interface DropdownProps {
  title: string;
  menu: () => { entries: MenuEntry[]; more?: () => Promise<MenuEntry[]> };
}

const Dropdown = ({ title, menu }: DropdownProps) => (
  <button
    type="button"
    className="tool arrow"
    title={title}
    aria-label={title}
    aria-haspopup="menu"
    onClick={(e: MouseEvent<HTMLButtonElement>) => {
      const box = e.currentTarget.getBoundingClientRect();
      const { entries, more } = menu();
      openMenu({ x: box.left, y: box.bottom }, entries, more);
    }}
  >
    <ChevronDown size={11} />
  </button>
);

export const Toolbar = () => {
  const active = useApp((s) => s.active);
  const showTransfers = useApp((s) => s.showTransfers);
  const hubId = windowType(active) === 'hub' ? Number(windowId(active)) : null;
  const homeEnabled = useApp((s) => s.homeEnabled);
  const tvEnabled = useDoc(tvDoc).enabled;
  const away = useApp((s) => s.away);
  const logAlert = useLogAlert();
  const size = 18;

  return (
    <div className="toolbar" role="toolbar" aria-label="Toolbar">
      <Button
        title="Reconnect the hub"
        icon={<RefreshCw size={size} className="i-ok" />}
        disabled={hubId === null}
        onClick={() => void reconnectHub(hubId!)}
      />
      <Button
        title="Close the window"
        icon={<X size={size} className="i-close" />}
        disabled={!active}
        onClick={() => void closeWindow(active)}
      />
      <span className="separator" />
      {homeEnabled && (
        <Button
          title="Home"
          icon={<House size={size} className="i-info" />}
          pressed={active === 'home'}
          onClick={() => toggleWindow('home')}
        />
      )}
      <Button
        title="Favorite hubs"
        icon={<Star size={size} className="i-star" />}
        pressed={active === 'favorites'}
        onClick={() => toggleWindow('favorites')}
      />
      <Dropdown title="Connect to a favorite hub" menu={() => ({ entries: favoriteMenu() })} />
      <Button
        title="Favorite users"
        icon={<UserStar size={size} className="i-star" />}
        pressed={active === 'favorite_users'}
        onClick={() => toggleWindow('favorite_users')}
      />
      <Button title="Quick connect" icon={<Zap size={size} className="i-warn" />} onClick={() => void quickConnect()} />
      <span className="separator" />
      <Button
        title="Download queue"
        icon={<Download size={size} className="i-down" />}
        pressed={active === 'queue'}
        onClick={() => toggleWindow('queue')}
      />
      <Button
        title="ADL Search"
        icon={<ListFilter size={size} className="i-search" />}
        pressed={active === 'adl'}
        onClick={() => toggleWindow('adl')}
      />
      <Button
        title="Search Spy"
        icon={<Radar size={size} className="i-search" />}
        pressed={active === 'spy'}
        onClick={() => toggleWindow('spy')}
      />
      {tvEnabled && (
        <Button
          title="TV schedule"
          icon={<Tv size={size} className="i-info" />}
          pressed={active === 'tv'}
          onClick={() => toggleWindow('tv')}
        />
      )}
      <Button
        title="Show the transfer pane"
        icon={<ArrowDownUp size={size} className="i-up" />}
        pressed={showTransfers}
        onClick={toggleTransferPane}
      />
      <span className="separator" />
      <Button title="Search" icon={<Search size={size} className="i-search" />} onClick={() => openSearch()} />
      <Button
        title="Open own file list"
        icon={<FolderOpen size={size} className="i-folder" />}
        onClick={() => void openOwnList()}
      />
      <Button
        title="System log"
        hint={logAlert ? LOG_ALERT_HINTS[logAlert] : undefined}
        className="log"
        icon={
          <>
            <ScrollText size={size} className="i-info" />
            <LogDot alert={logAlert} />
          </>
        }
        pressed={active === 'syslog'}
        onClick={() => toggleWindow('syslog')}
      />
      <span className="separator" />
      <Button title="Refresh share" icon={<FolderSync size={size} className="i-ok" />} onClick={() => void refreshShare()} />
      <Dropdown title="Refresh options" menu={refreshMenu} />
      <span className="separator" />
      <Button
        title="Away mode"
        hint={AWAY_HINTS[away]}
        className="away"
        icon={<AwayIcon state={away} />}
        pressed={away !== 'off'}
        onClick={() => void toggleAway()}
      />
      <span className="separator" />
      <Button
        title="Settings"
        icon={<Settings size={size} />}
        pressed={active === 'settings'}
        onClick={() => toggleWindow('settings')}
      />
    </div>
  );
};
