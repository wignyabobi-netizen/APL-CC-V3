export type NavTab =
  | 'chat'
  | 'skills'
  | 'plugins'
  | 'mcp'
  | 'agent-map'
  | 'settings';

export type AppLanguage = 'id' | 'en';

export type BridgeStatus = 'untested' | 'disconnected' | 'connected';

export type ProviderCompatibility =
  | 'unconfigured'
  | 'untested'
  | 'compatible'
  | 'openai-incompatible'
  | 'unreachable';

export type ClaudeRuntimeStatus =
  | 'disconnected'
  | 'idle'
  | 'running'
  | 'awaiting-permission'
  | 'error';

export type PermissionMode =
  | 'default'
  | 'acceptEdits'
  | 'plan'
  | 'auto'
  | 'dontAsk'
  | 'bypassPermissions';

export type EffortLevel = 'low' | 'medium' | 'high' | 'max';

export type AgentMapSaveStatus = 'saved' | 'pending-sync' | 'conflict' | 'failed';

export interface BridgeCapabilities {
  printFlag?: boolean;
  outputStreamJson: boolean;
  inputStreamJson: boolean;
  includePartialMessages: boolean;
  verbose: boolean;
  resume: boolean;
  permissionMode: boolean;
  effortFlag?: boolean;
  modelFlag?: boolean;
  bareFlag?: boolean;
  agentFlag: boolean;
  pluginSubcommand: boolean;
  mcpSubcommand: boolean;
}

export interface BridgeDiagnosticsReport {
  timestamp: string;
  platform: string;
  arch: string;
  nodeVersion: string;
  host: string;
  port: number;
  tokenConfigured: boolean;
  tokenMask: string;
  cli: {
    available: boolean;
    version: string | null;
    executablePath: string | null;
    kind: string;
    error: string | null;
    checkedLocations: string[];
    flags: BridgeCapabilities;
  };
  cliAuth: {
    configured: boolean;
    method: string;
  };
  workspace: {
    valid: boolean;
    resolved: string | null;
    error: string | null;
  };
  effortLevel: string | null;
  ultraCodeActive: boolean;
  activeModel: string | null;
  activeRuns: number;
}

export interface ClaudeCodeModeDefinition {
  id: PermissionMode;
  label: string;
  shortLabel: string;
  cliFlag: string;
  shortcutHint?: string;
  riskBadge: 'Safe' | 'Balanced' | 'Read-Only' | 'Automatic' | 'CI/CD' | 'Sandbox';
  description: string;
  bestFor: string;
}

export interface SlashCommandDefinition {
  command: string;
  description: string;
  category: 'Mode' | 'Context' | 'Configuration' | 'Diagnostics';
}

export interface PermissionRuleSet {
  allow: string[];
  ask: string[];
  deny: string[];
}

export interface WorkspaceItem {
  id: string;
  name: string;
  directory: string;
  branch?: string;
}

export interface ToolTraceItem {
  id: string;
  toolName: string;
  targetFile?: string;
  summary: string;
  inputSummary?: string;
  resultSummary?: string;
  status: 'running' | 'completed' | 'error';
  timestamp: string;
}

export interface FileChangeRecord {
  id: string;
  fileName: string;
  filePath: string;
  changeType: 'created' | 'modified' | 'deleted';
  summary: string;
  beforeText?: string;
  afterText?: string;
  status: 'applied' | 'pending' | 'error';
  timestamp: string;
}

export interface NativeSubagentTrace {
  id: string;
  name: string;
  description: string;
  status: 'running' | 'completed';
  startedAt: string;
}

export interface PermissionPromptRequest {
  requestId: string;
  toolName: string;
  description: string;
  commandOrPath: string;
  resolved?: 'allowed' | 'denied';
}

export interface ChatCodeBlock {
  language: string;
  filePath?: string;
  code: string;
}

export interface ChatAttachmentMeta {
  name: string;
  size: number;
  mimeType: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  timestamp: string;
  content: string;
  isError?: boolean;
  retryPrompt?: string;
  attachments?: ChatAttachmentMeta[];
  codeBlock?: ChatCodeBlock;
  toolTrace?: ToolTraceItem[];
  fileChanges?: FileChangeRecord[];
  nativeSubagents?: NativeSubagentTrace[];
}

export interface ConversationSession {
  id: string;
  title: string;
  projectId: string;
  claudeSessionId: string | null;
  requestedAgentName?: string | null;
  createdAt: string;
  updatedAt: string;
  messages: ChatMessage[];
  toolTrace: ToolTraceItem[];
  fileChanges: FileChangeRecord[];
  nativeSubagents: NativeSubagentTrace[];
  currentStage: string;
  activeFile: string | null;
  runtimeStatus: ClaudeRuntimeStatus;
  pendingPermission: PermissionPromptRequest | null;
}

export interface CustomAgentProfile {
  id: string;
  name: string;
  description: string;
  instructions: string;
  tools: string[];
  disallowedTools: string[];
  model?: string;
  permissionMode?: PermissionMode;
  maxTurns?: number;
  scope: 'project' | 'user';
  enabled: boolean;
  filePath?: string;
  source: 'native-disk' | 'local-preset';
}

export interface PopupAnchorRect {
  top: number;
  left: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
}

export type RightInspectorTarget =
  | null
  | { kind: 'file'; data: FileChangeRecord; conversationId: string }
  | { kind: 'tool'; data: ToolTraceItem; conversationId: string }
  | { kind: 'session'; conversationId: string }
  | { kind: 'agent'; agentId: string };

