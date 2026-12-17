import type {
  AgentMapDocument,
  AppLanguage,
  ConversationSession,
  CustomAgentProfile,
  StudioSettings,
} from '../types/studio';
import { stripSecretsFromSettings } from './secretStorage';

export interface StudioBackupBundle {
  schemaVersion: 1;
  app: 'APL-CC-V3';
  exportedAt: string;
  secretsExcluded: true;
  language?: AppLanguage;
  settings?: StudioSettings;
  conversations?: ConversationSession[];
  customAgents?: CustomAgentProfile[];
  agentMapDoc?: AgentMapDocument;
}

export function buildStudioBackupBundle(input: {
  settings?: StudioSettings;
  conversations?: ConversationSession[];
  customAgents?: CustomAgentProfile[];
  agentMapDoc?: AgentMapDocument;
  language?: AppLanguage;
}): StudioBackupBundle {
  return {
    schemaVersion: 1,
    app: 'APL-CC-V3',
    exportedAt: new Date().toISOString(),
    secretsExcluded: true,
    ...(input.language ? { language: input.language } : {}),
    ...(input.settings ? { settings: stripSecretsFromSettings(input.settings) } : {}),
    ...(input.conversations ? { conversations: input.conversations } : {}),
    ...(input.customAgents ? { customAgents: input.customAgents } : {}),
    ...(input.agentMapDoc ? { agentMapDoc: input.agentMapDoc } : {}),
  };
}

export function parseStudioBackupBundle(
  rawJson: string
): { ok: true; bundle: StudioBackupBundle } | { ok: false; error: string } {
  try {
    const parsed = JSON.parse(rawJson) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ok: false, error: 'Format backup tidak valid.' };
    }
    if (parsed.schemaVersion !== 1 || parsed.app !== 'APL-CC-V3') {
      return { ok: false, error: 'Versi atau header file backup tidak dikenali.' };
    }
    const bundle: StudioBackupBundle = {
      schemaVersion: 1,
      app: 'APL-CC-V3',
      exportedAt: typeof parsed.exportedAt === 'string' ? parsed.exportedAt : new Date().toISOString(),
      secretsExcluded: true,
    };
    if (parsed.language === 'id' || parsed.language === 'en') {
      bundle.language = parsed.language;
    }
    if (parsed.settings && typeof parsed.settings === 'object' && !Array.isArray(parsed.settings)) {
      bundle.settings = stripSecretsFromSettings(parsed.settings as StudioSettings);
    }
    if (Array.isArray(parsed.conversations)) {
      bundle.conversations = parsed.conversations.filter(
        (c): c is ConversationSession =>
          Boolean(c && typeof c === 'object' && typeof (c as ConversationSession).id === 'string')
      );
    }
    if (Array.isArray(parsed.customAgents)) {
      bundle.customAgents = parsed.customAgents.filter(
        (a): a is CustomAgentProfile =>
          Boolean(a && typeof a === 'object' && typeof (a as CustomAgentProfile).name === 'string')
      );
    }
    if (
      parsed.agentMapDoc &&
      typeof parsed.agentMapDoc === 'object' &&
      !Array.isArray(parsed.agentMapDoc) &&
      (parsed.agentMapDoc as AgentMapDocument).nodes &&
      Array.isArray((parsed.agentMapDoc as AgentMapDocument).connections)
    ) {
      bundle.agentMapDoc = parsed.agentMapDoc as AgentMapDocument;
    }
    return { ok: true, bundle };
  } catch {
    return { ok: false, error: 'File JSON backup rusak atau tidak dapat dibaca.' };
  }
}

export function formatConversationAsMarkdown(conv: ConversationSession): string {
  const lines: string[] = [
    `# ${conv.title || 'Chat'}`,
    '',
    `- **ID:** \`${conv.id}\``,
    `- **Created:** ${conv.createdAt}`,
    ...(conv.claudeSessionId ? [`- **Claude Session:** \`${conv.claudeSessionId}\``] : []),
    ...(conv.requestedAgentName ? [`- **Agent:** \`@${conv.requestedAgentName}\``] : []),
    '',
    '---',
    '',
  ];

  for (const msg of conv.messages) {
    const roleLabel =
      msg.role === 'user' ? 'User' : msg.role === 'assistant' ? 'Claude' : 'System';
    lines.push(`## ${roleLabel} (${msg.timestamp})${msg.isError ? ' — Error' : ''}`);
    lines.push('');
    if (msg.attachments && msg.attachments.length > 0) {
      lines.push(
        `> Attachments: ${msg.attachments.map((a) => `${a.name} (${a.size} B)`).join(', ')}`
      );
      lines.push('');
    }
    if (msg.content) {
      lines.push(msg.content);
      lines.push('');
    }
    if (msg.codeBlock && msg.codeBlock.code) {
      if (msg.codeBlock.filePath) {
        lines.push(`*${msg.codeBlock.filePath}*`);
      }
      lines.push(`\`\`\`${msg.codeBlock.language || ''}`);
      lines.push(msg.codeBlock.code);
      lines.push('```');
      lines.push('');
    }
  }

  return lines.join('\n');
}

export function triggerTextDownload(filename: string, content: string, mimeType = 'text/plain;charset=utf-8'): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener noreferrer';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
