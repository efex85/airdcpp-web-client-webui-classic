import { describe, expect, it } from 'vitest';
import type { HubSession } from '../src/api/types';
import { hubLine, hubTooltip, hubTopic } from '../src/lib/hubTitle';

let ids = 0;
const hub = (changes: Partial<HubSession> = {}, description = 'Welcome'): HubSession => ({
  id: ++ids,
  identity: { name: 'Hub', description },
  connect_state: { id: 'connected', str: 'Connected' },
  hub_url: 'adcs://hub.example:411',
  favorite_hub: 0,
  message_counts: { total: 0, unread: {} },
  encryption: { str: 'TLS', trusted: true },
  ...changes,
});

describe('the name and topic of a hub', () => {
  it('has the name and the topic in the line above the chat', () => {
    expect(hubLine(hub(), true)).toBe('Hub | Welcome');
    // Neither the encryption nor the address is a part of it
    expect(hubLine(hub({ encryption: null, hub_url: 'adc://hub.example:411' }), true)).toBe('Hub | Welcome');
  });

  it('has the name alone for a hub without a topic, and its address if it has no name either', () => {
    expect(hubLine(hub({}, ''), true)).toBe('Hub');
    expect(hubLine(hub({ identity: { name: '', description: '' } }), true)).toBe('adcs://hub.example:411');
  });

  it('is the topic alone where the name is shown already', () => {
    expect(hubLine(hub(), false)).toBe('Welcome');
    expect(hubLine(hub({}, ''), false)).toBe('');
  });

  it('has the address, the state and the topic in the text of the tab', () => {
    expect(hubTooltip(hub())).toBe('adcs://hub.example:411: Connected\nTopic: Welcome');
    expect(hubTooltip(hub({}, ''))).toBe('adcs://hub.example:411: Connected');
  });

  it('keeps the last topic while the hub is offline', () => {
    const online = hub();
    expect(hubTopic(online)).toBe('Welcome');
    const offline: HubSession = {
      ...online,
      identity: { name: 'Hub', description: '' },
      connect_state: { id: 'disconnected', str: 'Disconnected' },
      encryption: null,
    };
    expect(hubTopic(offline)).toBe('Welcome');
    expect(hubLine(offline, true)).toBe('Hub | Welcome');
    expect(hubTooltip(offline)).toBe('adcs://hub.example:411: Disconnected\nTopic: Welcome');
    // Connected again: the hub has removed its topic
    expect(hubTopic({ ...online, identity: { name: 'Hub', description: '' } })).toBe('');
    // A hub that never had one
    expect(hubTopic(hub({ connect_state: { id: 'disconnected', str: '' } }, ''))).toBe('');
  });
});
