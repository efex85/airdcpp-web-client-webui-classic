import { describe, expect, it } from 'vitest';
import type { FavoriteUser } from '../src/api/types';
import { favoriteNick, nickClass, withFavorite } from '../src/lib/user';

describe('the favorite flag', () => {
  it('follows the favorite users when their state is known', () => {
    expect(withFavorite(['op'], true)).toEqual(['op', 'favorite']);
    expect(withFavorite(['op', 'favorite'], false)).toEqual(['op']);
    expect(nickClass(withFavorite(['op'], true))).toBe('nick op favorite');
  });

  it('is kept as sent by the client otherwise', () => {
    const flags = ['favorite'];
    expect(withFavorite(flags, undefined)).toBe(flags);
    expect(withFavorite(flags, true)).toBe(flags);
  });
});

describe('favoriteNick', () => {
  const favorite = (online: boolean, saved: string, current: string) =>
    ({ id: 'CID', online, nick: saved, user: { nicks: current } }) as FavoriteUser;

  it('prefers the current nick of online users, and the saved one of others', () => {
    expect(favoriteNick(favorite(true, 'saved', 'current'))).toBe('current');
    expect(favoriteNick(favorite(false, 'saved', 'other'))).toBe('saved');
    expect(favoriteNick(favorite(false, '', 'other'))).toBe('other');
    expect(favoriteNick(favorite(false, '', ''))).toBe('CID');
  });
});
