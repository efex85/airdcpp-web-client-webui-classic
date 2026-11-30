import { describe, expect, it } from 'vitest';
import type { ShareProfile } from '../src/api/settingsTypes';
import { activeShare, ownListChoices } from '../src/lib/shareProfiles';

const profile = (id: number, str: string, def = false): ShareProfile => ({
  id,
  str,
  name: str,
  default: def,
  files: 0,
  size: 0,
});

const profiles = [profile(123, 'Everything (Default)', true), profile(456, 'Friends'), profile(1, 'Share hidden')];

describe('the share of a favorite hub', () => {
  it('is the default profile when nothing has been chosen', () => {
    expect(activeShare(null, profiles, '')).toBe('Everything (Default)');
  });

  it('is the chosen profile', () => {
    expect(activeShare(456, profiles, '')).toBe('Friends');
    expect(activeShare(123, profiles, '')).toBe('Everything (Default)');
  });

  it('can be hidden', () => {
    expect(activeShare(1, profiles, '')).toBe('Share hidden');
  });

  it('is the default profile when the chosen one no longer exists', () => {
    expect(activeShare(789, profiles, 'Old name')).toBe('Everything (Default)');
  });

  it('is what the client reported until the profiles are known', () => {
    expect(activeShare(456, undefined, 'Friends')).toBe('Friends');
    expect(activeShare(null, undefined, '')).toBe('');
  });
});

describe('the choices for the own file list', () => {
  const filled = (id: number, str: string, def = false) => ({ ...profile(id, str, def), files: 3 });
  const hidden = profile(1, 'Share hidden');
  const ids = ({ shared, first }: ReturnType<typeof ownListChoices>) => [shared.map((p) => p.id), first?.id];

  it('leaves out the profiles without files and starts with the default one', () => {
    const list = [filled(456, 'Friends'), filled(123, 'Everything', true), hidden, profile(789, 'Empty')];
    expect(ids(ownListChoices(list))).toEqual([[456, 123], 123]);
  });

  it('starts with another profile when the default one has no files', () => {
    expect(ids(ownListChoices([profile(123, 'Everything', true), filled(456, 'Friends'), hidden]))).toEqual([[456], 456]);
  });

  it('opens the default profile when nothing is shared', () => {
    expect(ids(ownListChoices([hidden, profile(123, 'Everything', true)]))).toEqual([[], 123]);
    expect(ids(ownListChoices([]))).toEqual([[], undefined]);
  });
});
