import React, { useEffect } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Download,
  RefreshCw,
  Settings,
  XCircle,
} from 'lucide-react';
import { useStudio } from '../../context/StudioContext';
import { Modal } from '../ui/Modal';
import { MotionButton } from '../ui/MotionButton';

interface CheckRow {
  id: string;
  label: string;
  status: 'ok' | 'warn' | 'fail';
  detail: string;
}

export const OnboardingDiagnosticsModal: React.FC = () => {
  const {
    language,
    diagnosticsModalOpen,
    setDiagnosticsModalOpen,
    dismissOnboarding,
    diagnosticsReport,
    diagnosticsLoading,
    refreshDiagnostics,
    downloadRedactedLogs,
    bridgeStatus,
    bridgeAuthError,
    claudeCliAvailable,
    claudeCliVersion,
    claudeCliPath,
    claudeCliAuthConfigured,
    settings,
    cliModelState,
    providerCompatibility,
    effectiveWorkspacePath,
    setActiveTab,
    testLocalBridge,
  } = useStudio();

  const isEn = language === 'en';

  useEffect(() => {
    if (diagnosticsModalOpen) {
      void refreshDiagnostics();
    }
  }, [diagnosticsModalOpen, refreshDiagnostics]);

  const cliFound = diagnosticsReport?.cli.available ?? claudeCliAvailable;
  const cliPath = diagnosticsReport?.cli.executablePath ?? claudeCliPath;
  const cliVer = diagnosticsReport?.cli.version ?? claudeCliVersion;
  const cliAuth = diagnosticsReport?.cliAuth.configured ?? claudeCliAuthConfigured;
  const wsValid = diagnosticsReport?.workspace.valid;
  const wsResolved = diagnosticsReport?.workspace.resolved ?? effectiveWorkspacePath;
  const activeModel = diagnosticsReport?.activeModel ?? cliModelState.activeModel ?? settings.primaryModel;
  const ultraActive =
    diagnosticsReport?.ultraCodeActive ??
    (cliModelState.ultraCodeActive || settings.effortLevel === 'max');
  const effortVal = diagnosticsReport?.effortLevel ?? cliModelState.effortLevelEnv ?? settings.effortLevel;

  const rows: CheckRow[] = [
    {
      id: 'bridge',
      label: isEn ? 'Local Bridge Connection' : 'Koneksi Local Bridge',
      status: bridgeStatus === 'connected' ? 'ok' : 'fail',
      detail:
        bridgeStatus === 'connected'
          ? isEn
            ? `Connected (${settings.localBridgeUrl})`
            : `Terhubung (${settings.localBridgeUrl})`
          : isEn
            ? `Disconnected — run Local Bridge on ${settings.localBridgeUrl}`
            : `Terputus — jalankan Local Bridge di ${settings.localBridgeUrl}`,
    },
    {
      id: 'token',
      label: isEn ? 'Bridge Auth Token' : 'Token Autentikasi Bridge',
      status: bridgeAuthError
        ? 'fail'
        : diagnosticsReport?.tokenConfigured || Boolean(settings.bridgeToken)
          ? 'ok'
          : 'warn',
      detail: bridgeAuthError
        ? isEn
          ? 'Token rejected (401). Check Settings.'
          : 'Token ditolak (401). Periksa Pengaturan.'
        : diagnosticsReport?.tokenMask
          ? `${diagnosticsReport.tokenMask} (${isEn ? 'masked' : 'disamarkan'})`
          : isEn
            ? 'Not verified yet'
            : 'Belum diverifikasi',
    },
    {
      id: 'port',
      label: isEn ? 'Endpoint & Loopback Port' : 'Endpoint & Port Loopback',
      status: diagnosticsReport?.port ? 'ok' : 'warn',
      detail: diagnosticsReport
        ? `${diagnosticsReport.host}:${diagnosticsReport.port} · ${diagnosticsReport.platform}/${diagnosticsReport.arch}`
        : settings.localBridgeUrl,
    },
    {
      id: 'cli',
      label: isEn ? 'Native Claude Code CLI' : 'Claude Code CLI Native',
      status: cliFound ? 'ok' : 'fail',
      detail: cliFound
        ? `${cliVer || 'installed'}${cliPath ? ` — ${cliPath}` : ''}`
        : diagnosticsReport?.cli.error ||
          (isEn
            ? 'Not detected. Install Claude Code CLI or set CLAUDE_CLI_PATH.'
            : 'Tidak terdeteksi. Pasang Claude Code CLI atau atur CLAUDE_CLI_PATH.'),
    },
    {
      id: 'auth',
      label: isEn ? 'Claude CLI Authentication' : 'Autentikasi Claude CLI',
      status: cliAuth === true ? 'ok' : cliAuth === false ? 'warn' : 'warn',
      detail:
        cliAuth === true
          ? `${isEn ? 'Configured' : 'Terkonfigurasi'}${
              diagnosticsReport?.cliAuth.method ? ` (${diagnosticsReport.cliAuth.method})` : ''
            }`
          : isEn
            ? 'Not verified. Run "claude" once in terminal to sign in.'
            : 'Belum terverifikasi. Jalankan "claude" sekali di terminal untuk login.',
    },
    {
      id: 'workspace',
      label: isEn ? 'Workspace Directory' : 'Direktori Workspace',
      status: wsValid === true ? 'ok' : wsValid === false ? 'fail' : 'warn',
      detail:
        wsValid === false
          ? diagnosticsReport?.workspace.error || (isEn ? 'Invalid directory' : 'Direktori tidak valid')
          : wsResolved || (isEn ? 'Unverified' : 'Belum diverifikasi'),
    },
    {
      id: 'model',
      label: isEn ? 'Active CLI Model' : 'Model CLI Aktif',
      status: activeModel ? 'ok' : 'warn',
      detail:
        activeModel ||
        (isEn
          ? 'Unverified — CLI default will be used (no fake catalog).'
          : 'Belum diverifikasi — default CLI digunakan (tanpa katalog palsu).'),
    },
    {
      id: 'gateway',
      label: isEn ? 'FreeLLMAPI Gateway (Optional)' : 'Gateway FreeLLMAPI (Opsional)',
      status:
        providerCompatibility === 'compatible'
          ? 'ok'
          : providerCompatibility === 'unconfigured' || providerCompatibility === 'untested'
            ? 'ok'
            : 'warn',
      detail:
        providerCompatibility === 'unconfigured'
          ? isEn
            ? 'Not configured (using direct Claude CLI auth)'
            : 'Tidak dikonfigurasi (memakai autentikasi Claude CLI langsung)'
          : providerCompatibility === 'compatible'
            ? isEn
              ? 'Compatible gateway detected'
              : 'Gateway kompatibel terdeteksi'
            : providerCompatibility,
    },
    {
      id: 'ultracode',
      label: 'UltraCode & Effort Level',
      status: ultraActive ? 'ok' : 'warn',
      detail: `CLAUDE_CODE_EFFORT_LEVEL=${effortVal || 'max'} · UltraCode ${
        ultraActive ? (isEn ? 'Active' : 'Aktif') : isEn ? 'Standby' : 'Nonaktif'
      }`,
    },
  ];

  const handleClose = () => {
    setDiagnosticsModalOpen(false);
  };

  return (
    <Modal
      isOpen={diagnosticsModalOpen}
      onClose={handleClose}
      maxWidthClass="max-w-xl"
      title={
        <span className="inline-flex items-center gap-2">
          <Activity className="w-4 h-4 text-[#20B8A8]" />
          <span>{isEn ? 'Setup & Connection Diagnostics' : 'Panduan Awal & Diagnostik Koneksi'}</span>
        </span>
      }
      subtitle={
        isEn
          ? 'APL-CC-V3 connects to one native Claude Code CLI through Local Bridge. Your ~/.claude config is never overwritten.'
          : 'APL-CC-V3 terhubung ke satu Claude Code CLI native melalui Local Bridge. Konfigurasi ~/.claude tidak pernah ditimpa.'
      }
      footer={
        <div className="w-full flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <MotionButton
              type="button"
              variant="secondary"
              onClick={() => void downloadRedactedLogs()}
            >
              <Download className="w-3.5 h-3.5" />
              <span>{isEn ? 'Export Redacted Logs' : 'Ekspor Log Aman'}</span>
            </MotionButton>
            <MotionButton
              type="button"
              variant="ghost"
              onClick={() => {
                setDiagnosticsModalOpen(false);
                setActiveTab('settings');
              }}
            >
              <Settings className="w-3.5 h-3.5" />
              <span>{isEn ? 'Settings' : 'Pengaturan'}</span>
            </MotionButton>
          </div>
          <div className="flex items-center gap-2">
            <MotionButton
              type="button"
              variant="teal"
              disabled={diagnosticsLoading}
              onClick={async () => {
                await testLocalBridge();
                await refreshDiagnostics();
              }}
            >
              <RefreshCw className={`w-3.5 h-3.5 ${diagnosticsLoading ? 'animate-spin' : ''}`} />
              <span>{isEn ? 'Recheck' : 'Periksa Ulang'}</span>
            </MotionButton>
            <MotionButton type="button" variant="primary" onClick={dismissOnboarding}>
              <span>{isEn ? "Done · Don't show again" : 'Selesai · Jangan tampilkan lagi'}</span>
            </MotionButton>
          </div>
        </div>
      }
    >
      <div className="space-y-2" data-testid="diagnostics-check-list">
        {rows.map((row) => (
          <div
            key={row.id}
            data-check-id={row.id}
            data-check-status={row.status}
            className="rounded-md bg-[#0B0B0D] border border-[#262630] px-3 py-2 flex items-start justify-between gap-3"
          >
            <div className="min-w-0">
              <div className="text-xs font-medium text-[#F2F2F5]">{row.label}</div>
              <div className="text-[11px] font-mono text-[#9C9CA8] break-all mt-0.5">
                {row.detail}
              </div>
            </div>
            <div className="shrink-0 mt-0.5">
              {row.status === 'ok' ? (
                <CheckCircle2 className="w-4 h-4 text-[#20B8A8]" aria-label="OK" />
              ) : row.status === 'warn' ? (
                <AlertTriangle className="w-4 h-4 text-[#FF7A1A]" aria-label="Warning" />
              ) : (
                <XCircle className="w-4 h-4 text-[#F87171]" aria-label="Error" />
              )}
            </div>
          </div>
        ))}
      </div>
    </Modal>
  );
};
