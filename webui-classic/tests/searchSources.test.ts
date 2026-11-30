import { describe, expect, it } from 'vitest';
import type { UserSearchResult } from '../src/api/types';
import { pickSources, resultFolder, resultFolderName } from '../src/lib/searchSources';

const source = (id: number, free: number, total: number, connection: number) =>
  ({ id, slots: { free, total, str: `${free}/${total}` }, connection }) as UserSearchResult;

const ids = (sources: UserSearchResult[]) => sources.map((s) => s.id);

describe('pickSources', () => {
  const sources = [
    source(1, 0, 5, 9000),
    source(2, 1, 10, 1000), // 100 per free slot
    source(3, 2, 2, 800), // 800 for the free slots
    source(4, 0, 5, 20000),
    source(5, 3, 0, 50000), // no slot count
  ];

  it('keeps all users up to the limit, in their order', () => {
    expect(ids(pickSources(sources, 5))).toEqual([1, 2, 3, 4, 5]);
  });

  it('prefers free slots, then the speed of the free slots, then the connection', () => {
    expect(ids(pickSources(sources, 4))).toEqual([3, 2, 5, 4]);
    expect(ids(pickSources(sources, 1))).toEqual([3]);
  });

  it('does not change the list that it was given', () => {
    pickSources(sources, 2);
    expect(ids(sources)).toEqual([1, 2, 3, 4, 5]);
  });
});

describe('the folder of a result', () => {
  it('is the parent of a file', () => {
    const file = { name: 'a.bin', path: '/Share/Some folder/a.bin', type: { id: 'file' } };
    expect(resultFolder(file)).toBe('/Share/Some folder/');
    expect(resultFolderName(file)).toBe('Some folder');
  });

  it('is a folder result itself', () => {
    const folder = { name: 'Sub', path: '/Share/Sub/', type: { id: 'directory' } };
    expect(resultFolder(folder)).toBe('/Share/Sub/');
    expect(resultFolderName(folder)).toBe('Sub');
  });

  it('has no name for a file that is in no folder', () => {
    expect(resultFolderName({ name: 'a', path: '/a', type: { id: 'file' } })).toBe('');
  });
});
