import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildStudioBackupBundle,
  formatConversationAsMarkdown,
  parseStudioBackupBundle,
} from './backupHelpers.ts';
import { DEFAULT_SETTINGS } from '../data/mockStudioData.ts';
import type { ConversationSession } from '../types/studio.ts';

test('backup bundle strips secrets on export and on import', () => {
  const bundle = buildStudioBackupBundle({
    language: 'id',
    settings: {
      ...DEFAULT_SETTINGS,
      bridgeToken: 'secret-bridge-token-xyz',
      freeLlmApiKey: 'sk-ant-secret-xyz',
    },
  });
  const json = JSON.stringify(bundle);
  assert.ok(!json.includes('secret-bridge-token-xyz'));
  assert.ok(!json.includes('sk-ant-secret-xyz'));

  // Inject secret into raw JSON and confirm parser strips it
  const tampered = JSON.stringify({
    ...bundle,
    settings: { ...bundle.settings, bridgeToken: 'injected', freeLlmApiKey: 'injected2' },
  });
  const parsed = parseStudioBackupBundle(tampered);
  assert.equal(parsed.ok, true);
  if (parsed.ok) {
    assert.equal(parsed.bundle.settings?.bridgeToken, '');
    assert.equal(parsed.bundle.settings?.freeLlmApiKey, '');
  }

  const bad = parseStudioBackupBundle('{not-json');
  assert.equal(bad.ok, false);
});

test('formatConversationAsMarkdown exports headings, timestamps, and code blocks', () => {
  const conv: ConversationSession = {
    id: 'conv-1',
    title: 'Fix Build',
    projectId: 'ws-1',
    claudeSessionId: 'sess-99',
    createdAt: '10:00:00',
    updatedAt: '10:01',
    messages: [
      { id: 'm1', role: 'user', timestamp: '10:00:01', content: 'Please fix build' },
      {
        id: 'm2',
        role: 'assistant',
        timestamp: '10:00:05',
        content: 'Updated config:',
        codeBlock: { language: 'ts', filePath: 'vite.config.ts', code: 'export default {};' },
      },
    ],
    toolTrace: [],
    fileChanges: [],
    nativeSubagents: [],
    currentStage: 'Idle',
    activeFile: null,
    runtimeStatus: 'idle',
    pendingPermission: null,
  };
  const md = formatConversationAsMarkdown(conv);
  assert.match(md, /^# Fix Build/);
  assert.match(md, /sess-99/);
  assert.match(md, /```ts\nexport default \{\};\n```/);
});
