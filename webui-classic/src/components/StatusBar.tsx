import { ArrowDown, ArrowUp, Moon, RefreshCw } from 'lucide-react';
import { showWindow } from '../actions';
import { toggleAway } from '../actions/mainMenu';
import { formatSize, formatTime } from '../lib/format';
import { refreshTooltip } from '../lib/shareRefresh';
import { useApp } from '../store/app';

const speed = (value: number | undefined) => `${formatSize(value ?? 0)}/s`;

export const StatusBar = () => {
  const lastEvent = useApp((s) => s.lastEvent);
  const stats = useApp((s) => s.stats);
  const hubs = useApp((s) => s.hubs);
  const shareSize = useApp((s) => s.shareSize);
  const away = useApp((s) => s.away);
  const refreshes = useApp((s) => s.shareRefreshes);
  const connected = hubs.filter((h) => h.connect_state.id === 'connected').length;

  return (
    <footer className="statusbar">
      <button type="button" className="status-log grow" title={lastEvent?.text} onClick={() => showWindow('syslog')}>
        {lastEvent && `[${formatTime(lastEvent.time)}] ${lastEvent.text}`}
      </button>
      {refreshes.length > 0 && (
        <span className="status-refresh" title={refreshTooltip(refreshes)}>
          <RefreshCw size={11} className={refreshes.some((t) => t.running) ? 'spin' : undefined} />
          {refreshes.some((t) => t.running) ? 'Refreshing share' : 'Refresh queued'}
        </span>
      )}
      {away !== 'off' && (
        <button type="button" className="status-away" title="Away mode is on" onClick={() => void toggleAway()}>
          <Moon size={11} /> Away
        </button>
      )}
      {shareSize !== null && <span className="wide st-share">Shared: {formatSize(shareSize)}</span>}
      <span className="wide st-hubs" title="Connected / open hubs">
        Hubs: {connected}/{hubs.length}
      </span>
      <span className="wide st-total" title="Downloaded during this session">
        Down: {formatSize(stats.session_downloaded ?? 0)}
      </span>
      <span className="wide st-total" title="Uploaded during this session">
        Up: {formatSize(stats.session_uploaded ?? 0)}
      </span>
      <span className="st-speed" title={`Download speed, ${stats.downloads ?? 0} running`}>
        <ArrowDown size={11} className="i-down" /> {speed(stats.speed_down)}
      </span>
      <span className="st-speed" title={`Upload speed, ${stats.uploads ?? 0} running`}>
        <ArrowUp size={11} className="i-up" /> {speed(stats.speed_up)}
      </span>
      <span className="wide st-queued">Queued: {formatSize(stats.queued_bytes ?? 0)}</span>
    </footer>
  );
};
