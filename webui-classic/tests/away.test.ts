import { describe, expect, it } from 'vitest';
import { AWAY_HINTS, awayState } from '../src/lib/away';

describe('away mode', () => {
  it('tells manual and idle away apart', () => {
    expect(['off', 'manual', 'idle'].map(awayState)).toEqual(['off', 'manual', 'idle']);
    expect(awayState(undefined)).toBe('off');
  });

  it('describes each state', () => {
    expect(new Set(Object.values(AWAY_HINTS)).size).toBe(3);
  });
});
