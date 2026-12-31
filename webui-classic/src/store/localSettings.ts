// Settings of this browser (not stored by the client)
import { create } from 'zustand';
import type { SettingDefinition } from '../api/settingsTypes';
import { SEARCH_FILE_TYPES } from '../lib/searchTypes';
import { load, save } from '../lib/storage';

export interface LocalSettings {
  /** The other settings here are shared through the client with the browsers that have this on */
  sync_browser_settings: boolean;
  notify_mention_my_nick: boolean;
  notify_pm_user: boolean;
  notify_pm_bot: boolean;
  notify_hub_message: boolean;
  notify_bundle_status: boolean;
  notify_events_info: boolean;
  notify_events_warning: boolean;
  notify_events_error: boolean;
  unread_label_delay: number;
  background_image_url: string;
  /** Bundles in the transfer view start opened (the Windows client's "Automatically expand bundles") */
  expand_bundles: boolean;
  /** 'bottom', 'left' or 'rail' (left, icons only) */
  tab_position: string;
  /** The file type that new searches start with */
  search_file_type: string;
  /** Percent */
  ui_text_size: number;
  /** Percent, in addition to ui_text_size */
  chat_text_size: number;
  chat_font: string;
  chat_timestamps: string;
}

const toggle = (key: keyof LocalSettings, title: string, value: boolean, help?: string): SettingDefinition => ({
  key,
  title,
  type: 'boolean',
  default_value: value,
  help,
});

export const NOTIFICATION_DEFINITIONS: SettingDefinition[] = [
  toggle('notify_mention_my_nick', 'Mentions of my nick', true),
  toggle('notify_pm_user', 'Private messages from users', true),
  toggle('notify_pm_bot', 'Private messages from bots', false),
  toggle('notify_hub_message', 'Hub messages', false, 'Only in hubs where chat notifications are enabled'),
  toggle('notify_bundle_status', 'Download status changes', true),
  toggle('notify_events_info', 'Information messages of the system log', false),
  toggle('notify_events_warning', 'Warnings of the system log', true),
  toggle('notify_events_error', 'Errors of the system log', true),
];

export const MISC_DEFINITIONS: SettingDefinition[] = [
  {
    key: 'unread_label_delay',
    title: 'Delay for marking chat sessions as read (seconds)',
    type: 'number',
    min: 0,
    default_value: 0,
  },
  { key: 'background_image_url', title: 'Background image address', type: 'url', optional: true, default_value: '' },
  toggle(
    'expand_bundles',
    'Automatically expand bundles in the transfer view',
    false,
    'The transfers of a bundle are shown below it without opening it first',
  ),
];

const select = (
  key: keyof LocalSettings,
  title: string,
  options: [id: string | number, name: string][],
  value: string | number,
  help?: string,
): SettingDefinition => ({
  key,
  title,
  type: typeof value === 'number' ? 'number' : 'string',
  default_value: value,
  options: options.map(([id, name]) => ({ id, name })),
  help,
});

const percentages = (...values: number[]): [number, string][] => values.map((v) => [v, `${v} %`]);

export const TAB_POSITION_DEFINITION: SettingDefinition = select(
  'tab_position',
  'Position of the tabs',
  [
    ['bottom', 'Bottom'],
    ['left', 'Left (vertical tabs)'],
    ['rail', 'Left, icons only (opens when the mouse is over it)'],
  ],
  'bottom',
  'Not used on small screens, where the windows are opened from the menu',
);

export const SEARCH_TYPE_DEFINITION: SettingDefinition = select(
  'search_file_type',
  'Default file type of searches',
  // A search for a TTH is not a type to start with
  SEARCH_FILE_TYPES.filter(([id]) => id !== 'tth'),
  'any',
  'The file type that a new search starts with; it can still be changed for each search',
);

