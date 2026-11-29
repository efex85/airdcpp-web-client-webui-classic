import { beforeEach, describe, expect, test } from 'vitest';
import type { LogMessage } from '../src/api/types';
import { appendMessage, mergeHistory, openTab, removeTab, useApp } from '../src/store/app';

const line = (id: number) => ({ log_message: { id, text: `message ${id}`, severity: 'info', time: id } as LogMessage });
const ids = (key: string) => useApp.getState().messages[key]?.map((m) => m.log_message!.id);

describe('the system log and closed windows', () => {
  beforeEach(() => useApp.setState({ tabs: [], active: '', messages: {} }));

  test('goes on while its window is closed', () => {
    openTab('syslog');
    mergeHistory('syslog', [line(1)]);
    removeTab('syslog');
    appendMessage('syslog', line(2));
    openTab('syslog');
    appendMessage('syslog', line(3));
    expect(ids('syslog')).toEqual([1, 2, 3]);
  });

  test('collects messages when its window was never opened', () => {
    mergeHistory('syslog', []);
    appendMessage('syslog', line(1));
    expect(ids('syslog')).toEqual([1]);
  });

  test('keeps the latest 1000', () => {
    mergeHistory('syslog', []);
    for (let id = 1; id <= 1005; id++) {
      appendMessage('syslog', line(id));
    }

    expect(ids('syslog')).toHaveLength(1000);
    expect(ids('syslog')![0]).toBe(6);
  });

  test('forgets the messages of a closed chat', () => {
    openTab('pm:a');
    mergeHistory('pm:a', [line(1)]);
    removeTab('pm:a');
    expect(ids('pm:a')).toBeUndefined();
  });
});
