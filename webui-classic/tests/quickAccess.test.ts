import { describe, expect, test } from 'vitest';
import { merge } from '../src/lib/merge';
import { chooseQuick, QUICK_DEFAULTS, quickButtons, sanitizeQuick } from '../src/lib/quickAccess';

const ids = (settings: typeof QUICK_DEFAULTS) => quickButtons(settings).map((b) => b.id);

describe('the quick access buttons', () => {
  test('are Away, Search, Queue and Transfers by default', () => {
    expect(ids(QUICK_DEFAULTS)).toEqual(['away', 'search', 'queue', 'transfers']);
    expect(quickButtons(QUICK_DEFAULTS).map((b) => b.short)).toEqual(['Away', 'Search', 'Queue', 'Transfers']);
  });

  test('can get another function', () => {
    expect(ids(chooseQuick(QUICK_DEFAULTS, 'button_2', 'syslog'))).toEqual(['away', 'syslog', 'queue', 'transfers']);
  });

  test('swap places when a function that is in use is chosen', () => {
    expect(ids(chooseQuick(QUICK_DEFAULTS, 'button_1', 'transfers'))).toEqual([
      'transfers',
      'search',
      'queue',
      'away',
    ]);
  });

  test('can be left out', () => {
    const two = chooseQuick(chooseQuick(QUICK_DEFAULTS, 'button_1', 'none'), 'button_3', 'none');
    expect(ids(two)).toEqual(['search', 'transfers']);
    // A function replaces "No button" without taking another one along
    expect(ids(chooseQuick(two, 'button_1', 'search'))).toEqual(['search', 'transfers']);
    expect(chooseQuick(two, 'button_1', 'search').button_2).toBe('none');
  });

  test('replace unknown values with the defaults', () => {
    expect(sanitizeQuick(null)).toEqual(QUICK_DEFAULTS);
    expect(sanitizeQuick({ button_1: 'home', button_2: 'fly', button_3: 'none', extra: 1 })).toEqual({
      button_1: 'home',
      button_2: 'search',
      button_3: 'none',
      button_4: 'transfers',
    });
  });

  test('show a function once, also if two devices put it on two buttons', () => {
    const mine = chooseQuick(QUICK_DEFAULTS, 'button_1', 'home');
    const theirs = chooseQuick(QUICK_DEFAULTS, 'button_2', 'home');
    expect(ids(merge(QUICK_DEFAULTS, mine, theirs))).toEqual(['home', 'queue', 'transfers']);
  });
});
