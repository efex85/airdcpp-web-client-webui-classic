import { describe, expect, it } from 'vitest';
import { AWAY_HINTS, awayState } from '../src/lib/away';

describe('away mode', () => {
  it('tells manual and idle away apart', () => {
    expect(['off', 'manual', 'idle'].map(awayState)).toEqual(['off', 'manual', 'idle']);
    expect(awayState(undefined)).toBe('off');
  });

  it('names each state in the tooltip', () => {
    expect(AWAY_HINTS).toEqual({ off: 'Away mode: off', manual: 'Away mode: on', idle: 'Away mode: idle' });
  });
});
