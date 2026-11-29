// The share that a hub gets to see
import type { ShareProfile } from '../api/settingsTypes';

/**
 * The name of the profile that is in use: the chosen one, or the default profile when nothing has been chosen
 * (or the chosen one no longer exists). `fallback` is shown while the profiles aren't known.
 */
export const activeShare = (chosen: number | null, profiles: ShareProfile[] | undefined, fallback: string) =>
  (profiles?.find((p) => p.id === chosen) ?? profiles?.find((p) => p.default))?.str ?? fallback;
