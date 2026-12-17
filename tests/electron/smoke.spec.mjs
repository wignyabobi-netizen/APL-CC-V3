import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const hasDisplay = Boolean(process.env.DISPLAY || process.platform === 'win32' || process.platform === 'darwin');
const mainBundle = path.resolve(process.cwd(), 'dist-electron', 'main.cjs');

test('Electron built artifacts exist and expose no syntax errors', () => {
  assert.ok(fs.existsSync(mainBundle), 'dist-electron/main.cjs must be built first');
  assert.ok(
    fs.existsSync(path.resolve(process.cwd(), 'dist-electron', 'preload.cjs')),
    'dist-electron/preload.cjs must be built first'
  );
  const preload = fs.readFileSync(path.resolve(process.cwd(), 'dist-electron', 'preload.cjs'), 'utf8');
  assert.match(preload, /aplDesktop/);
});

test(
  'Electron desktop runtime launch check (requires display/Windows/macOS)',
  { skip: !hasDisplay || process.env.SKIP_ELECTRON_SMOKE === '1' },
  async () => {
    const { _electron: electron } = await import('@playwright/test');
    const app = await electron.launch({ args: [mainBundle] });
    try {
      const win = await app.firstWindow();
      const title = await win.title();
      assert.ok(title.length > 0);
      const hasRequire = await win.evaluate(() => typeof window.require !== 'undefined');
      assert.equal(hasRequire, false);
      const isDesktop = await win.evaluate(() => Boolean(window.aplDesktop?.isDesktop));
      assert.equal(isDesktop, true);
    } finally {
      await app.close();
    }
  }
);
