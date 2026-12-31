import { beforeAll, describe, expect, it } from 'vitest';
import type { Cache, Transport } from '../src/lib/syncedDoc';
import { initBrowserSync } from '../src/store/browserSync';
import { browserSettingsDoc, connectDocs, remoteChange } from '../src/store/docs';
import {
  LOCAL_DEFAULTS,
  pickSynced,
  sanitizeSynced,
  saveLocalSettings,
  useLocalSettings,
} from '../src/store/localSettings';

describe('synced browser settings', () => {
  it('keeps only valid settings, and never the choice to sync', () => {
    expect(
      sanitizeSynced({
        sync_browser_settings: true,
        tab_position: 'left',
        chat_font: 'comic',
        ui_text_size: '100',
        unknown: 1,
        notify_pm_bot: true,
      }),
    ).toEqual({ tab_position: 'left', notify_pm_bot: true });
    expect(sanitizeSynced(null)).toEqual({});
    expect(sanitizeSynced([1])).toEqual({});
    expect(pickSynced(LOCAL_DEFAULTS)).not.toHaveProperty('sync_browser_settings');
  });
});

describe('syncing through the client', () => {
  const KEY = 'classic_browser_settings';
  const state = { revision: 0, value: null as unknown };
  const transport: Transport = {
    get: async () => ({ revision: state.revision, value: state.value }),
    post: async (_key, value, revision) => {
      if (revision !== state.revision) {
        throw Object.assign(new Error('conflict'), { code: 409 });
      }

      state.value = value;
      state.revision += 10;
      return { revision: state.revision };
    },
    remove: async () => {
      state.value = null;
      state.revision = 0;
    },
  };
  const cache: Cache = { read: () => null, write: () => undefined };
  const shared = () => state.value as Record<string, unknown> | null;
  /** Another browser saves to the client */
  const otherBrowser = async (changes: Record<string, unknown>) => {
    state.value = { ...(shared() ?? {}), ...changes };
    state.revision += 10;
    await remoteChange(KEY, state.revision);
  };

  beforeAll(async () => {
    (globalThis as any).localStorage = undefined;
    connectDocs({ transport, cache }, (e) => {
      throw e;
    });
    await browserSettingsDoc.sync();
    initBrowserSync();
  });

  it('shares nothing while syncing is off', async () => {
    saveLocalSettings({ tab_position: 'left' });
    await browserSettingsDoc.flush();
    expect(shared()).toBeNull();
  });

  it('shares the settings of the first browser that turns it on', async () => {
    saveLocalSettings({ sync_browser_settings: true });
    await browserSettingsDoc.flush();
    expect(shared()?.tab_position).toBe('left');
    expect(shared()).not.toHaveProperty('sync_browser_settings');
  });

  it('takes changes of other browsers, and shares its own', async () => {
    await otherBrowser({ tab_position: 'rail', chat_font: 'mono' });
    expect(useLocalSettings.getState().tab_position).toBe('rail');
    expect(useLocalSettings.getState().chat_font).toBe('mono');

    saveLocalSettings({ search_file_type: 'video' });
    await browserSettingsDoc.flush();
    expect(shared()?.search_file_type).toBe('video');
    expect(shared()?.tab_position).toBe('rail');
  });

  it('stops when turned off, and takes the shared settings when turned on again', async () => {
    saveLocalSettings({ sync_browser_settings: false });
    saveLocalSettings({ chat_font: 'serif' });
    await browserSettingsDoc.flush();
    expect(shared()?.chat_font).toBe('mono');

    await otherBrowser({ ui_text_size: 125 });
    expect(useLocalSettings.getState().ui_text_size).toBe(100);

    saveLocalSettings({ sync_browser_settings: true });
    expect(useLocalSettings.getState().chat_font).toBe('mono');
    expect(useLocalSettings.getState().ui_text_size).toBe(125);
    expect(useLocalSettings.getState().sync_browser_settings).toBe(true);
  });
});
