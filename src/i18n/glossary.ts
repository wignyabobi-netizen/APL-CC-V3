export type GlossaryCategory =
  | 'navigation'
  | 'agent'
  | 'status'
  | 'action'
  | 'technical'
  | 'layout';

export interface GlossaryEntry {
  term: string;
  category: GlossaryCategory;
  note: string;
  avoid?: string[];
}

/**
 * Glosarium terpusat untuk lokalisasi Bahasa Indonesia di Claude Code Studio.
 * Istilah teknis yang lazim digunakan di aplikasi desktop modern dipertahankan
 * agar UI terasa natural, ringkas, dan tidak terdengar seperti terjemahan kaku.
 */
export const STUDIO_GLOSSARY: readonly GlossaryEntry[] = [
  // Navigasi & halaman
  { term: 'Chat', category: 'navigation', note: 'Halaman dan percakapan utama.', avoid: ['Obrolan'] },
  { term: 'Chat History', category: 'navigation', note: 'Daftar riwayat percakapan di Sidebar.', avoid: ['Riwayat Obrolan'] },
  { term: 'New Chat', category: 'navigation', note: 'Tombol memulai percakapan baru (draft).', avoid: ['Obrolan Baru'] },
  { term: 'Dashboard', category: 'navigation', note: 'Tampilan ringkasan utama.', avoid: ['Papan kendali'] },
  { term: 'Settings', category: 'navigation', note: 'Halaman pengaturan aplikasi.', avoid: ['Pengaturan'] },
  { term: 'Agent Map', category: 'navigation', note: 'Peta visual relasi dan workflow agent.', avoid: ['Peta Agen'] },
  { term: 'Skills', category: 'navigation', note: 'Daftar skill Claude Code.' },
  { term: 'Plugins', category: 'navigation', note: 'Daftar plugin Claude Code.' },
  { term: 'MCP', category: 'navigation', note: 'Model Context Protocol server.' },

  // Agent & workflow
  { term: 'Agent', category: 'agent', note: 'Entitas agent Claude Code.', avoid: ['Agen'] },
  { term: 'Custom Agent', category: 'agent', note: 'Agent kustom berbasis file markdown.', avoid: ['Agen Kustom'] },
  { term: 'Subagent', category: 'agent', note: 'Native subagent Claude Code.', avoid: ['Subagen'] },
  { term: 'Node', category: 'agent', note: 'Elemen pada kanvas Agent Map.', avoid: ['Simpul'] },
  { term: 'Workflow', category: 'agent', note: 'Rancangan alur dependency antar-node.', avoid: ['Alur Kerja'] },
  { term: 'Session', category: 'agent', note: 'Sesi percakapan / Agent Map terisolasi.' },
  { term: 'Orchestrator', category: 'agent', note: 'Main Claude Code sebagai pengatur utama.' },
  { term: 'Preset', category: 'agent', note: 'Template opsional agent atau konfigurasi.', avoid: ['Prasetel'] },

  // Status runtime & koneksi (selalu jujur terhadap kondisi nyata)
  { term: 'Running', category: 'status', note: 'Eksekusi benar-benar sedang berlangsung.' },
  { term: 'Idle', category: 'status', note: 'Tidak ada eksekusi aktif.', avoid: ['Siaga'] },
  { term: 'Connected', category: 'status', note: 'Koneksi benar-benar aktif dan terverifikasi.' },
  { term: 'Disconnected', category: 'status', note: 'Koneksi terputus atau belum tersambung.' },
  { term: 'Offline', category: 'status', note: 'Layanan/bridge tidak dapat dijangkau.', avoid: ['Luring'] },
  { term: 'Online', category: 'status', note: 'Layanan/bridge tersedia.', avoid: ['Daring'] },
  { term: 'Loading...', category: 'status', note: 'Sedang mengambil data atau memproses.' },
  { term: 'Live', category: 'status', note: 'Aliran data waktu nyata (stream).' },
  { term: 'Error', category: 'status', note: 'Kesalahan eksekusi atau validasi.', avoid: ['Galat'] },
  { term: 'Ready', category: 'status', note: 'Siap menerima perintah atau prompt.' },

  // Aksi utama
  { term: 'Refresh', category: 'action', note: 'Memuat ulang data dari sumber.', avoid: ['Segarkan', 'Penyegaran'] },
  { term: 'Save', category: 'action', note: 'Menyimpan perubahan.' },
  { term: 'Delete', category: 'action', note: 'Menghapus item secara permanen.' },
  { term: 'Copy', category: 'action', note: 'Menyalin ke clipboard.' },
  { term: 'Paste', category: 'action', note: 'Menempelkan dari clipboard.', avoid: ['Tempel', 'Tempelkan'] },
  { term: 'Undo', category: 'action', note: 'Membatalkan perubahan terakhir.', avoid: ['Urungkan'] },
  { term: 'Redo', category: 'action', note: 'Mengulang perubahan yang dibatalkan.' },
  { term: 'Edit', category: 'action', note: 'Mengubah isi atau konfigurasi.', avoid: ['Sunting', 'Penyuntingan'] },
  { term: 'Reset', category: 'action', note: 'Mengembalikan ke nilai default.', avoid: ['Atur Ulang'] },
  { term: 'Uninstall', category: 'action', note: 'Menghapus plugin/skill terpasang.', avoid: ['Copot'] },
  { term: 'Cancel', category: 'action', note: 'Membatalkan aksi aktif.' },

  // Istilah teknis & tata letak
  { term: 'File', category: 'technical', note: 'File di sistem operasi.', avoid: ['Berkas'] },
  { term: 'Link', category: 'technical', note: 'Tautan URL atau koneksi.', avoid: ['Tautan'] },
  { term: 'Path', category: 'technical', note: 'Lokasi direktori atau file.' },
  { term: 'Workspace', category: 'technical', note: 'Direktori kerja proyek.', avoid: ['Ruang Kerja'] },
  { term: 'Tool', category: 'technical', note: 'Perkakas yang dipanggil Claude Code.' },
  { term: 'Cache', category: 'technical', note: 'Penyimpanan sementara lokal.', avoid: ['Tembolok'] },
  { term: 'Handshake', category: 'technical', note: 'Jabat tangan protokol / inisialisasi.', avoid: ['Jabat Tangan'] },
  { term: 'Transport', category: 'technical', note: 'Mekanisme transport MCP (stdio/http/sse).', avoid: ['Transpor'] },
  { term: 'API Key', category: 'technical', note: 'Kunci autentikasi API provider.', avoid: ['Kunci API'] },
  { term: 'Provider', category: 'technical', note: 'Penyedia model AI.', avoid: ['Penyedia'] },
  { term: 'Scope', category: 'technical', note: 'Cakupan konfigurasi (user/project/local).', avoid: ['Cakupan'] },
  { term: 'Shortcut', category: 'technical', note: 'Pintasan keyboard.', avoid: ['Pintasan'] },
  { term: 'Bundle', category: 'technical', note: 'Paket file plugin atau skill.', avoid: ['Bundel'] },
  { term: 'Root JSON', category: 'technical', note: 'Objek JSON tingkat teratas.', avoid: ['Akar JSON'] },
  { term: 'Input', category: 'technical', note: 'Data masukan.', avoid: ['Masukan'] },
  { term: 'Output', category: 'technical', note: 'Data keluaran.', avoid: ['Keluaran'] },
  { term: 'Default', category: 'technical', note: 'Nilai standar awal.', avoid: ['Bawaan'] },
  { term: 'Sidebar', category: 'layout', note: 'Panel navigasi samping.', avoid: ['Bilah samping'] },
  { term: 'Topbar', category: 'layout', note: 'Panel header atas.', avoid: ['Bilah atas'] },
] as const;

