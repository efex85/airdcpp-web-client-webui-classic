// The topic of a hub, the line above its chat and the text shown when hovering over its tab

import type { HubSession } from '../api/types';

/** The last topic of each hub, which is still shown while the hub is offline */
const topics = new Map<number, string>();

export const hubTopic = (hub: HubSession): string => {
  const { description } = hub.identity;
  if (description) {
    topics.set(hub.id, description);
    return description;
  }

  return hub.connect_state.id === 'connected' ? '' : (topics.get(hub.id) ?? '');
};

/**
 * The line above the chat, "Name | Topic"; a hub without a name is shown by its address. Small screens have the name
 * at the top already, so the line is the topic alone there and empty for a hub without one.
 */
export const hubLine = (hub: HubSession, withName: boolean): string =>
  [withName ? hub.identity.name || hub.hub_url : '', hubTopic(hub)].filter(Boolean).join(' | ');

export const hubTooltip = (hub: HubSession): string => {
  const state = `${hub.hub_url}: ${hub.connect_state.str}`;
  const topic = hubTopic(hub);
  return topic ? `${state}\nTopic: ${topic}` : state;
};
