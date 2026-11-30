import type { FavoriteUser, HintedUser } from '../api/types';
import { hasAccess } from '../lib/access';
import { favoriteNick } from '../lib/user';
import { reportError, toast } from '../store/app';
import { favoriteUsers, isFavoriteUser } from '../store/favoriteUsers';
import { socket } from '../store/session';
import { confirm, showDialog, type MenuEntry } from '../store/ui';

export const addFavoriteUser = (user: HintedUser) =>
  socket.post<FavoriteUser>(`users/favorites/${user.cid}`, { hub_url: user.hub_url }).then((added) => {
    favoriteUsers.add(added);
    toast(`${user.nicks} added to favorite users`);
  }, reportError('Add to favorite users'));

export const removeFavoriteUser = (cid: string, nick: string) =>
  socket.delete(`users/favorites/${cid}`).then(() => {
    favoriteUsers.remove(cid);
    toast(`${nick} removed from favorite users`);
  }, reportError('Remove from favorite users'));

export type FavoriteChanges = Partial<Pick<FavoriteUser, 'description' | 'auto_grant' | 'override_limiter'>>;

export const updateFavoriteUser = (cid: string, changes: FavoriteChanges) =>
  socket
    .patch(`users/favorites/${cid}`, changes)
    .then(() => favoriteUsers.update({ id: cid, ...changes }), reportError('Favorite user'));

export const editFavoriteUser = async (user: FavoriteUser) => {
  const result = await showDialog({
    title: `Properties of ${favoriteNick(user)}`,
    fields: [
      { key: 'description', label: 'Description', value: user.description },
      { key: 'auto_grant', label: 'Always grant a slot', type: 'boolean', value: user.auto_grant },
      { key: 'override_limiter', label: 'Ignore the upload speed limit', type: 'boolean', value: user.override_limiter },
    ],
    confirmLabel: 'Save',
  });
  if (result) {
    await updateFavoriteUser(user.id, {
      description: String(result.description),
      auto_grant: !!result.auto_grant,
      override_limiter: !!result.override_limiter,
    });
  }
};

export const removeFavoriteUsers = async (users: FavoriteUser[]) => {
  const text =
    users.length === 1
      ? `Remove "${favoriteNick(users[0])}" from the favorite users?`
      : `Remove ${users.length} favorite users?`;
  if (await confirm('Remove favorite', text, 'Remove')) {
    for (const user of users) {
      await removeFavoriteUser(user.id, favoriteNick(user));
    }
  }
};

/** Menu entries for adding and removing the users; none if the favorite users aren't available */
export const favoriteEntries = (users: HintedUser[]): MenuEntry[] => {
  if (!favoriteUsers.loaded) {
    return [];
  }

  // A user may be in the list several times
  const others = [...new Map(users.map((u) => [u.cid, u])).values()].filter((u) => !u.flags.includes('self'));
  const missing = others.filter((u) => !isFavoriteUser(u.cid));
  const existing = others.filter((u) => isFavoriteUser(u.cid));
  const readOnly = !hasAccess('settings_edit');

  const entries: MenuEntry[] = [];
  if (missing.length || !existing.length) {
    entries.push({
      label: 'Add to favorite users',
      disabled: readOnly || !missing.length,
      onClick: () => missing.forEach((u) => void addFavoriteUser(u)),
    });
  }

  if (existing.length) {
    entries.push({
      label: 'Remove from favorite users',
      disabled: readOnly,
      onClick: () => existing.forEach((u) => void removeFavoriteUser(u.cid, u.nicks)),
    });
  }

  return entries;
};

/** Brings the values that have no events (queued size, share) up to date */
export const refreshFavoriteUsers = () =>
  socket.get<FavoriteUser[]>('users/favorites').then(
    (users) => users.forEach(favoriteUsers.add),
    () => undefined,
  );
