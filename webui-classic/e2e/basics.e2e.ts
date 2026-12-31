// Logging in, the status bar and the app manifest
import { expect, test } from '@playwright/test';
import { box, login } from './helpers';

test('logs in and shows the main window', async ({ page }) => {
  await login(page);
  await expect(page.locator('.menubar')).toBeVisible();
  await expect(page.locator('.statusbar')).toContainText('Hubs:');
  await expect(page.locator('.statusbar')).toContainText('Queued:');
});

test('the items of the status bar keep their places when the numbers change', async ({ page }) => {
  await login(page);
  // The items with numbers; the share size comes a moment after logging in
  const items = ['st-share', 'st-hubs', 'st-total', 'st-speed', 'st-queued'].map((c) => `.statusbar > .${c}`).join(', ');
  await expect(page.locator('.statusbar > .st-share')).toBeVisible();
  await expect(page.locator(items)).toHaveCount(7);
  const before = await box(page, items);
  // Longer numbers in every item, as during a transfer
  await page.locator(items).evaluateAll((elements) => {
    for (const e of elements) {
      const text = e.lastChild;
      if (text?.nodeType === Node.TEXT_NODE) {
        text.textContent = text.textContent!.replace(/\d+(\.\d+)?/g, (n) => (n.includes('.') ? '888.88' : '888'));
      }
    }
  });
  expect(await box(page, items)).toEqual(before);
});

test('can be installed as an app', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'Uses the developer tools of Chromium');
  await login(page);
  const cdp = await page.context().newCDPSession(page);
  const manifest = await cdp.send('Page.getAppManifest');
  expect(manifest.errors).toEqual([]);
  const { installabilityErrors } = await cdp.send('Page.getInstallabilityErrors');
  // The tests run in a private window, where nothing can be installed
  expect(installabilityErrors.filter((e) => e.errorId !== 'in-incognito')).toEqual([]);
});
