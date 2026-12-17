import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { migrateWebDataToDesktop } from '../electron/migration.ts';
import {
  buildContentSecurityPolicy,
  isTrustedRendererUrl,
  resolveAppAssetPath,
} from '../electron/protocol.ts';
import { DesktopSecretStore } from '../electron/secrets.ts';
import { checkGithubReleaseUpdate, compareSemver } from '../electron/updater.ts';
import { clampWindowBounds } from '../electron/windowState.ts';

function makeTempDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

test('migrateWebDataToDesktop migrates cleanly, strips secrets, creates backup, and is idempotent', () => {
  const dir = makeTempDir('apl-cc-mig-');
  try {
    const payload = {
      language: 'id',
      settings: {
        localBridgeUrl: 'http://127.0.0.1:47120',
        bridgeToken: 'super-secret-token-12345',
        freeLlmApiKey: 'sk-ant-secret-999999',
      },
      conversations: [{ id: 'c1', title: 'Test', messages: [] }],
    };
    const first = migrateWebDataToDesktop({ userDataDir: dir, payload });
    assert.equal(first.ok, true);
    assert.equal(first.alreadyMigrated, false);
    assert.equal(first.migratedKeys, 3);
    assert.ok(first.backupPath && fs.existsSync(first.backupPath));

    const bundleRaw = fs.readFileSync(
      path.join(dir, 'studio-data', 'web-migrated-bundle.json'),
      'utf8'
    );
    assert.ok(!bundleRaw.includes('super-secret-token-12345'));
    assert.ok(!bundleRaw.includes('sk-ant-secret-999999'));
    const parsed = JSON.parse(bundleRaw);
    assert.equal(parsed.settings.bridgeToken, '');
    assert.equal(parsed.settings.freeLlmApiKey, '');
    assert.equal(parsed.secretsExcluded, true);

    const second = migrateWebDataToDesktop({ userDataDir: dir, payload });
    assert.equal(second.ok, true);
    assert.equal(second.alreadyMigrated, true);
    assert.equal(second.checksum, first.checksum);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('migrateWebDataToDesktop rolls back prior bundle on write failure', () => {
  const dir = makeTempDir('apl-cc-mig-rb-');
  try {
    const initial = migrateWebDataToDesktop({
      userDataDir: dir,
      payload: { language: 'en', conversations: [] },
    });
    assert.equal(initial.ok, true);
    const bundlePath = path.join(dir, 'studio-data', 'web-migrated-bundle.json');
    const before = fs.readFileSync(bundlePath, 'utf8');

    const failed = migrateWebDataToDesktop({
      userDataDir: dir,
      payload: { language: 'id', conversations: [{ id: 'c2' }] },
      simulateWriteFailure: true,
    });
    assert.equal(failed.ok, false);
    const after = fs.readFileSync(bundlePath, 'utf8');
    assert.equal(after, before);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('protocol resolveAppAssetPath confines requests to distDir and rejects traversal/wrong host', () => {
  const distDir = makeTempDir('apl-cc-dist-');
  const outsideFile = path.join(os.tmpdir(), `apl-cc-outside-${Date.now()}.txt`);
  try {
    fs.writeFileSync(path.join(distDir, 'index.html'), '<h1>ok</h1>');
    fs.mkdirSync(path.join(distDir, 'assets'));
    fs.writeFileSync(path.join(distDir, 'assets', 'app.js'), 'console.log(1);');
    fs.writeFileSync(outsideFile, 'secret');

    const idx = resolveAppAssetPath(distDir, 'app://apl-cc/');
    assert.ok(idx && idx.endsWith('index.html'));

    const asset = resolveAppAssetPath(distDir, 'app://apl-cc/assets/app.js');
    assert.ok(asset && asset.endsWith('app.js'));

    // SPA route falls back to index.html
    const spa = resolveAppAssetPath(distDir, 'app://apl-cc/settings');
    assert.ok(spa && spa.endsWith('index.html'));

    // Missing asset with extension returns null
    assert.equal(resolveAppAssetPath(distDir, 'app://apl-cc/assets/missing.js'), null);

    // Wrong host / protocol / traversal rejected
    assert.equal(resolveAppAssetPath(distDir, 'app://evil.example/index.html'), null);
    assert.equal(resolveAppAssetPath(distDir, 'file:///etc/passwd'), null);
    assert.equal(resolveAppAssetPath(distDir, 'app://apl-cc/..%2F..%2Fetc%2Fpasswd'), null);
    assert.equal(resolveAppAssetPath(distDir, 'app://apl-cc/index.html%00.js'), null);
    assert.equal(isTrustedRendererUrl('app://apl-cc/'), true);
    assert.equal(isTrustedRendererUrl('https://evil.example/'), false);

    const csp = buildContentSecurityPolicy('http://127.0.0.1:47120');
    assert.match(csp, /object-src 'none'/);
    assert.match(csp, /frame-ancestors 'none'/);
    assert.match(csp, /http:\/\/127\.0\.0\.1:47120/);
  } finally {
    fs.rmSync(distDir, { recursive: true, force: true });
    fs.rmSync(outsideFile, { force: true });
  }
});

test('DesktopSecretStore encrypts with safeStorage and refuses plaintext fallback when unavailable', async () => {
  const dir = makeTempDir('apl-cc-sec-');
  try {
    const unavailable = new DesktopSecretStore(dir, {
      isEncryptionAvailable: () => false,
      encryptString: () => Buffer.from(''),
      decryptString: () => '',
    });
    const denied = await unavailable.set('bridgeToken', 'abc123456789');
    assert.equal(denied.ok, false);

    const store = new DesktopSecretStore(dir, {
      isEncryptionAvailable: () => true,
      encryptString: (s) => Buffer.from(`enc:${s}`, 'utf8'),
      decryptString: (b) => b.toString('utf8').replace(/^enc:/, ''),
    });
    const saved = await store.set('bridgeToken', 'tok-real-987654');
    assert.equal(saved.ok, true);
    const rawFile = fs.readFileSync(path.join(dir, 'secrets.enc.json'), 'utf8');
    assert.ok(!rawFile.includes('tok-real-987654'));
    assert.equal(await store.get('bridgeToken'), 'tok-real-987654');
    assert.equal(await store.delete('bridgeToken'), true);
    assert.equal(await store.get('bridgeToken'), null);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('compareSemver, checkGithubReleaseUpdate, and clampWindowBounds work as expected', async () => {
  assert.equal(compareSemver('3.0.1', '3.0.0'), 1);
  assert.equal(compareSemver('v3.0.0', '3.0.0'), 0);
  assert.equal(compareSemver('2.9.9', '3.0.0'), -1);

  const res = await checkGithubReleaseUpdate({
    currentVersion: '3.0.0',
    fetchImpl: async () =>
      new Response(
        JSON.stringify({
          tag_name: 'v3.1.0',
          html_url: 'https://github.com/wignyabobi-netizen/APL-CC-V2/releases/tag/v3.1.0',
          body: 'Release notes',
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      ),
  });
  assert.equal(res.ok, true);
  assert.equal(res.updateAvailable, true);
  assert.equal(res.latestVersion, '3.1.0');

  const displays = [{ x: 0, y: 0, width: 1920, height: 1080 }];
  const offscreen = clampWindowBounds({ x: 9999, y: 9999, width: 1000, height: 700 }, displays);
  assert.equal(offscreen.x, undefined);
  assert.equal(offscreen.width, 1000);
});
