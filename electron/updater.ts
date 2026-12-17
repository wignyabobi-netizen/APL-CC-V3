export interface UpdateCheckResult {
  ok: boolean;
  currentVersion: string;
  latestVersion?: string;
  updateAvailable?: boolean;
  releaseUrl?: string;
  releaseNotes?: string;
  publishedAt?: string;
  error?: string;
}

export function compareSemver(a: string, b: string): number {
  const parse = (v: string) =>
    String(v || '0')
      .trim()
      .replace(/^v/i, '')
      .split('-')[0]
      .split('.')
      .map((n) => Number.parseInt(n, 10) || 0);
  const pa = parse(a);
  const pb = parse(b);
  const len = Math.max(pa.length, pb.length, 3);
  for (let i = 0; i < len; i += 1) {
    const diff = (pa[i] || 0) - (pb[i] || 0);
    if (diff !== 0) return diff > 0 ? 1 : -1;
  }
  return 0;
}

/**
 * Checks GitHub Releases over HTTPS only when explicitly requested by the user.
 * Never downloads installers silently or modifies the user's Claude Code CLI.
 */
export async function checkGithubReleaseUpdate(options: {
  currentVersion: string;
  repo?: string;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}): Promise<UpdateCheckResult> {
  const currentVersion = options.currentVersion || '3.0.0';
  const repo = options.repo || 'wignyabobi-netizen/APL-CC-V2';
  const timeoutMs = options.timeoutMs ?? 6000;
  const fetchFn = options.fetchImpl ?? fetch;

  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo)) {
    return { ok: false, currentVersion, error: 'Invalid repository slug.' };
  }

  const endpoint = `https://api.github.com/repos/${repo}/releases/latest`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetchFn(endpoint, {
      headers: {
        Accept: 'application/vnd.github+json',
        'User-Agent': `APL-CC-V3/${currentVersion}`,
      },
      signal: controller.signal,
    });
    if (!res.ok) {
      return { ok: false, currentVersion, error: `GitHub API returned HTTP ${res.status}` };
    }
    const data = (await res.json()) as {
      tag_name?: string;
      html_url?: string;
      body?: string;
      published_at?: string;
    };
    const latestVersion = String(data.tag_name || '').trim().replace(/^v/i, '');
    if (!latestVersion) {
      return { ok: false, currentVersion, error: 'Latest release tag missing.' };
    }
    const releaseUrl =
      typeof data.html_url === 'string' && data.html_url.startsWith('https://github.com/')
        ? data.html_url
        : `https://github.com/${repo}/releases`;

    return {
      ok: true,
      currentVersion,
      latestVersion,
      updateAvailable: compareSemver(latestVersion, currentVersion) > 0,
      releaseUrl,
      releaseNotes: typeof data.body === 'string' ? data.body.slice(0, 4000) : '',
      publishedAt: typeof data.published_at === 'string' ? data.published_at : undefined,
    };
  } catch (err) {
    return {
      ok: false,
      currentVersion,
      error: err instanceof Error ? err.message : 'Update check failed.',
    };
  } finally {
    clearTimeout(timer);
  }
}
