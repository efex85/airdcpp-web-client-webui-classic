// Shares the settings of this browser through the client, when this browser has syncing turned on

import { equal } from '../lib/merge';
import { browserSettingsDoc, isConnected } from './docs';
import { pickSynced, saveLocalSettings, useLocalSettings } from './localSettings';

/** Set while values of the client are being applied, so that they aren't sent back */
let applying = false;

const ready = () =>
  isConnected() && useLocalSettings.getState().sync_browser_settings && browserSettingsDoc.getSnapshot().loaded;

const hasShared = () => Object.keys(browserSettingsDoc.value).length > 0;

/** The client's copy is used when there is one; otherwise this browser shares its settings */
const reconcile = () => {
  if (!ready()) {
    return;
  }

  const mine = pickSynced(useLocalSettings.getState());
  if (!hasShared()) {
    browserSettingsDoc.set(mine);
    return;
  }

  const theirs = browserSettingsDoc.value;
  if (!equal({ ...mine, ...theirs }, mine)) {
    applying = true;
    try {
      saveLocalSettings(theirs);
    } finally {
      applying = false;
    }
  }
};

export const initBrowserSync = () => {
  // A change of the client (another browser, or the first answer after logging in)
  browserSettingsDoc.subscribe(reconcile);

  useLocalSettings.subscribe((next, previous) => {
    if (next.sync_browser_settings && !previous.sync_browser_settings) {
      // Turned on: the shared settings win
      reconcile();
      return;
    }

    if (!applying && ready()) {
      const mine = pickSynced(next);
      if (!equal(mine, pickSynced(previous))) {
        browserSettingsDoc.set(mine);
      }
    }
  });
};
