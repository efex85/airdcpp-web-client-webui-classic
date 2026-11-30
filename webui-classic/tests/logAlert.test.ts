import { describe, expect, it } from 'vitest';
import { LOG_ALERT_HINTS, logAlert } from '../src/lib/logAlert';

const counts = (unread: Record<string, number>) => ({ total: 10, unread });

describe('the mark of the system log', () => {
  it('is there for unread warnings and errors', () => {
    expect(logAlert(counts({ warning: 1 }))).toBe('warning');
    expect(logAlert(counts({ error: 2 }))).toBe('error');
  });

  it('shows an error rather than a warning', () => {
    expect(logAlert(counts({ info: 5, warning: 3, error: 1 }))).toBe('error');
  });

  it('is not there for anything else', () => {
    expect(logAlert(counts({}))).toBeNull();
    expect(logAlert(counts({ info: 4, verbose: 2 }))).toBeNull();
    expect(logAlert(counts({ info: 1, warning: 0, error: 0 }))).toBeNull();
    // Before the client has answered, and for users who may not see the log
    expect(logAlert(null)).toBeNull();
    expect(logAlert(undefined)).toBeNull();
  });

  it('is explained in the tooltip', () => {
    expect(LOG_ALERT_HINTS).toEqual({ error: 'System log: unread errors', warning: 'System log: unread warnings' });
  });
});
