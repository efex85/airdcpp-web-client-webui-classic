// The dot on the buttons of the system log
import { logAlert, type LogAlert } from '../lib/logAlert';
import { useApp } from '../store/app';

/** What the button of the system log has to show; nothing while the log itself is shown */
export const useLogAlert = (): LogAlert | null =>
  useApp((s) => (s.active === 'syslog' ? null : logAlert(s.logCounts)));

export const LogDot = ({ alert }: { alert: LogAlert | null }) =>
  alert && <span className={`log-dot ${alert}`} aria-hidden="true" />;