export const GLOSSARY_TERMS = {
  chat: 'Chat',
  chatHistory: 'Chat History',
  newChat: 'New Chat',
  dashboard: 'Dashboard',
  settings: 'Settings',
  agentMap: 'Agent Map',
  skills: 'Skills',
  plugins: 'Plugins',
  mcp: 'MCP',
  agent: 'Agent',
  customAgent: 'Custom Agent',
  subagent: 'Subagent',
  node: 'Node',
  workflow: 'Workflow',
  session: 'Session',
  running: 'Running',
  idle: 'Idle',
  connected: 'Connected',
  disconnected: 'Disconnected',
  offline: 'Offline',
  online: 'Online',
  loading: 'Loading...',
  refresh: 'Refresh',
  save: 'Save',
  delete: 'Delete',
  copy: 'Copy',
  paste: 'Paste',
  undo: 'Undo',
  redo: 'Redo',
  edit: 'Edit',
  reset: 'Reset',
  file: 'File',
  link: 'Link',
  workspace: 'Workspace',
  cache: 'Cache',
  handshake: 'Handshake',
  error: 'Error',
  shortcut: 'Shortcut',
  sidebar: 'Sidebar',
  topbar: 'Topbar',
} as const;

/**
 * Daftar istilah terjemahan kaku/berlebihan yang tidak boleh muncul
 * di kamus Bahasa Indonesia (`src/i18n/locales/id.ts`).
 */
export const FORBIDDEN_INDONESIAN_TERMS: readonly string[] = [
  'luring',
  'daring',
  'papan kendali',
  'penyegaran',
  'segarkan',
  'simpul',
  'berkas',
  'tautan',
  'tempelkan',
  'tembolok',
  'sunting',
  'penyuntingan',
  'urungkan',
  'obrolan',
  'peta agen',
  'jabat tangan',
  'bilah samping',
  'bilah atas',
  'prasetel',
  'transpor',
  'kunci api',
  'garis keturunan',
  'galat',
  'ciutkan',
  'bentangkan',
  'siaga',
  'subagen',
  'agen kustom',
  'alur kerja',
  'ruang kerja',
  'pintasan',
  'bundel',
  'akar json',
  'cakupan',
  'penyedia',
  'keluaran',
  'masukan',
  'atur ulang',
  'copot',
] as const;

export function findForbiddenIndonesianTerms(text: string): string[] {
  const hits: string[] = [];
  for (const term of FORBIDDEN_INDONESIAN_TERMS) {
    const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');
    const regex = new RegExp(`\\b${escaped}\\b`, 'i');
    if (regex.test(text)) {
      hits.push(term);
    }
  }
  return hits;
}
