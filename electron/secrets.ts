import fs from 'node:fs';
import path from 'node:path';

export type AllowedSecretKey = 'bridgeToken' | 'freeLlmApiKey';

export interface SafeStorageLike {
  isEncryptionAvailable: () => boolean;
  encryptString: (plainText: string) => Buffer;
  decryptString: (encrypted: Buffer) => string;
}

const ALLOWED_KEYS = new Set<string>(['bridgeToken', 'freeLlmApiKey']);

export function isAllowedSecretKey(key: string): key is AllowedSecretKey {
  return ALLOWED_KEYS.has(key);
}

/**
 * OS-encrypted secret store backed by Electron safeStorage.
 * Refuses to fall back to plaintext disk storage when OS encryption is unavailable.
 */
export class DesktopSecretStore {
  private readonly filePath: string;
  private readonly safeStorage: SafeStorageLike;

  constructor(userDataDir: string, safeStorage: SafeStorageLike) {
    this.filePath = path.join(userDataDir, 'secrets.enc.json');
    this.safeStorage = safeStorage;
  }

  isAvailable(): boolean {
    try {
      return Boolean(this.safeStorage && this.safeStorage.isEncryptionAvailable());
    } catch {
      return false;
    }
  }

  private readMap(): Record<string, string> {
    try {
      if (!fs.existsSync(this.filePath)) return {};
      const raw = fs.readFileSync(this.filePath, 'utf8');
      const parsed = JSON.parse(raw) as unknown;
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
      return parsed as Record<string, string>;
    } catch {
      return {};
    }
  }

  private writeMap(map: Record<string, string>): void {
    fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
    const tmpPath = `${this.filePath}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(map, null, 2), { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(tmpPath, this.filePath);
    try {
      fs.chmodSync(this.filePath, 0o600);
    } catch {
      // Ignore chmod on Windows
    }
  }

  async get(key: string): Promise<string | null> {
    if (!isAllowedSecretKey(key)) return null;
    if (!this.isAvailable()) return null;
    const map = this.readMap();
    const encoded = map[key];
    if (typeof encoded !== 'string' || !encoded) return null;
    try {
      return this.safeStorage.decryptString(Buffer.from(encoded, 'base64'));
    } catch {
      return null;
    }
  }

  async set(key: string, value: string): Promise<{ ok: boolean; error?: string }> {
    if (!isAllowedSecretKey(key)) {
      return { ok: false, error: 'Unsupported secret key.' };
    }
    if (!this.isAvailable()) {
      return {
        ok: false,
        error: 'OS-level encryption (safeStorage) is unavailable; refusing plaintext storage.',
      };
    }
    const trimmed = typeof value === 'string' ? value.trim() : '';
    const map = this.readMap();
    if (!trimmed) {
      delete map[key];
    } else {
      const encrypted = this.safeStorage.encryptString(trimmed);
      map[key] = encrypted.toString('base64');
    }
    this.writeMap(map);
    return { ok: true };
  }

  async delete(key: string): Promise<boolean> {
    if (!isAllowedSecretKey(key)) return false;
    const map = this.readMap();
    if (!(key in map)) return true;
    delete map[key];
    this.writeMap(map);
    return true;
  }
}
