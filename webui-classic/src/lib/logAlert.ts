// Whether the system log has something that deserves attention

import type { MessageCounts } from '../api/types';

export type LogAlert = 'error' | 'warning';

/** Tooltips of the buttons that open the system log */
export const LOG_ALERT_HINTS: Record<LogAlert, string> = {
  error: 'System log: unread errors',
  warning: 'System log: unread warnings',
};

/** The most serious kind of unread message that asks for attention; information and verbose messages don't */
export const logAlert = (counts: MessageCounts | null | undefined): LogAlert | null =>
  counts?.unread.error ? 'error' : counts?.unread.warning ? 'warning' : null;
