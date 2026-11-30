// The settings of the TV schedule, which are the same on all devices of a user

export interface TvSettings {
  /** Without it there is no TV schedule window, and nothing is fetched */
  enabled: boolean;
  /** A time zone such as "Europe/Stockholm", or the one of the device */
  timezone: string;
  /** Added to the searches from the schedule */
  quality: string;
}

export const DEVICE_ZONE = 'auto';
export const MAX_QUALITY = 100;
export const TV_DEFAULTS: TvSettings = { enabled: true, timezone: DEVICE_ZONE, quality: '1080p' };

const isZone = (zone: string): boolean => {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: zone });
    return true;
  } catch {
    return false;
  }
};

export const sanitizeTvSettings = (value: unknown): TvSettings => {
  const { enabled, timezone, quality } = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>;
  return {
    enabled: typeof enabled === 'boolean' ? enabled : TV_DEFAULTS.enabled,
    timezone: typeof timezone === 'string' && isZone(timezone) ? timezone : TV_DEFAULTS.timezone,
    // An empty text is a choice: nothing is added
    quality: typeof quality === 'string' ? quality.slice(0, MAX_QUALITY) : TV_DEFAULTS.quality,
  };
};

export const deviceZone = (): string => Intl.DateTimeFormat().resolvedOptions().timeZone;

export const zoneOf = ({ timezone }: TvSettings): string => (timezone === DEVICE_ZONE ? deviceZone() : timezone);

/** The time zones to choose from */
export const zoneNames = (): string[] => ['UTC', ...Intl.supportedValuesOf('timeZone').filter((z) => z !== 'UTC')];

/** The search pattern with the quality after it */
export const withQuality = (pattern: string, quality: string): string =>
  [pattern, ...quality.split(/\s+/)].filter(Boolean).join(' ');
