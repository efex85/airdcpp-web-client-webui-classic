// Away mode of the client

/** "idle": the client turned it on because nobody had used it for a while */
export type AwayState = 'off' | 'manual' | 'idle';

/** The state in the "id" of the client's away_state */
export const awayState = (id: unknown): AwayState => (id === 'manual' || id === 'idle' ? id : 'off');

/** Tooltips of the toolbar button */
export const AWAY_HINTS: Record<AwayState, string> = {
  off: 'Away mode: off',
  manual: 'Away mode: on',
  idle: 'Away mode: idle',
};
