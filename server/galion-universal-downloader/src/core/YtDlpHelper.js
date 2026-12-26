/**
 * Shared yt-dlp runner and metadata helpers.
 * Used by YouTube, Instagram, and TikTok fallback downloads.
 */

import { spawn } from 'child_process';
import fs from 'fs-extra';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const YTDLP_FILE_MARKER = '__GALION_FILE__';

const resolvedBinaryCache = new Map();

const FFMPEG_FLAGS = [
  '-x',
  '--extract-audio',
  '--audio-format',
  '--audio-quality',
  '--merge-output-format',
  '--remux-video',
  '--recode-video',
  '--postprocessor-args',
  '--embed-thumbnail',
  '--embed-subs',
  '--embed-metadata',
];

function isExecutableFile(filePath) {
  try {
    const stat = fs.statSync(filePath);
    if (!stat.isFile() || stat.size === 0) return false;
    fs.accessSync(filePath, fs.constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

function findBundledBinary(fileName) {
  if (process.platform !== 'linux') return null;
  const candidates = [];
  if (process.env.GALION_BIN_DIR) {
    candidates.push(path.join(process.env.GALION_BIN_DIR, fileName));
  }
  let current = __dirname;
  for (let depth = 0; depth < 8; depth += 1) {
    candidates.push(path.join(current, 'bin', fileName));
    const parent = path.dirname(current);
    if (parent === current) break;
    current = parent;
  }
  candidates.push(path.join(process.cwd(), 'bin', fileName));

  for (const candidate of candidates) {
    try {
      if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) return candidate;
    } catch {}
  }
  return null;
}

function ensureExecutableBinary(candidate) {
  if (!candidate) return null;
  if (isExecutableFile(candidate)) return candidate;

  const cached = resolvedBinaryCache.get(candidate);
  if (cached && isExecutableFile(cached)) return cached;

  try {
    const targetDir = path.join(os.tmpdir(), 'all-tools', 'bin');
    fs.ensureDirSync(targetDir);
    const target = path.join(targetDir, path.basename(candidate));
    let needsCopy = true;
    try {
      const sourceStat = fs.statSync(candidate);
      if (fs.existsSync(target)) {
        const targetStat = fs.statSync(target);
        if (targetStat.size === sourceStat.size) needsCopy = false;
      }
    } catch {}
    if (needsCopy) {
      fs.copyFileSync(candidate, target);
    }
    fs.chmodSync(target, 0o755);
    if (isExecutableFile(target)) {
      resolvedBinaryCache.set(candidate, target);
      return target;
    }
  } catch (error) {
    console.warn(`[binaries] Gagal menyalin ${path.basename(candidate)} ke direktori sementara: ${error.message}`);
  }
  return null;
}

function resolveBundledBinary(fileName) {
  const bundled = findBundledBinary(fileName);
  if (!bundled) return null;
  return ensureExecutableBinary(bundled);
}

export function resolveYtDlpPath(customPath) {
  if (customPath) return customPath;
  if (process.env.YTDLP_PATH) return process.env.YTDLP_PATH;
  return resolveBundledBinary('yt-dlp') || 'yt-dlp';
}

export function resolveFfmpegPath(customPath) {
  if (customPath) return customPath;
  if (process.env.FFMPEG_PATH) return process.env.FFMPEG_PATH;
  return resolveBundledBinary('ffmpeg') || 'ffmpeg';
}

function withBundledFfmpeg(args) {
  if (!Array.isArray(args) || args.includes('--ffmpeg-location')) return args;
  const needsFfmpeg = args.some((arg) =>
    FFMPEG_FLAGS.some((flag) => arg === flag || String(arg).startsWith(`${flag}=`))
  );
  if (!needsFfmpeg) return args;
  const ffmpegPath = resolveFfmpegPath();
  if (!ffmpegPath || ffmpegPath === 'ffmpeg') return args;
  return ['--ffmpeg-location', ffmpegPath, ...args];
}

export function runYtDlp(executable, args, options = {}) {
  const { onProgress, timeoutMs = 15 * 60 * 1000 } = options;
  const finalArgs = withBundledFfmpeg(args);

  return new Promise((resolve) => {
    const files = [];
    const errorMessages = [];
    let stdout = '';
    let buffer = '';
    let settled = false;
    let timer = null;

    const finish = (result) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      resolve(result);
    };

    const handleLine = (line) => {
      const text = String(line).trim();
      if (!text) return;

      const markerIndex = text.lastIndexOf(YTDLP_FILE_MARKER);
      if (markerIndex !== -1) {
        const filePath = text.slice(markerIndex + YTDLP_FILE_MARKER.length).trim();
        if (filePath) files.push(filePath);
        return;
      }

      if (!onProgress) return;

      if (text.startsWith('[Merger]')) {
        onProgress({ status: 'Menggabungkan video dan audio...', progress: 95 });
      } else if (text.startsWith('[ExtractAudio]') || text.startsWith('[ExtractAudio]')) {
        onProgress({ status: 'Memproses audio...', progress: 95 });
      } else if (text.includes('[download] Destination:')) {
        onProgress({ status: 'Mengunduh file...', progress: 60 });
      }

      const progressMatch = text.match(/(\d+(?:\.\d+)?)%/);
      if (progressMatch) {
        const progress = parseFloat(progressMatch[1]);
        const speedMatch = text.match(/(\d+(?:\.\d+)?\s*[KMG]i?B\/s)/i);
        const etaMatch = text.match(/ETA\s+(\d+:\d+(?::\d+)?)/);
        onProgress({
          progress,
          status: 'Mengunduh...',
          speed: speedMatch ? speedMatch[1] : null,
          eta: etaMatch ? etaMatch[1] : null,
        });
      }
    };

    let child;
    try {
      child = spawn(executable, finalArgs, { windowsHide: true });
    } catch (error) {
      finish({ code: -1, files, errorMessages: [error.message], spawnError: error, stdout });
      return;
    }

    child.stdout.on('data', (chunk) => {
      const text = chunk.toString();
      stdout += text;
      buffer += text;
      const parts = buffer.split(/\r\n|\n|\r/);
      buffer = parts.pop() || '';
      for (const part of parts) handleLine(part);
    });

    child.stderr.on('data', (chunk) => {
      const text = chunk.toString();
      for (const line of text.split(/\r\n|\n|\r/)) {
        const trimmed = line.trim();
        if (trimmed && !trimmed.startsWith('WARNING:')) {
          errorMessages.push(trimmed);
        }
      }
    });

    if (timeoutMs > 0) {
      timer = setTimeout(() => {
        errorMessages.push('Waktu download habis');
        try {
          child.kill('SIGKILL');
        } catch {}
        finish({ code: -1, files, errorMessages, timedOut: true, stdout });
      }, timeoutMs);
      if (typeof timer.unref === 'function') timer.unref();
    }

    child.on('error', (error) => {
      errorMessages.push(error.message);
      finish({ code: -1, files, errorMessages, spawnError: error, stdout });
    });

    child.on('close', (code) => {
      if (buffer.trim()) handleLine(buffer);
      finish({ code, files, errorMessages, stdout });
    });
  });
}

export function formatYtDlpError(run, fallback = 'Download gagal') {
  const messages = run?.errorMessages || [];
  if (run?.timedOut) {
    return 'Waktu download habis. Coba lagi atau pilih kualitas yang lebih rendah.';
  }
  if (run?.spawnError?.code === 'ENOENT' || messages.some((line) => /ENOENT/i.test(line))) {
    return 'yt-dlp tidak ditemukan. Pastikan yt-dlp sudah terpasang dan masuk ke PATH.';
  }

  const relevant = messages.filter((line) =>
    /ERROR:|error|failed|fail|unavailable|private|login|rate.?limit|cookies|unsupported|not found|sign in|http error|not available/i.test(line)
  );
  const raw = (relevant.length ? relevant[relevant.length - 1] : messages[messages.length - 1]) || fallback;
  const message = raw
    .replace(/^ERROR:\s*/i, '')
    .replace(/^\[[^\]]+\]\s*/, '')
    .trim();

  if (/private video|video is private|has been removed|has been deleted|does not exist|members-only|join this channel/i.test(message)) {
    return 'Konten tidak tersedia, bersifat privat, atau sudah dihapus.';
  }
  if (/age.?restricted|confirm your age|age verification/i.test(message)) {
    return 'Konten dibatasi usia dan tidak dapat diunduh tanpa login.';
  }
  if (/unsupported url/i.test(message)) {
    return 'URL tidak didukung oleh platform downloader.';
  }
  if (/sign in to confirm|not a bot|login required|requires authentication|use --cookies|po.?token/i.test(message)) {
    return 'Platform sedang membatasi akses sementara. Coba lagi beberapa saat lagi.';
  }
  if (/http error 429|too many requests|rate.?limit/i.test(message)) {
    return 'Terlalu banyak permintaan ke platform. Tunggu sebentar lalu coba lagi.';
  }
  if (/requested format is not available|no video formats found/i.test(message)) {
    return 'Format yang dipilih tidak tersedia. Coba pilih format lain.';
  }
  if (/unavailable|not available/i.test(message)) {
    return 'Konten tidak tersedia, bersifat privat, atau sudah dihapus.';
  }
  if (/http error 403|forbidden/i.test(message)) {
    return 'Akses ke konten ditolak oleh platform. Coba lagi beberapa saat lagi.';
  }
  if (/unable to download|timed out|timeout|connection|network|name resolution|econn|socket|tls|ssl|proxy/i.test(message)) {
    return 'Koneksi ke platform sedang bermasalah. Coba lagi beberapa saat lagi.';
  }

  return fallback;
}