export interface OnlineSkillResult {
  id: string;
  name: string;
  slug: string;
  author: string;
  description: string;
  sourceName: string;
  sourceUrl: string;
  rawSkillUrl: string;
  repoFullName: string;
  skillPath: string;
  version: string;
  compatibility: string;
}

export interface LocalSkillItem {
  id: string;
  slug: string;
  name: string;
  description: string;
  scope: 'project' | 'user';
  enabled: boolean;
  valid: boolean;
  path: string;
  preview: string;
}

export interface OnlinePluginResult {
  id: string;
  name: string;
  pluginRef: string;
  author: string;
  category: 'Official' | 'Community';
  description: string;
  sourceName: string;
  sourceUrl: string;
  docsUrl: string;
  version: string;
  compatibility: string;
  dependencies: string[];
  marketplaceRequired?: string;
  installCommand: string;
}

export interface LocalPluginItem {
  id: string;
  name: string;
  version: string;
  enabled: boolean;
  source: string;
  status: 'active' | 'installed' | 'incompatible' | 'failed' | 'needs-config';
}

export interface OnlineMcpResult {
  id: string;
  name: string;
  title: string;
  description: string;
  version: string;
  transport: 'http' | 'stdio' | 'sse';
  remoteUrl: string;
  suggestedCommand: string;
  suggestedArgs: string[];
  requiredEnvVars: string[];
  repositoryUrl: string;
  docsUrl: string;
  sourceName: string;
  compatibility: string;
}

export interface LocalMcpServerItem {
  name: string;
  enabled: boolean;
  transport: 'http' | 'stdio' | 'sse';
  url?: string;
  command?: string;
  args: string[];
  envKeys: string[];
  source: string;
  lastTest?: McpTestResult;
}

export interface McpTestResult {
  connected: boolean;
  transport?: string;
  tools: Array<{ name: string; description: string }>;
  error?: string;
  testedAt: string;
}

export interface StudioSettings {
  localBridgeUrl: string;
  bridgeToken: string;
  freeLlmApiUrl: string;
  freeLlmApiKey: string;
  freeLlmAppPath: string;
  primaryModel: string;
  permissionPolicy: PermissionMode;
  effortLevel: EffortLevel;
  bareMode: boolean;
  customWorkspacePath: string;
  permissionRules: PermissionRuleSet;
  claudeMdMemory: string;
}

// =========================================================================
// Native Claude Code CLI Model Synchronization
// =========================================================================
export interface DiscoveredCliModel {
  id: string;
  label: string;
  source:
    | 'cli-runtime'
    | 'env-anthropic-model'
    | 'project-settings-local'
    | 'project-settings'
    | 'user-settings'
    | 'managed-settings'
    | 'agent-profile'
    | 'freellmapi-gateway';
  verified: boolean;
}

export interface CliModelDiscoveryState {
  activeModel: string | null;
  activeModelSource: string | null;
  activeModelVerified: boolean;
  runtimeObservedModel: string | null;
  verifiedModels: DiscoveredCliModel[];
  catalogReadable: boolean;
  limitationReason: string | null;
  effortLevelEnv: string | null;
  ultraCodeActive: boolean;
  lastSyncedAt: string | null;
  syncing: boolean;
}

// =========================================================================
// FreeLLMAPI Desktop App & Gateway Live Status
// =========================================================================
export interface FreeLlmGatewayStatus {
  gatewayConnected: boolean;
  endpoint: string;
  httpStatus: number | null;
  protocolValid: boolean;
  detectedAppPath: string | null;
  platform: string | null;
  lastCheckedAt: string | null;
  launching: boolean;
  error: string | null;
}

// =========================================================================
// Agent Map Node Graph Editor & Shared .claude/agent-map.json Schema
// =========================================================================
export type GraphNodeKind = 'session' | 'subagent' | 'agent';

export interface GraphNodeLayout {
  nodeId: string;
  kind: GraphNodeKind;
  refId: string;
  x: number;
  y: number;
  width: number;
  height: number;
  hidden?: boolean;
  label?: string;
}

export type WorkflowConnectionType = 'dependency' | 'handoff' | 'workflow';

export interface WorkflowConnection {
  id: string;
  sourceNodeId: string;
  targetNodeId: string;
  type?: WorkflowConnectionType;
  label: string;
  createdBy: 'user' | 'claude-code';
  createdAt: string;
}

export interface AgentMapViewport {
  x: number;
  y: number;
  zoom: number;
}

export interface SessionWorkspaceMap {
  attachedAgentIds: string[];
  nodes: Record<string, GraphNodeLayout>;
  connections: WorkflowConnection[];
  viewport?: AgentMapViewport;
}

export interface AgentMapDocument {
  schemaVersion: 1;
  version: number;
  updatedAt: string;
  updatedBy: 'ui' | 'claude-code' | 'init';
  viewport?: AgentMapViewport;
  overviewViewport?: AgentMapViewport;
  nodes: Record<string, GraphNodeLayout>;
  connections: WorkflowConnection[];
  workspaces?: Record<string, SessionWorkspaceMap>;
}

export interface ClipboardAgentBundle {
  bundleType: 'apl-cc-agent-bundle';
  schemaVersion: 1;
  copiedAt: string;
  agents: Array<{
    name: string;
    description: string;
    instructions: string;
    tools: string[];
    disallowedTools: string[];
    model?: string;
    permissionMode?: PermissionMode;
    maxTurns?: number;
    scope: 'project' | 'user';
    enabled: boolean;
    sourceNodeId?: string;
    layoutOffset?: { dx: number; dy: number };
  }>;
  connections: Array<{
    sourceName: string;
    targetName: string;
    type?: WorkflowConnectionType;
    label: string;
  }>;
}
