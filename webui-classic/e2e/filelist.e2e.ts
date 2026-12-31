// The own file list and the System information widget
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { api, login, menu, SHARE, SHARE_LOCAL } from './helpers';

test.describe('with a shared folder', () => {
  test.skip(!SHARE || !SHARE_LOCAL, 'Needs E2E_SHARE and E2E_SHARE_LOCAL');
  /** The name of the shared folder in the file list (the image shares /Share as "Share" by default) */
  let rootName = 'E2E';

  test.beforeAll(async ({ request }) => {
    test.setTimeout(180_000);
    for (const folder of ['Movies/Old', 'Music/Albums']) {
      mkdirSync(join(SHARE_LOCAL, folder), { recursive: true });
      writeFileSync(join(SHARE_LOCAL, folder, 'file.txt'), 'test');
    }

    const path = SHARE.endsWith('/') ? SHARE : `${SHARE}/`;
    const roots = await api<{ path: string; virtual_name: string }[]>(request, 'GET', 'share_roots');
    const existing = roots.find((r) => r.path === path);
    if (existing) {
      rootName = existing.virtual_name;
    } else {
      const profiles = await api<{ id: number; default: boolean }[]>(request, 'GET', 'share_profiles');
      const profile = profiles.find((p) => p.default) ?? profiles[0]!;
      await api(request, 'POST', 'share_roots', { path, virtual_name: 'E2E', profiles: [profile.id] });
    }

    await api(request, 'POST', 'share/refresh', {});
    // Shared once its files are counted (the list of refresh tasks can still be empty right after the request)
    await expect
      .poll(
        async () =>
          (await api<{ path: string; size: number }[]>(request, 'GET', 'share_roots')).find((r) => r.path === path)
            ?.size ?? 0,
        // The size is 0 while the folder is being refreshed
        { timeout: 120_000 },
      )
      .toBeGreaterThan(0);

    // An own list that was opened earlier shows the share as it was then
    for (const list of await api<{ id: string; share_profile: unknown }[]>(request, 'GET', 'filelists')) {
      if (list.share_profile) {
        await api(request, 'DELETE', `filelists/${list.id}`);
      }
    }
  });

  test('folders in the tree of the own list have a menu', async ({ page }) => {
    await login(page);
    await menu(page, 'File', 'Open own file list');
    const root = page.locator('.tree-row').filter({ has: page.locator('.tree-name', { hasText: rootName }) });
    await root.locator('.tree-toggle').first().click();
    const folder = page.locator('.tree-name').filter({ hasText: 'Movies' }).first();
    await folder.click({ button: 'right' });
    const items = page.locator('.menu-item');
    await expect(items.first()).toContainText('Open');
    await expect(items.filter({ hasText: 'Copy path' })).toHaveCount(1);
    await expect(items.filter({ hasText: 'Search for the name' })).toHaveCount(1);
    await items.filter({ hasText: 'Open' }).first().click();
    await expect(page.locator('.breadcrumbs')).toContainText('Movies');
  });
});

test.describe('refreshing the share', () => {
  test.skip(!SHARE || !SHARE_LOCAL, 'Needs E2E_SHARE and E2E_SHARE_LOCAL');

  test('the status bar shows a running refresh until it has finished', async ({ page, request }) => {
    // Enough files that the refresh takes a moment
    for (let d = 0; d < 30; d++) {
      const folder = join(SHARE_LOCAL, 'Many', `d${d}`);
      mkdirSync(folder, { recursive: true });
      for (let f = 0; f < 100; f++) writeFileSync(join(folder, `f${f}.txt`), '');
    }

    await login(page);
    const indicator = page.locator('.statusbar .status-refresh');
    await expect(indicator).toHaveCount(0);
    // A quick refresh can be over before a check would see it, so the page notes whether it was ever shown
    await page.evaluate(() => {
      const w = window as unknown as { refreshTexts: string[] };
      w.refreshTexts = [];
      new MutationObserver(() => {
        const element = document.querySelector('.statusbar .status-refresh');
        if (element) w.refreshTexts.push(`${element.textContent}|${element.getAttribute('title')}`);
      }).observe(document.querySelector('.statusbar')!, { childList: true, subtree: true, characterData: true });
    });

    await api(request, 'POST', 'share/refresh', {});
    await expect
      .poll(() => page.evaluate(() => (window as unknown as { refreshTexts: string[] }).refreshTexts.length))
      .toBeGreaterThan(0);
    const texts = await page.evaluate(() => (window as unknown as { refreshTexts: string[] }).refreshTexts);
    expect(texts.some((t) => t.startsWith('Refreshing share|Refreshing the share'))).toBeTruthy();
    // Gone when the client reports the refresh as completed
    await expect(indicator).toHaveCount(0, { timeout: 60_000 });
  });
});

test.describe('System information widget', () => {
  test.skip(!SHARE, 'Needs E2E_SHARE');

  test('shows the disk space of the chosen folders only', async ({ page, request }) => {
    await api(request, 'DELETE', 'system/user_data/classic_widgets').catch(() => undefined);
    await login(page);
    await menu(page, 'View', 'Home');
    const widget = page.locator('.widget').filter({ hasText: 'System information' }).first();
    await expect(widget.locator('.disk').first()).toBeVisible();

    await widget.locator('[title="Widget options"]').click();
    await page.locator('.menu-item', { hasText: 'Settings…' }).click();
    await page.locator('[role="dialog"] textarea, dialog textarea').last().fill(`${SHARE}\n${SHARE}\n`);
    await page.getByRole('button', { name: 'Save' }).click();

    const disks = widget.locator('.disk');
    await expect(disks).toHaveCount(1);
    await expect(disks.first()).toHaveAttribute('title', new RegExp(SHARE.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
    await api(request, 'DELETE', 'system/user_data/classic_widgets').catch(() => undefined);
  });
});