export function getMediaType(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  if (['.jpg', '.jpeg', '.png', '.webp', '.gif', '.bmp', '.avif'].includes(ext)) return 'image';
  if (['.mp3', '.m4a', '.aac', '.wav', '.ogg', '.opus', '.flac'].includes(ext)) return 'audio';
  if (['.mp4', '.webm', '.mkv', '.mov', '.m4v', '.flv', '.3gp'].includes(ext)) return 'video';
  return 'file';
}

export async function readInfoJsonForFile(mediaPath) {
  const ext = path.extname(mediaPath);
  const base = ext ? mediaPath.slice(0, -ext.length) : mediaPath;
  const infoPath = `${base}.info.json`;
  if (!(await fs.pathExists(infoPath))) return null;
  try {
    return await fs.readJson(infoPath);
  } catch {
    return null;
  }
}

export async function findSidecarFile(mediaPath, extensions = ['jpg', 'jpeg', 'png', 'webp']) {
  const ext = path.extname(mediaPath);
  const base = ext ? mediaPath.slice(0, -ext.length) : mediaPath;
  for (const candidateExt of extensions) {
    const candidate = `${base}.${candidateExt}`;
    if (candidate === mediaPath) continue;
    if (await fs.pathExists(candidate)) return candidate;
  }
  return null;
}

export function buildMetadataFromInfo(info = {}, fallback = {}) {
  const uploader = info.uploader || info.channel || info.creator || '';
  const uniqueId = String(info.channel || info.uploader_id || info.uploader || fallback.author?.unique_id || '')
    .replace(/^@/, '');
  return {
    title: info.title || info.fulltitle || fallback.title || info.description || '',
    description: info.description || fallback.description || '',
    duration: Number(info.duration) || Number(fallback.duration) || 0,
    author: {
      id: info.channel_id || info.uploader_id || fallback.author?.id || '',
      unique_id: uniqueId,
      nickname: uploader || fallback.author?.nickname || '',
      avatar: fallback.author?.avatar || null,
    },
    statistics: {
      plays: info.view_count ?? fallback.statistics?.plays ?? 0,
      likes: info.like_count ?? fallback.statistics?.likes ?? 0,
      comments: info.comment_count ?? fallback.statistics?.comments ?? 0,
      shares: info.repost_count ?? fallback.statistics?.shares ?? 0,
    },
    music: fallback.music || null,
    uploadDate: info.upload_date || null,
    thumbnail: info.thumbnail || null,
    url: info.webpage_url || fallback.url || '',
    downloadedAt: new Date().toISOString(),
  };
}
