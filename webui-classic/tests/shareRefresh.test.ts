import { describe, expect, it } from 'vitest';
import { refreshTooltip, removeRefreshTask, updateRefreshTask } from '../src/lib/shareRefresh';

const task = (id: number, running: boolean, real_paths: string[]) =>
  ({ id, running, real_paths, type: 'refresh_directories', canceled: false });

describe('share refresh in the status bar', () => {
  it('lists the folders that are being refreshed and counts the queued ones', () => {
    expect(refreshTooltip([task(1, true, ['/Share/a/', '/Share/b/']), task(2, false, ['/Share/c/'])])).toBe(
      'Refreshing the share\n/Share/a/\n/Share/b/\n1 more queued',
    );
  });

  it('says when a refresh is only queued', () => {
    expect(refreshTooltip([task(2, false, ['/Share/c/'])])).toBe('A share refresh is queued');
  });

  it('shortens a long list of folders', () => {
    const paths = Array.from({ length: 13 }, (_, i) => `/S/${i}/`);
    const text = refreshTooltip([task(1, true, paths)]).split('\n');
    expect(text).toHaveLength(12);
    expect(text[11]).toBe('and 3 more folders');
  });
});

describe('the list of share refreshes', () => {
  it('follows the queued, started and completed events', () => {
    let tasks = updateRefreshTask([], task(1, false, ['/a/']));
    tasks = updateRefreshTask(tasks, task(2, false, ['/b/']));
    tasks = updateRefreshTask(tasks, task(1, true, ['/a/']));
    expect(tasks.map((t) => [t.id, t.running])).toEqual([
      [1, true],
      [2, false],
    ]);
    tasks = removeRefreshTask(tasks, task(1, true, ['/a/']));
    expect(tasks.map((t) => t.id)).toEqual([2]);
    expect(updateRefreshTask(tasks, undefined)).toBe(tasks);
  });
});
