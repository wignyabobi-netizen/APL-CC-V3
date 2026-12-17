import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { app, utilityProcess, type UtilityProcess } from 'electron';
import { APP_ORIGIN } from './protocol';

export interface BridgeInfo {
  url: string;
  managed: boolean;
  running: boolean;
  port: number;
}

export class ManagedBridgeManager {
  private proc: UtilityProcess | null = null;
  private readonly port: number;
  private readonly userDataDir: string;
  private readonly bridgeEntryPath: string;
  private readonly devServerUrl?: string;
  private readonly logDir: string;
  private readonly lockFile: string;
  private token: string;
  private running = false;

  constructor(options: {
    userDataDir: string;
    bridgeEntryPath: string;
    port?: number;
    devServerUrl?: string;
    initialToken?: string | null;
  }) {
    this.userDataDir = options.userDataDir;
    this.bridgeEntryPath = options.bridgeEntryPath;
    this.port = options.port || 47120;
    this.devServerUrl = options.devServerUrl;
    this.logDir = path.join(this.userDataDir, 'logs');
    this.lockFile = path.join(this.userDataDir, 'bridge.lock');
    this.token =
      options.initialToken && options.initialToken.trim().length >= 16
        ? options.initialToken.trim()
        : this.loadOrCreateToken();
  }

  private loadOrCreateToken(): string {
    const tokenFile = path.join(this.userDataDir, 'bridge-token');
    try {
      if (fs.existsSync(tokenFile)) {
        const existing = fs.readFileSync(tokenFile, 'utf8').trim();
        if (existing.length >= 16) return existing;
      }
    } catch {
      // Regenerate below
    }
    const generated = crypto.randomBytes(32).toString('hex');
    try {
      fs.mkdirSync(this.userDataDir, { recursive: true });
      fs.writeFileSync(tokenFile, generated, { encoding: 'utf8', mode: 0o600 });
    } catch {
      // Keep generated token in memory
    }
    return generated;
  }

  getToken(): string {
    return this.token;
  }

  getLogDir(): string {
    return this.logDir;
  }

  getInfo(): BridgeInfo {
    return {
      url: `http://127.0.0.1:${this.port}`,
      managed: true,
      running: this.running && this.proc !== null,
      port: this.port,
    };
  }

  async start(): Promise<{ ok: boolean; error?: string }> {
    if (this.proc && this.running) {
      return { ok: true };
    }
    if (!fs.existsSync(this.bridgeEntryPath)) {
      return { ok: false, error: `Local Bridge entrypoint not found: ${this.bridgeEntryPath}` };
    }

    fs.mkdirSync(this.logDir, { recursive: true });
    const allowedOrigins = [APP_ORIGIN];
    if (this.devServerUrl) {
      try {
        allowedOrigins.push(new URL(this.devServerUrl).origin);
      } catch {
        // Ignore invalid dev URL
      }
    }

    const childEnv: NodeJS.ProcessEnv = {
      ...process.env,
      CLAUDE_BRIDGE_PORT: String(this.port),
      CLAUDE_BRIDGE_TOKEN: this.token,
      CLAUDE_BRIDGE_LOG_DIR: this.logDir,
      CLAUDE_BRIDGE_LOCK_FILE: this.lockFile,
      ALLOWED_ORIGINS: allowedOrigins.join(','),
      CLAUDE_CODE_EFFORT_LEVEL: process.env.CLAUDE_CODE_EFFORT_LEVEL || 'max',
    };

    return new Promise((resolve) => {
      let settled = false;
      const finish = (res: { ok: boolean; error?: string }) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(res);
      };

      const timer = setTimeout(() => {
        void this.probeHealth().then((healthy) => {
          this.running = healthy;
          finish(healthy ? { ok: true } : { ok: false, error: 'Timed out waiting for Local Bridge.' });
        });
      }, 10_000);

      try {
        const child = utilityProcess.fork(this.bridgeEntryPath, [], {
          env: childEnv,
          serviceName: 'APL-CC Local Bridge',
          stdio: 'pipe',
          cwd: path.dirname(this.bridgeEntryPath),
        });
        this.proc = child;

        child.on('message', (msg: unknown) => {
          const data = msg as { type?: string; message?: string };
          if (data?.type === 'bridge:ready') {
            this.running = true;
            finish({ ok: true });
          } else if (data?.type === 'bridge:error') {
            this.running = false;
            finish({ ok: false, error: data.message || 'Local Bridge failed to start.' });
          }
        });

        child.on('exit', () => {
          this.running = false;
          if (this.proc === child) {
            this.proc = null;
          }
          finish({ ok: false, error: 'Local Bridge exited before becoming ready.' });
        });
      } catch (err) {
        this.running = false;
        this.proc = null;
        finish({
          ok: false,
          error: err instanceof Error ? err.message : 'Failed to fork Local Bridge.',
        });
      }
    });
  }

  private async probeHealth(): Promise<boolean> {
    try {
      const res = await fetch(`http://127.0.0.1:${this.port}/health`);
      return res.ok;
    } catch {
      return false;
    }
  }

  async stop(): Promise<void> {
    const child = this.proc;
    this.running = false;
    if (!child) return;

    await new Promise<void>((resolve) => {
      let done = false;
      const complete = () => {
        if (done) return;
        done = true;
        clearTimeout(killTimer);
        if (this.proc === child) this.proc = null;
        resolve();
      };
      child.once('exit', complete);
      try {
        child.postMessage({ type: 'bridge:shutdown' });
      } catch {
        // Fall through to kill
      }
      const killTimer = setTimeout(() => {
        try {
          child.kill();
        } catch {
          // Ignore already exited
        }
        complete();
      }, 3000);
    });
  }

  async restart(): Promise<{ ok: boolean; error?: string }> {
    await this.stop();
    return this.start();
  }
}

export function resolveBridgeEntryPath(): string {
  if (app.isPackaged) {
    return path.join(process.resourcesPath, 'local-bridge', 'bridge.js');
  }
  return path.resolve(app.getAppPath(), 'local-bridge', 'bridge.js');
}
