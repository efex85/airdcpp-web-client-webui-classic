// The positions of the tabs (Settings → View → Advanced → Miscellaneous)
import { expect, test } from '@playwright/test';
import { box, login } from './helpers';

test('vertical tabs have a heading and a column beside the windows', async ({ page }) => {
  await login(page, { tab_position: 'left' });
  await expect(page.locator('.tabbar-side .tabbar-title')).toContainText('Tabs');
  await expect(page.locator('.tabbar.vertical .tab').first()).toBeVisible();
  // Not at the bottom
  await expect(page.locator('.tabbar:not(.vertical)')).toHaveCount(0);
});

test('the icons of the narrow strip stay where they are when it opens, and are fully shown', async ({ page }) => {
  await login(page, { tab_position: 'rail' });
  const rail = page.locator('.tabbar-side.rail');
  await expect(rail.locator('.tab').first()).toBeVisible();
  await page.mouse.move(800, 400);
  await expect(rail).not.toHaveClass(/open/);
  const icons = ".tabbar-side.rail .tab > button[role='tab'] svg, .tabbar-side.rail .tabbar-title svg";
  const closed = await box(page, icons);

  // Each icon is inside the strip
  const strip = (await box(page, '.tabbar-rail'))[0]!;
  for (const [x, , width] of closed) {
    expect(x).toBeGreaterThanOrEqual(strip[0]!);
    expect(x + width).toBeLessThanOrEqual(strip[0]! + strip[2]!);
  }

  await rail.hover();
  await expect(rail).toHaveClass(/open/);
  // After the widening animation
  await page.waitForTimeout(400);
  const opened = await box(page, icons);
  expect(opened.map(([x, y]) => [x, y])).toEqual(closed.map(([x, y]) => [x, y]));

  await page.mouse.move(800, 400);
  await expect(rail).not.toHaveClass(/open/);
});
