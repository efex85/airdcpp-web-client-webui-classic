// The buttons at the bottom of the menu on phones: which function each of them has

/** What a button can do. `short` stands on the button, `name` in the settings. */
export const QUICK_FUNCTIONS = [
  { id: 'away', short: 'Away', name: 'Away mode on or off' },
  { id: 'search', short: 'Search', name: 'Search' },
  { id: 'queue', short: 'Queue', name: 'Download queue' },
  { id: 'transfers', short: 'Transfers', name: 'Transfers' },
  { id: 'home', short: 'Home', name: 'Home' },
  { id: 'syslog', short: 'Log', name: 'System log' },
  { id: 'favorites', short: 'Favorites', name: 'Favorite hubs' },
  { id: 'favorite_users', short: 'Fav users', name: 'Favorite users' },
  { id: 'adl', short: 'ADL', name: 'ADL Search' },
  { id: 'spy', short: 'Spy', name: 'Search Spy' },
  { id: 'tv', short: 'TV', name: 'TV schedule' },
  { id: 'settings', short: 'Settings', name: 'Settings' },
  { id: 'own_list', short: 'My list', name: 'Open own file list' },
  { id: 'quick_connect', short: 'Connect', name: 'Quick connect' },
  { id: 'refresh_share', short: 'Refresh', name: 'Refresh share' },
  { id: 'last_window', short: 'Last', name: 'Last used window' },
] as const;

export type QuickFunctionId = (typeof QUICK_FUNCTIONS)[number]['id'];
export type QuickChoice = QuickFunctionId | 'none';

/** The buttons from left to right */
export const QUICK_SLOTS = ['button_1', 'button_2', 'button_3', 'button_4'] as const;

export type QuickSlot = (typeof QUICK_SLOTS)[number];
export type QuickSettings = Record<QuickSlot, QuickChoice>;

export const QUICK_DEFAULTS: QuickSettings = {
  button_1: 'away',
  button_2: 'search',
  button_3: 'queue',
  button_4: 'transfers',
};

const isChoice = (value: unknown): value is QuickChoice =>
  value === 'none' || QUICK_FUNCTIONS.some((f) => f.id === value);

export const sanitizeQuick = (value: unknown): QuickSettings => {
  const source = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>;
  return Object.fromEntries(
    QUICK_SLOTS.map((slot) => [slot, isChoice(source[slot]) ? source[slot] : QUICK_DEFAULTS[slot]]),
  ) as QuickSettings;
};

/** Gives a button a function. A button that had it gets the former function of this one, so the two swap places. */
export const chooseQuick = (settings: QuickSettings, slot: QuickSlot, choice: QuickChoice): QuickSettings => {
  const other = choice === 'none' ? undefined : QUICK_SLOTS.find((s) => s !== slot && settings[s] === choice);
  return { ...settings, ...(other ? { [other]: settings[slot] } : {}), [slot]: choice };
};

/** The functions of the buttons that are shown, from left to right */
export const quickButtons = (settings: QuickSettings) => {
  const ids = QUICK_SLOTS.map((slot) => settings[slot]);
  // Two devices may have given two buttons the same function
  return [...new Set(ids)].flatMap((id) => QUICK_FUNCTIONS.filter((f) => f.id === id));
};