export const SYNC_DEFINITION: SettingDefinition = toggle(
  'sync_browser_settings',
  'Sync the browser settings through the client',
  false,
  'Shares the settings that are stored in the browser (notifications, text sizes, tabs and the others) with your other ' +
    'browsers that have this on. When it is turned on, settings that another browser has already shared replace ' +
    'the ones of this browser; otherwise this browser shares its own.',
);

export const TEXT_DEFINITIONS: SettingDefinition[] = [
  select('ui_text_size', 'Text size of the interface', percentages(90, 100, 110, 125, 140), 100),
  select(
    'chat_text_size',
    'Text size of chats and the system log',
    percentages(85, 100, 115, 130, 150),
    100,
    'In addition to the text size of the interface',
  ),
  select(
    'chat_font',
    'Font of chats and the system log',
    [
      ['default', 'Same as the interface'],
      ['mono', 'Fixed width'],
      ['serif', 'Serif'],
    ],
    'default',
  ),
  select(
    'chat_timestamps',
    'Timestamps',
    [
      ['seconds', 'Hours, minutes and seconds'],
      ['minutes', 'Hours and minutes'],
      ['none', 'Hidden'],
    ],
    'seconds',
  ),
];

const DEFINITIONS = [
  SYNC_DEFINITION,
  ...NOTIFICATION_DEFINITIONS,
  ...MISC_DEFINITIONS,
  TAB_POSITION_DEFINITION,
  SEARCH_TYPE_DEFINITION,
  ...TEXT_DEFINITIONS,
];

export const LOCAL_DEFAULTS = Object.fromEntries(
  DEFINITIONS.map((def) => [def.key, def.default_value]),
) as unknown as LocalSettings;

/** The settings that are synced: all but the choice to sync, which belongs to each browser */
export const SYNCED_KEYS = DEFINITIONS.map((def) => def.key).filter((key) => key !== 'sync_browser_settings') as Array<
  keyof LocalSettings
>;

export const pickSynced = (settings: LocalSettings): Partial<LocalSettings> =>
  Object.fromEntries(SYNCED_KEYS.map((key) => [key, settings[key]])) as Partial<LocalSettings>;

/** The valid synced settings of a stored value; the choice to sync is never taken from it */
export const sanitizeSynced = (value: unknown): Partial<LocalSettings> => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return {};
  }

  const given = Object.fromEntries(
    Object.entries(value).filter(([key, v]) => (SYNCED_KEYS as string[]).includes(key) && v !== null),
  );
  const merged = mergeLocalSettings(LOCAL_DEFAULTS, given);
  // Invalid values became defaults above; only those that were given and valid are kept
  return Object.fromEntries(
    Object.keys(given)
      .filter((key) => merged[key as keyof LocalSettings] === given[key])
      .map((key) => [key, given[key]]),
  ) as Partial<LocalSettings>;
};

/** Ignores stored values of the wrong type; null restores the default */
export const mergeLocalSettings = (current: LocalSettings, changed: Record<string, unknown>): LocalSettings => {
  const ret: Record<string, unknown> = { ...current };
  for (const [key, value] of Object.entries(changed)) {
    if (!(key in LOCAL_DEFAULTS)) {
      continue;
    }

    const fallback = LOCAL_DEFAULTS[key as keyof LocalSettings];
    const options = DEFINITIONS.find((def) => def.key === key)?.options;
    const valid = typeof value === typeof fallback && (!options || options.some((o) => o.id === value));
    ret[key] = valid ? value : fallback;
  }

  return ret as unknown as LocalSettings;
};

const STORAGE_KEY = 'ui-settings';

export const useLocalSettings = create<LocalSettings>(() =>
  mergeLocalSettings(LOCAL_DEFAULTS, load<Record<string, unknown>>(STORAGE_KEY, {}) ?? {}),
);

export const saveLocalSettings = (changed: Record<string, unknown>) => {
  const next = mergeLocalSettings(useLocalSettings.getState(), changed);
  useLocalSettings.setState(next);
  save(STORAGE_KEY, next);
};
