import { useSyncExternalStore } from 'react';
import type { FavoriteUser, HintedUser } from '../api/types';
import { withFavorite } from '../lib/user';
import { LiveList } from './live';

/** Filled at login; stays unloaded if the user may not see it or the client doesn't support it */
export const favoriteUsers = new LiveList<FavoriteUser>();

/** Whether a user is a favorite, or undefined if the list isn't available */
export const isFavoriteUser = (cid: string): boolean | undefined =>
  favoriteUsers.loaded ? !!favoriteUsers.get(cid) : undefined;

/**
 * The flags of a user, with an up to date "favorite" flag: the client doesn't send the users of hubs
 * and chats again when a favorite is added or removed
 */
export const useUserFlags = (user: Pick<HintedUser, 'cid' | 'flags'>): string[] => {
  const favorite = useSyncExternalStore(favoriteUsers.subscribe, () => isFavoriteUser(user.cid));
  return withFavorite(user.flags, favorite);
};
