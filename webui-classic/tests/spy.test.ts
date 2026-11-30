import { describe, expect, it } from 'vitest';
import type { IncomingSearch } from '../src/api/types';
import { hubNames, MAX_ROWS, MAX_USERS, NO_WORDS, SpyLog, spySearch, spyText, userNames } from '../src/lib/spy';

const hub = (name: string) => ({ hub_url: `adc://${name}:511`, name });

const search = (pattern: string, hit = false, extra: Partial<IncomingSearch['query']> = {}): IncomingSearch => ({
  hub: hub('one'),
  user: null,
  query: { pattern, file_type: 'any', extensions: [], ...extra },
  results: hit ? [{}] : [],
});

describe('spyText', () => {
  it('shows the words, and TTH searches like the Windows client', () => {
    expect(spyText(search('some words').query)).toBe('some words');
    expect(spyText(search('ABC', false, { file_type: 'tth' }).query)).toBe('TTH:ABC');
  });

  it('shows the extensions of a search without words', () => {
    expect(spyText(search('', false, { extensions: ['mkv', '.avi'] }).query)).toBe('*.mkv *.avi');
    expect(spyText(search('').query)).toBe(NO_WORDS);
  });

  it('opens a search for a row', () => {
    expect(spySearch('some words')).toEqual({ pattern: 'some words' });
    expect(spySearch('TTH:ABC')).toEqual({ pattern: 'ABC', fileType: 'tth' });
    expect(spySearch(NO_WORDS)).toBeNull();
  });
});

describe('SpyLog', () => {
  it('has one row for each string, with its count and latest time', () => {
    const log = new SpyLog();
    log.add(search('a'), 10);
    log.add(search('b', true), 11);
    log.add(search('a'), 12);

    const one = { id: 'adc://one:511', name: 'one' };
    const rest = { hubs: [one], users: [], moreUsers: false };
    expect(log.list()).toEqual([
      { text: 'a', count: 2, time: 12, ...rest },
      { text: 'b', count: 1, time: 11, ...rest },
    ]);
    expect(log.total).toBe(3);
    expect(log.hits).toBe(1);
    expect(log.hitRatio()).toBeCloseTo(1 / 3);
  });

  it('lists the hubs of a string, the latest first, each of them once', () => {
    const log = new SpyLog();
    const from = (name: string, time: number) => log.add({ ...search('a'), hub: hub(name) }, time);
    from('one', 1);
    from('two', 2);
    expect(hubNames(log.list()[0]!)).toBe('two, one');

    from('one', 3);
    expect(hubNames(log.list()[0]!)).toBe('one, two');
    expect(log.list()[0]!.count).toBe(3);

    // A hub that changes its name stays one hub
    log.add({ ...search('a'), hub: { ...hub('two'), name: 'Second' } }, 4);
    expect(hubNames(log.list()[0]!)).toBe('Second, one');
  });

  it('lists the users who searched, the latest first, each of them once', () => {
    const log = new SpyLog();
    const by = (cid: string, nick = cid) => log.add({ ...search('a'), user: { cid, nick } }, 0);
    const listed = () => userNames(log.list()[0]!);
    by('anna');
    by('bert');
    by('anna', 'Anna');
    expect(listed()).toBe('Anna, bert');

    // A search without a user (NMDC) changes nothing here
    log.add(search('a'), 0);
    expect(listed()).toBe('Anna, bert');
    expect(log.list()[0]!.count).toBe(4);
  });

  it('lists only the latest users of a string that many search for', () => {
    const log = new SpyLog();
    const by = (i: number) => log.add({ ...search('a'), user: { cid: `${i}`, nick: `u${i}` } }, 0);
    for (let i = 1; i <= MAX_USERS; i++) {
      by(i);
    }

    expect(userNames(log.list()[0]!)).not.toContain('…');
    by(MAX_USERS + 1);
    const row = log.list()[0]!;
    expect(row.users).toHaveLength(MAX_USERS);
    expect(userNames(row)).toMatch(/^u11, u10, .*, u2, …$/);

    // The mark stays when a listed user searches again
    by(5);
    expect(userNames(log.list()[0]!)).toMatch(/^u5, u11, .*, …$/);
  });

  it('averages the searches of the last minute', () => {
    const log = new SpyLog();
    expect(log.hitRatio()).toBe(0);
    for (let i = 0; i < 30; i++) {
      log.add(search('a'), i);
    }

    expect(log.average()).toBe(0.5);
    for (let i = 0; i < 59; i++) {
      log.tick();
    }

    expect(log.average()).toBe(0.5);
    log.tick();
    expect(log.average()).toBe(0);
  });

  it('makes room by dropping the rarest and oldest string, never the new one', () => {
    const log = new SpyLog();
    log.add(search('often'), 0);
    log.add(search('often'), 0);
    for (let i = 1; i < MAX_ROWS; i++) {
      log.add(search(`s${i}`), i);
    }

    log.add(search('new'), 1000);
    const texts = log.list().map((r) => r.text);
    expect(texts).toHaveLength(MAX_ROWS);
    expect(texts).toContain('often');
    expect(texts).toContain('new');
    expect(texts).not.toContain('s1');
  });
});
