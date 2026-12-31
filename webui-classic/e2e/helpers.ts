// Shared steps of the browser tests
import { expect, type APIRequestContext, type Page } from '@playwright/test';

export const USER = process.env.E2E_USER ?? 'admin';
export const PASSWORD = process.env.E2E_PASSWORD ?? '';

/** The share folder as the client sees it, and the same folder as these tests can write to it */
export const SHARE = process.env.E2E_SHARE ?? '';
export const SHARE_LOCAL = process.env.E2E_SHARE_LOCAL ?? '';

const authorization = () => `Basic ${Buffer.from(`${USER}:${PASSWORD}`).toString('base64')}`;

/** A call of the web API of the client, for preparing and checking what the tests do */
export const api = async <T = any>(
  request: APIRequestContext,
  method: 'GET' | 'POST' | 'PATCH' | 'DELETE',
  path: string,
  data?: unknown,
): Promise<T> => {
  const response = await request.fetch(`api/v1/${path}`, {
    method,
    headers: { Authorization: authorization() },
    ...(data === undefined ? {} : { data }),
  });
  expect(response.ok(), `${method} ${path}: ${response.status()} ${await response.text()}`).toBeTruthy();
  const text = await response.text();
  return (text ? JSON.parse(text) : null) as T;
};

/** Starts the page with settings of this browser, and logs in */
export const login = async (page: Page, browserSettings: Record<string, unknown> = {}) => {
  await page.addInitScript(
    ([settings]) => {
      // Only on the first load: a reload keeps what the test changed
      if (!sessionStorage.getItem('e2e-started')) {
        sessionStorage.setItem('e2e-started', '1');
        localStorage.setItem('airdcpp-classic.ui-settings', JSON.stringify(settings));
      }
    },
    [browserSettings],
  );
  await page.goto('./');
  await page.locator('input[autocomplete="username"]').fill(USER);
  await page.locator('input[autocomplete="current-password"]').fill(PASSWORD);
  await page.locator('button[type="submit"]').click();
  await expect(page.locator('.statusbar')).toBeVisible();
};

/** Opens an entry of the menu bar */
export const menu = async (page: Page, top: string, item: string) => {
  await page.locator('.menubar button', { hasText: top }).first().click();
  await page.locator('.menu-item', { hasText: item }).first().click();
};

/** Opens a page of the settings window */
export const openSettingsPage = async (page: Page, name: string) => {
  await menu(page, 'File', 'Settings');
  await page.locator('.settings-tree button', { hasText: name }).first().click();
};

/** The position and size of an element, rounded to tenths of a pixel */
export const box = async (page: Page, selector: string) =>
  page.locator(selector).evaluateAll((elements) =>
    elements.map((e) => {
      const r = e.getBoundingClientRect();
      const round = (v: number) => Math.round(v * 10) / 10;
      return [round(r.x), round(r.y), round(r.width), round(r.height)];
    }),
  );
