// Settings of the browser
import { expect, test } from '@playwright/test';
import { api, login, menu } from './helpers';

test('a new search starts with the default file type', async ({ page }) => {
  await login(page, { search_file_type: 'video' });
  await menu(page, 'View', 'New search');
  await expect(page.locator('.search-panel select').first()).toHaveValue('video');
});

test.describe('syncing the browser settings', () => {
  test.beforeEach(async ({ request }) => {
    // Nothing shared from an earlier run
    await api(request, 'DELETE', 'system/user_data/classic_browser_settings').catch(() => undefined);
  });

  test('shares the settings with another browser that has syncing on', async ({ browser }) => {
    const first = await browser.newContext();
    const one = await first.newPage();
    await login(one, { sync_browser_settings: true, tab_position: 'left', chat_font: 'mono' });
    // Saved to the client shortly after the change
    await expect
      .poll(async () => (await api(one.request, 'GET', 'system/user_data/classic_browser_settings'))?.value?.tab_position)
      .toBe('left');

    const second = await browser.newContext();
    const two = await second.newPage();
    await login(two, { sync_browser_settings: true, tab_position: 'bottom' });
    await expect(two.locator('.tabbar-side .tabbar-title')).toBeVisible();
    const stored = await two.evaluate(() => JSON.parse(localStorage.getItem('airdcpp-classic.ui-settings')!));
    expect(stored).toMatchObject({ tab_position: 'left', chat_font: 'mono', sync_browser_settings: true });

    // A browser without syncing keeps its own
    const third = await browser.newContext();
    const three = await third.newPage();
    await login(three, { tab_position: 'bottom' });
    await expect(three.locator('.tabbar-side')).toHaveCount(0);

    await Promise.all([first.close(), second.close(), third.close()]);
  });
});
