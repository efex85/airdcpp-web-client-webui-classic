import type { UserSearchResult } from '../api/types';
import { lastSegment, parentPath } from './path';

/** The default of the client for "maximum sources to download from" */
export const DEFAULT_MAX_SOURCES = 5;

/**
 * The users to download a grouped result from, chosen like the client does: all of them, unless there are more
 * than allowed. Then users with free slots come first (fastest free slots first), followed by the fastest
 * connections.
 */
export const pickSources = (sources: UserSearchResult[], max: number): UserSearchResult[] => {
  if (sources.length <= max) {
    return sources;
  }

  const freeSpeed = ({ slots, connection }: UserSearchResult) =>
    slots.total > 0 ? slots.free * Math.floor(connection / slots.total) : 0;

  return [...sources]
    .sort((a, b) => {
      const aFree = a.slots.free > 0;
      if (aFree !== b.slots.free > 0) {
        return aFree ? -1 : 1;
      }

      return aFree ? freeSpeed(b) - freeSpeed(a) : b.connection - a.connection;
    })
    .slice(0, max);
};

interface FolderResult {
  name: string;
  path: string;
  type?: { id: string };
}

/** The folder that a result is in; a folder result is that folder itself */
export const resultFolder = (r: FolderResult): string => (r.type?.id === 'directory' ? r.path : parentPath(r.path));

export const resultFolderName = (r: FolderResult): string =>
  r.type?.id === 'directory' ? r.name : lastSegment(resultFolder(r));
