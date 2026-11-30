// The share that a hub gets to see
import type { ShareProfile } from '../api/settingsTypes';

/**
 * The name of the profile that is in use: the chosen one, or the default profile when nothing has been chosen
 * (or the chosen one no longer exists). `fallback` is shown while the profiles aren't known.
 */
export const activeShare = (chosen: number | null, profiles: ShareProfile[] | undefined, fallback: string) =>
  (profiles?.find((p) => p.id === chosen) ?? profiles?.find((p) => p.default))?.str ?? fallback;

/**
 * The profiles offered for opening the own file list, and the one to start with. Profiles without files, such as
 * "Share hidden", are left out. With nothing shared at all, the default profile is the one to open.
 */
export const ownListChoices = (profiles: ShareProfile[]) => {
  const shared = profiles.filter((p) => p.files > 0);
  const preferred = (list: ShareProfile[]) => list.find((p) => p.default) ?? list[0];
  return { shared, first: preferred(shared) ?? preferred(profiles) };
};
