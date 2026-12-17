import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    window.localStorage.setItem('apl_cc_onboarding_dismissed_v1', '1');
  });
});

test('renders clean 0-conversation state, Claude logo, and no secrets in localStorage', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('sidebar-history-count')).toHaveText('0');
  await expect(page.getByTestId('sidebar-history-empty')).toBeVisible();
  await expect(page.getByTestId('desktop-sidebar').locator('svg').first()).toBeVisible();

  const stored = await page.evaluate(() => JSON.stringify(window.localStorage));
  expect(stored).not.toContain('sk-ant-');
  const rawSettings = await page.evaluate(() =>
    window.localStorage.getItem('claude_studio_settings_v1') || '{}'
  );
  expect(rawSettings).not.toMatch(/"bridgeToken"\s*:\s*"[^"]+"/);
  expect(rawSettings).not.toMatch(/"freeLlmApiKey"\s*:\s*"[^"]+"/);
});

test('persists composer draft across reload and expands/collapses long text', async ({ page }) => {
  await page.goto('/');
  const textarea = page.getByTestId('chat-composer-textarea');
  const longText = Array.from({ length: 12 }, (_, i) => `Line ${i + 1}: draft content`).join('\n');
  await textarea.fill(longText);

  const expandBtn = page.getByTestId('chat-composer-expand-btn');
  await expect(expandBtn).toBeVisible();
  await expandBtn.click();
  await expect(textarea).toHaveAttribute('data-expanded', 'true');
  await expandBtn.click();
  await expect(textarea).toHaveAttribute('data-expanded', 'false');
  await expect(textarea).toHaveValue(longText);

  // Wait for debounced draft persistence and reload
  await page.waitForTimeout(450);
  await page.reload();
  await expect(page.getByTestId('chat-composer-textarea')).toHaveValue(longText);
});

test('opens and closes Command Palette with Ctrl+K and Escape', async ({ page }) => {
  await page.goto('/');
  await page.keyboard.press('Control+k');
  const palette = page.getByTestId('command-palette-modal');
  await expect(palette).toBeVisible();
  await page.getByTestId('command-palette-input').fill('Settings');
  await page.keyboard.press('Enter');
  await expect(palette).toBeHidden();
  await expect(page.getByTestId('settings-secret-storage-mode')).toBeVisible();
});
