import type { FavoriteUser, HintedUser, OnlineUser } from '../api/types';

export const toHinted = (user: OnlineUser): HintedUser => ({
  cid: user.cid,
  nicks: user.nick,
  hub_url: user.hub_url,
  hub_names: user.hub_name,
  flags: user.flags,
});

/** The flags with the favorite state replaced, if one is known */
export const withFavorite = (flags: string[], favorite: boolean | undefined): string[] => {
  if (favorite === undefined || favorite === flags.includes('favorite')) {
    return flags;
  }

  return favorite ? [...flags, 'favorite'] : flags.filter((f) => f !== 'favorite');
};

/** The current nick of an online favorite user; otherwise the one saved with the favorite */
export const favoriteNick = (f: FavoriteUser): string =>
  (f.online ? f.user.nicks || f.nick : f.nick || f.user.nicks) || f.id;

/** CSS classes that give the nick its color */
export const nickClass = (flags: string[]): string => {
  const classes = ['nick'];
  // Which color wins if several apply is decided by the stylesheet
  for (const flag of ['bot', 'op', 'favorite', 'ignored', 'self']) {
    if (flags.includes(flag)) {
      classes.push(flag);
    }
  }

  // Our own nick is never shown as a bot or operator
  return classes.includes('self') ? 'nick self' : classes.join(' ');
};
