/**
 * Instagram Platform - Download from Instagram
 * Uses open-source APIs and methods
 * Supports: Posts, Reels, Stories, IGTV, Profiles
 */

import fs from 'fs-extra';
import path from 'path';
import https from 'https';
import http from 'http';
import { spawn } from 'child_process';
import {
  YTDLP_FILE_MARKER,
  buildMetadataFromInfo,
  findSidecarFile,
  formatYtDlpError,
  getMediaType,
  resolveFfmpegPath,
  resolveYtDlpPath,
  runYtDlp,
} from '../core/YtDlpHelper.js';

// Instagram URL patterns
const INSTAGRAM_PATTERNS = {
  post: /instagram\.com\/p\/([A-Za-z0-9_-]+)/,
  reel: /instagram\.com\/reel\/([A-Za-z0-9_-]+)/,
  reels: /instagram\.com\/reels\/([A-Za-z0-9_-]+)/,
  story: /instagram\.com\/stories\/([^\/]+)\/(\d+)/,
  igtv: /instagram\.com\/tv\/([A-Za-z0-9_-]+)/,
  profile: /instagram\.com\/([A-Za-z0-9._]+)\/?$/,
  highlight: /instagram\.com\/stories\/highlights\/(\d+)/
};

// Open-source Instagram API endpoints (public proxies)
const API_ENDPOINTS = {
  // These are public APIs that work without authentication
  igram: 'https://api.igram.io/api/convert',
  snapinsta: 'https://snapinsta.app/api/convert',
  saveig: 'https://saveig.app/api/ajaxSearch',
  fastdl: 'https://fastdl.app/api/convert',
  storysaver: 'https://storysaver.net/api',
  // Fallback endpoint for metadata
  datalama: 'https://instagram-data1.p.rapidapi.com'
};

function runFfmpeg(args, timeoutMs = 120000) {
  return new Promise((resolve) => {
    let stderr = '';
    let settled = false;
    let timer = null;
    let child;

    try {
      child = spawn(resolveFfmpegPath(), args, { windowsHide: true });
    } catch (error) {
      resolve({ code: -1, stderr: error.message });
      return;
    }

    const finish = (result) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      resolve(result);
    };

    child.stderr?.on('data', (chunk) => { stderr += chunk.toString(); });

    if (timeoutMs > 0) {
      timer = setTimeout(() => {
        try { child.kill('SIGKILL'); } catch {}
        finish({ code: -1, stderr: 'Waktu konversi MP3 habis' });
      }, timeoutMs);
      if (typeof timer.unref === 'function') timer.unref();
    }

    child.on('error', (error) => finish({ code: -1, stderr: error.message }));
    child.on('close', (code) => finish({ code, stderr }));
  });
}

export class InstagramPlatform {
  constructor(options = {}) {
    this.name = 'Instagram';
    this.id = 'instagram';
    this.icon = '📸';
    this.description = 'Posts, Reels, IGTV';
    this.supportedTypes = ['post', 'reel', 'reels', 'igtv'];
    this.requiresAuth = false;
    this.apiKey = null;
    this.sessionId = null;
    this.ytdlpPath = resolveYtDlpPath(options.ytdlpPath);
  }

  /**
   * Set API key (optional for some methods)
   */
  setApiKey(key) {
    this.apiKey = key;
  }

  /**
   * Set session ID for authenticated requests
   */
  setSessionId(sessionId) {
    this.sessionId = sessionId;
  }

  /**
   * Check if URL matches this platform
   */
  matches(url) {
    return url.includes('instagram.com') || url.includes('instagr.am');
  }

  /**
   * Parse Instagram URL and detect content type
   */
  parseUrl(url) {
    // Normalize URL
    url = url.replace('instagr.am', 'instagram.com');
    
    for (const [type, pattern] of Object.entries(INSTAGRAM_PATTERNS)) {
      const match = url.match(pattern);
      if (match) {
        return {
          platformId: this.id,
          platform: this.name,
          url,
          contentType: type,
          shortcode: match[1],
          secondaryId: match[2] || null
        };
      }
    }

    return {
      platformId: this.id,
      platform: this.name,
      url,
      contentType: 'unknown'
    };
  }

  /**
   * Main download method
   */
  async download(url, options = {}) {
    const parsed = this.parseUrl(url);
    const { onProgress = () => {} } = options;

    onProgress({ status: `Detected ${parsed.contentType} content`, progress: 10 });

    try {
      let result;
      
      switch (parsed.contentType) {
        case 'post':
        case 'reel':
        case 'reels':
        case 'igtv':
          result = await this.downloadMedia(url, parsed, options);
          break;
        case 'story':
          result = await this.downloadStory(url, parsed, options);
          break;
        case 'profile':
          result = await this.downloadProfile(url, parsed, options);
          break;
        case 'highlight':
          result = await this.downloadHighlight(url, parsed, options);
          break;
        default:
          result = await this.downloadMedia(url, parsed, options);
      }

      return result;
    } catch (error) {
      // Fallback: record failure info and report the error clearly
      return this.downloadWithFallback(url, parsed, { ...options, error: error.message });
    }
  }

  /**
   * Download media (post, reel, igtv) using yt-dlp
   */
  async downloadMedia(url, parsed, options = {}) {
    const { onProgress = () => {} } = options;

    onProgress({ status: 'Mengambil media Instagram...', progress: 20 });

    try {
      return await this.downloadWithYtDlp(url, parsed, options);
    } catch (ytdlpError) {
      if (ytdlpError.skipFallback) throw ytdlpError;
      // Legacy public API fallback when yt-dlp fails
      try {
        return await this.downloadViaPublicApis(url, parsed, options);
      } catch {
        throw ytdlpError;
      }
    }
  }

  /**
   * Download media using yt-dlp metadata + direct media download
   */
  async downloadWithYtDlp(url, parsed, options = {}) {
    const { onProgress = () => {}, downloadDir } = options;
    const destDir = path.join(downloadDir || process.cwd(), 'downloads', 'instagram');
    const shortcode = parsed.shortcode || 'media';
    const contentType = parsed.contentType || 'media';
    const outputDir = path.join(destDir, contentType, shortcode);
    if (!options.remoteOnly) await fs.ensureDir(outputDir);

    onProgress({ status: 'Mengambil info media Instagram...', progress: 20 });

    const metaRun = await runYtDlp(this.ytdlpPath, [
      '--no-warnings',
      '--ignore-no-formats-error',
      '--dump-single-json',
      '--skip-download',
      '--no-playlist',
      '--',
      url,
    ], { timeoutMs: 2 * 60 * 1000 });

    if (metaRun.code !== 0 || !metaRun.stdout?.trim()) {
      throw new Error(formatYtDlpError(metaRun, 'Gagal mengambil media Instagram'));
    }

    let info;
    try {
      info = JSON.parse(metaRun.stdout.trim());
    } catch {
      throw new Error('Respons media Instagram tidak valid.');
    }

    const isPlaylist = info._type === 'playlist';
    const entries = isPlaylist ? (info.entries || []).filter(Boolean) : [info];
    if (entries.length === 0) {
      throw new Error('Tidak ada media pada postingan Instagram ini.');
    }

    const hasVideo = (entry) => (entry.formats || []).some(
      (format) => format && format.url && format.vcodec !== 'none',
    );

    if (options.remoteOnly) {
      return await this.downloadRemoteOnly(url, parsed, info, entries, outputDir, onProgress);
    }

    await fs.emptyDir(outputDir);
    onProgress({ status: 'Mengunduh media Instagram...', progress: 35 });

    if (!isPlaylist && hasVideo(info)) {
      return await this.downloadSingleVideo(url, parsed, info, outputDir, onProgress);
    }

    return await this.downloadEntriesDirectly(url, parsed, info, entries, outputDir, onProgress);
  }

  pickRemoteVideoFormat(entry) {
    const formats = (entry?.formats || []).filter(
      (format) => format && format.url && format.ext !== 'm4a' && format.vcodec !== 'none',
    );
    if (formats.length === 0) return null;

    const isDash = (format) => String(format.format_id || '').startsWith('dash-');
    const muxed = formats.filter(
      (format) =>
        format.vcodec &&
        format.vcodec !== 'none' &&
        format.acodec &&
        format.acodec !== 'none',
    );
    const progressive = formats.filter((format) => !isDash(format));
    const candidates = muxed.length ? muxed : progressive.length ? progressive : formats;

    return candidates.slice().sort((a, b) => {
      const mp4Diff = Number(b.ext === 'mp4') - Number(a.ext === 'mp4');
      if (mp4Diff !== 0) return mp4Diff;
      const sizeDiff =
        Number(b.filesize || b.filesize_approx || b.tbr || 0) -
        Number(a.filesize || a.filesize_approx || a.tbr || 0);
      if (sizeDiff !== 0) return sizeDiff;
      return (Number(b.height) || 0) - (Number(a.height) || 0);
    })[0];
  }

  async downloadRemoteOnly(url, parsed, info, entries, outputDir, onProgress) {
    const shortcode = parsed.shortcode || 'media';
    const contentType = parsed.contentType || 'media';
    const files = [];

    const pushVideo = (entry, filenameBase) => {
      const format = this.pickRemoteVideoFormat(entry);
      if (!format?.url) return false;
      const ext = format.ext && format.ext !== 'm4a' ? format.ext : 'mp4';
      const size = Number(format.filesize || format.filesize_approx) || 0;
      files.push({
        path: path.join(outputDir, `${filenameBase}.${ext}`),
        type: 'video',
        ...(size > 0 ? { size } : {}),
        sourceUrl: format.url,
      });
      return true;
    };

    const pushImage = (imageUrl, filenameBase) => {
      if (!imageUrl) return false;
      let ext = 'jpg';
      try {
        const pathname = new URL(imageUrl).pathname.toLowerCase();
        if (pathname.endsWith('.png')) ext = 'png';
        else if (pathname.endsWith('.webp')) ext = 'webp';
      } catch {}
      files.push({
        path: path.join(outputDir, `${filenameBase}.${ext}`),
        type: 'image',
        sourceUrl: imageUrl,
      });
      return true;
    };

    const isSingle = entries.length === 1;
    for (let index = 0; index < entries.length; index += 1) {
      const entry = entries[index];
      if (!entry) continue;
      const number = String(index + 1).padStart(2, '0');
      const filenameBase = isSingle ? shortcode : `${shortcode}_${number}`;

      if (!pushVideo(entry, filenameBase)) {
        const imageUrl =
          entry.thumbnail ||
          entry.thumbnails?.[0]?.url ||
          entry.thumbnails?.[entry.thumbnails.length - 1]?.url;
        pushImage(imageUrl, filenameBase);
      }

      onProgress({
        status: `Menyiapkan ${index + 1}/${entries.length}`,
        progress: 35 + ((index + 1) / entries.length) * 55,
      });
    }

    if (files.length === 0) {
      const error = new Error('Gagal mengambil media Instagram. Coba lagi beberapa saat lagi.');
      error.skipFallback = true;
      throw error;
    }

    const metadata = this.buildInstagramMetadata(info, { url, shortcode, contentType });
    if (!metadata.thumbnail) {
      metadata.thumbnail =
        info.thumbnail ||
        info.thumbnails?.[0]?.url ||
        entries.find((entry) => entry?.thumbnail)?.thumbnail ||
        entries.find((entry) => entry?.thumbnails?.length)?.thumbnails?.[0]?.url ||
        null;
    }

    onProgress({ status: 'Selesai', progress: 100 });

    return {
      success: true,
      platform: this.name,
      contentType,
      shortcode,
      videoId: info.id || shortcode,
      outputDir,
      files,
      metadata,
    };
  }

  async downloadSingleVideo(url, parsed, info, outputDir, onProgress) {
    const shortcode = parsed.shortcode || 'media';
    const contentType = parsed.contentType || 'media';
    const args = [
      '--no-warnings',
      '--no-playlist',
      '--newline',
      '--progress',
      '-o', path.join(outputDir, `${shortcode}_%(autonumber)s.%(ext)s`),
      '--write-info-json',
      '--write-thumbnail',
      '--no-mtime',
      '--print', `after_move:${YTDLP_FILE_MARKER}%(filepath)s`,
      '--retries', '5',
      '--fragment-retries', '5',
      '--socket-timeout', '30',
      '--',
      url,
    ];

    const run = await runYtDlp(this.ytdlpPath, args, {
      onProgress: (progress) => {
        onProgress({
          status: progress.status || 'Mengunduh media...',
          progress: 35 + (progress.progress || 0) * 50,
          speed: progress.speed,
          eta: progress.eta,
        });
      },
    });

    if (run.code !== 0) {
      throw new Error(formatYtDlpError(run, 'Gagal mengunduh media Instagram'));
    }

    const mediaPaths = [];
    const seen = new Set();
    const addMedia = (filePath) => {
      const absolute = path.resolve(filePath);
      if (seen.has(absolute)) return;
      if (!['video', 'audio'].includes(getMediaType(absolute))) return;
      seen.add(absolute);
      mediaPaths.push(absolute);
    };

    for (const reportedPath of run.files) {
      let absolute = path.resolve(reportedPath);
      if (!(await fs.pathExists(absolute))) {
        const fallbackPath = path.join(outputDir, path.basename(reportedPath));
        if (await fs.pathExists(fallbackPath)) absolute = fallbackPath;
      }
      if (await fs.pathExists(absolute)) addMedia(absolute);
    }

    if (mediaPaths.length === 0) {
      const names = await fs.readdir(outputDir);
      for (const name of names) {
        if (/\.(mp4|mov|webm|mkv)$/i.test(name) || /\.(mp3|m4a)$/i.test(name)) {
          addMedia(path.join(outputDir, name));
        }
      }
    }

    if (mediaPaths.length === 0) {
      throw new Error('Tidak ada media yang berhasil diunduh dari Instagram.');
    }

    const videoPath = mediaPaths.find((mediaPath) => getMediaType(mediaPath) === 'video') || mediaPaths[0];
    const stat = await fs.stat(videoPath);
    const files = [{
      path: videoPath,
      type: getMediaType(videoPath) === 'video' ? 'video' : 'audio',
      size: stat.size,
    }];

    if (getMediaType(videoPath) === 'video') {
      const mp3Path = path.join(outputDir, `${shortcode}_audio.mp3`);
      if (await this.extractMp3(videoPath, mp3Path)) {
        const mp3Stat = await fs.stat(mp3Path);
        files.push({ path: mp3Path, type: 'audio', size: mp3Stat.size });
      }
    }

    const thumbnailPath = await findSidecarFile(videoPath);
    if (thumbnailPath) {
      const thumbStat = await fs.stat(thumbnailPath);
      files.push({ path: thumbnailPath, type: 'thumbnail', size: thumbStat.size });
    }

    const metadata = this.buildInstagramMetadata(info, { url, shortcode, contentType });
    if (!metadata.thumbnail) {
      metadata.thumbnail = info.thumbnail || info.thumbnails?.[0]?.url || null;
    }
    const metadataPath = path.join(outputDir, 'metadata.json');
    await fs.writeJson(metadataPath, {
      url,
      ...parsed,
      ...metadata,
      downloadedAt: new Date().toISOString(),
    }, { spaces: 2 });

    onProgress({ status: 'Selesai', progress: 100 });

    return {
      success: true,
      platform: this.name,
      contentType,
      shortcode,
      videoId: info.id || shortcode,
      outputDir,
      files,
      metadata,
      metadataPath,
    };
  }

  async downloadEntriesDirectly(url, parsed, info, entries, outputDir, onProgress) {
    const shortcode = parsed.shortcode || 'media';
    const contentType = parsed.contentType || 'media';
    const mediaFiles = [];
    const audioFiles = [];
    const failures = [];

    for (let index = 0; index < entries.length; index += 1) {
      const entry = entries[index];
      const number = String(index + 1).padStart(2, '0');
      const targetBase = path.join(outputDir, `${shortcode}_${number}`);
      const format = this.pickCarouselVideoFormat(entry);

      try {
        if (format?.url) {
          const saved = await this.downloadRemoteFile(format.url, targetBase, {
            fallbackExt: '.mp4',
            headers: entry.http_headers || {},
          });
          const stat = await fs.stat(saved.path);
          mediaFiles.push({ path: saved.path, type: 'video', size: stat.size });

          const mp3Path = path.join(outputDir, `${shortcode}_${number}.mp3`);
          if (await this.extractMp3(saved.path, mp3Path)) {
            const mp3Stat = await fs.stat(mp3Path);
            audioFiles.push({ path: mp3Path, type: 'audio', size: mp3Stat.size });
          }
        } else {
          const imageUrl = entry.thumbnail
            || entry.thumbnails?.[0]?.url
            || entry.thumbnails?.[entry.thumbnails.length - 1]?.url;
          if (!imageUrl) {
            throw new Error('URL gambar tidak ditemukan');
          }
          const saved = await this.downloadRemoteFile(imageUrl, targetBase, {
            fallbackExt: '.jpg',
          });
          const stat = await fs.stat(saved.path);
          mediaFiles.push({ path: saved.path, type: 'image', size: stat.size });
        }
      } catch (error) {
        failures.push(error);
      }

      onProgress({
        status: `Mengunduh ${index + 1}/${entries.length}`,
        progress: 35 + ((index + 1) / entries.length) * 55,
      });
    }

    if (mediaFiles.length === 0) {
      const error = new Error('Gagal mengunduh media Instagram. Coba lagi beberapa saat lagi.');
      error.skipFallback = true;
      throw error;
    }

    const files = [...mediaFiles, ...audioFiles];
    const metadata = this.buildInstagramMetadata(info, { url, shortcode, contentType });
    if (!metadata.thumbnail) {
      metadata.thumbnail = entries.find((entry) => entry.thumbnail)?.thumbnail
        || entries.find((entry) => entry.thumbnails?.length)?.thumbnails?.[0]?.url
        || null;
    }
    const metadataPath = path.join(outputDir, 'metadata.json');
    await fs.writeJson(metadataPath, {
      url,
      ...parsed,
      ...metadata,
      downloadedAt: new Date().toISOString(),
    }, { spaces: 2 });

    onProgress({ status: 'Selesai', progress: 100 });

    return {
      success: true,
      platform: this.name,
      contentType,
      shortcode,
      videoId: info.id || shortcode,
      outputDir,
      files,
      metadata,
      metadataPath,
      ...(failures.length ? { partial: true } : {}),
    };
  }

  pickCarouselVideoFormat(entry) {
    const formats = (entry?.formats || []).filter((format) => format && format.url);
    if (formats.length === 0) return null;

    const progressive = formats.filter((format) =>
      format.ext !== 'm4a'
      && format.vcodec !== 'none'
      && !String(format.format_id || '').startsWith('dash-'));
    const candidates = progressive.length > 0
      ? progressive
      : formats.filter((format) => format.ext !== 'm4a' && format.vcodec && format.vcodec !== 'none');

    if (candidates.length === 0) return null;

    return candidates.slice().sort((a, b) => {
      const sizeA = Number(a.filesize || a.filesize_approx || 0);
      const sizeB = Number(b.filesize || b.filesize_approx || 0);
      if (sizeB !== sizeA) return sizeB - sizeA;
      return (Number(b.height) || 0) - (Number(a.height) || 0);
    })[0];
  }

  buildInstagramMetadata(info, { url, shortcode, contentType }) {
    const metadata = info
      ? buildMetadataFromInfo(info, { url })
      : {
          title: `Instagram ${contentType} ${shortcode}`,
          url,
          downloadedAt: new Date().toISOString(),
        };

    if (info) {
      metadata.id = info.id || shortcode;
      metadata.shortcode = shortcode;
      metadata.caption = info.description || '';
    }
    if (!metadata.title) {
      metadata.title = `Instagram ${contentType} ${shortcode}`.trim();
    }
    return metadata;
  }

  async extractMp3(videoPath, mp3Path) {
    try {
      await fs.remove(mp3Path);
      const result = await runFfmpeg([
        '-hide_banner',
        '-loglevel', 'error',
        '-y',
        '-i', videoPath,
        '-vn',
        '-acodec', 'libmp3lame',
        '-q:a', '2',
        mp3Path,
      ]);
      if (result.code !== 0) {
        await fs.remove(mp3Path);
        return false;
      }
      const stat = await fs.stat(mp3Path);
      return stat.size > 0;
    } catch {
      return false;
    }
  }

  downloadRemoteFile(url, targetBasePath, options = {}, redirects = 0) {
    const { fallbackExt = '.bin', headers = {} } = options;
    return new Promise((resolve, reject) => {
      let parsedUrl;
      try {
        parsedUrl = new URL(url);
      } catch {
        reject(new Error('URL media Instagram tidak valid'));
        return;
      }

      const client = parsedUrl.protocol === 'https:' ? https : http;
      const request = client.get(url, {
        timeout: 60000,
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
          'Accept': '*/*',
          'Referer': 'https://www.instagram.com/',
          ...headers,
        },
      }, (response) => {
        if ([301, 302, 303, 307, 308].includes(response.statusCode)
          && response.headers.location && redirects < 5) {
          response.resume();
          const nextUrl = new URL(response.headers.location, url).href;
          this.downloadRemoteFile(nextUrl, targetBasePath, options, redirects + 1)
            .then(resolve)
            .catch(reject);
          return;
        }

        if (response.statusCode < 200 || response.statusCode >= 300) {
          response.resume();
          reject(new Error(`HTTP ${response.statusCode}`));
          return;
        }

        const contentType = String(response.headers['content-type'] || '').toLowerCase();
        let ext = '';
        if (contentType.includes('image/jpeg') || contentType.includes('image/jpg')) ext = '.jpg';
        else if (contentType.includes('image/png')) ext = '.png';
        else if (contentType.includes('image/webp')) ext = '.webp';
        else if (contentType.includes('video/mp4')) ext = '.mp4';
        else if (contentType.includes('audio/mpeg')) ext = '.mp3';
        if (!ext) ext = fallbackExt;

        const destPath = `${targetBasePath}${ext}`;
        const file = fs.createWriteStream(destPath);
        response.pipe(file);
        file.on('finish', () => {
          file.close(async () => {
            try {
              const stat = await fs.stat(destPath);
              resolve({ path: destPath, size: stat.size, contentType });
            } catch (error) {
              reject(error);
            }
          });
        });
        file.on('error', (error) => {
          fs.remove(destPath).catch(() => {});
          reject(error);
        });
      });

      request.on('timeout', () => request.destroy(new Error('Request timeout')));
      request.on('error', (error) => reject(error));
    });
  }

  /**
   * Public API fallback (only used if yt-dlp fails)
   */
  async downloadViaPublicApis(url, parsed, options = {}) {
    const { onProgress = () => {}, downloadDir } = options;
    const destDir = path.join(downloadDir || process.cwd(), 'downloads', 'instagram');

    const apis = [
      () => this.fetchFromIgram(url),
      () => this.fetchFromSnapinsta(url),
      () => this.fetchFromSaveig(url),
      () => this.fetchFromFastdl(url),
    ];

    let mediaInfo = null;
    let lastError = null;

    for (const apiFn of apis) {
      try {
        mediaInfo = await apiFn();
        if (mediaInfo && mediaInfo.media && mediaInfo.media.length > 0) break;
      } catch (error) {
        lastError = error;
      }
    }

    if (!mediaInfo || !mediaInfo.media || mediaInfo.media.length === 0) {
      throw new Error(lastError?.message || 'Gagal mengambil media Instagram.');
    }

    const outputDir = path.join(destDir, parsed.contentType || 'media', parsed.shortcode || 'unknown');
    const remoteOnly = Boolean(options.remoteOnly);
    if (!remoteOnly) await fs.ensureDir(outputDir);
    onProgress({ status: `Menemukan ${mediaInfo.media.length} media`, progress: 50 });

    const files = [];
    for (let i = 0; i < mediaInfo.media.length; i++) {
      const item = mediaInfo.media[i];
      const ext = item.type === 'video' ? '.mp4' : '.jpg';
      const filename = `${parsed.shortcode || 'instagram'}_${i + 1}${ext}`;
      const filePath = path.join(outputDir, filename);

      if (remoteOnly) {
        if (item.url) {
          files.push({
            path: filePath,
            type: item.type === 'video' ? 'video' : 'image',
            sourceUrl: item.url,
          });
        }
      } else {
        try {
          await this.downloadFile(item.url, filePath);
          const stat = await fs.stat(filePath);
          files.push({
            path: filePath,
            type: item.type === 'video' ? 'video' : 'image',
            size: stat.size,
          });
        } catch (error) {
          console.error(`Failed to download ${filename}: ${error.message}`);
        }
      }

      onProgress({
        status: remoteOnly ? `Menyiapkan ${i + 1}/${mediaInfo.media.length}` : `Mengunduh ${i + 1}/${mediaInfo.media.length}`,
        progress: 60 + ((i + 1) / mediaInfo.media.length * 35),
      });
    }

    if (files.length === 0) {
      throw new Error('Gagal menyimpan file media Instagram.');
    }

    const metadata = {
      title: `Instagram ${parsed.contentType} ${parsed.shortcode || ''}`.trim(),
      url,
      ...(mediaInfo.metadata || {}),
      ...(remoteOnly && mediaInfo.media.find((item) => item.thumb)?.thumb
        ? { thumbnail: mediaInfo.media.find((item) => item.thumb).thumb }
        : {}),
      downloadedAt: new Date().toISOString(),
    };

    if (remoteOnly) {
      onProgress({ status: 'Selesai', progress: 100 });
      return {
        success: true,
        platform: this.name,
        contentType: parsed.contentType,
        shortcode: parsed.shortcode,
        outputDir,
        files,
        metadata,
      };
    }

    const metadataPath = path.join(outputDir, 'metadata.json');
    await fs.writeJson(metadataPath, {
      url,
      ...parsed,
      ...mediaInfo,
      downloadedAt: new Date().toISOString(),
    }, { spaces: 2 });

    onProgress({ status: 'Selesai', progress: 100 });

    return {
      success: true,
      platform: this.name,
      contentType: parsed.contentType,
      shortcode: parsed.shortcode,
      outputDir,
      files,
      metadata,
      metadataPath,
    };
  }

  /**
   * Download story
   */
  async downloadStory(url, parsed, options = {}) {
    return {
      success: false,
      platform: this.name,
      error: 'Download story Instagram membutuhkan login dan belum didukung.',
    };
  }

  /**
   * Download profile content
   */
  async downloadProfile(url, parsed, options = {}) {
    return {
      success: false,
      platform: this.name,
      error: 'Download profil Instagram belum didukung. Tempel URL post atau reel.',
    };
  }

  /**
   * Download story highlight
   */
  async downloadHighlight(url, parsed, options = {}) {
    return {
      success: false,
      error: 'Highlight downloads require authentication',
    };
  }

  /**
   * Fetch from Igram API
   */
  async fetchFromIgram(url) {
    const response = await this.httpPost(API_ENDPOINTS.igram, {
      url,
      ts: Date.now()
    });

    if (response.url) {
      return {
        media: [{
          url: response.url,
          type: response.url.includes('.mp4') ? 'video' : 'image'
        }]
      };
    }

    return null;
  }

  /**
   * Fetch from Snapinsta API
   */
  async fetchFromSnapinsta(url) {
    const response = await this.httpPost(API_ENDPOINTS.snapinsta, {
      url: url
    });

    if (response && response.data) {
      const media = response.data.map(item => ({
        url: item.url,
        type: item.type || 'image',
        thumb: item.thumbnail
      }));
      return { media };
    }

    return null;
  }

  /**
   * Fetch from Saveig API
   */
  async fetchFromSaveig(url) {
    const response = await this.httpPost(API_ENDPOINTS.saveig, {
      q: url,
      t: 'media',
      lang: 'en'
    });

    if (response && response.data) {
      return { media: response.data };
    }

    return null;
  }

  /**
   * Fetch from Fastdl API
   */
  async fetchFromFastdl(url) {
    const response = await this.httpPost(API_ENDPOINTS.fastdl, {
      url: url
    });

    if (response && response.media) {
      return response;
    }

    return null;
  }

  /**
   * Scrape Instagram page directly (fallback)
   */
  async scrapeInstagramPage(url) {
    try {
      const html = await this.httpGet(url);
      
      // Look for media URLs in the page
      const videoMatches = html.match(/video_url":"([^"]+)"/g) || [];
      const imageMatches = html.match(/display_url":"([^"]+)"/g) || [];

      const media = [];

      for (const match of videoMatches) {
        const urlMatch = match.match(/video_url":"([^"]+)"/);
        if (urlMatch) {
          media.push({
            url: urlMatch[1].replace(/\\u0026/g, '&'),
            type: 'video'
          });
        }
      }

      for (const match of imageMatches) {
        const urlMatch = match.match(/display_url":"([^"]+)"/);
        if (urlMatch) {
          media.push({
            url: urlMatch[1].replace(/\\u0026/g, '&'),
            type: 'image'
          });
        }
      }

      // Also look for shared data JSON
      const sharedDataMatch = html.match(/window\._sharedData\s*=\s*({.+?});<\/script>/);
      if (sharedDataMatch) {
        try {
          const sharedData = JSON.parse(sharedDataMatch[1]);
          // Extract media from shared data...
        } catch (e) {}
      }

      return { media };
    } catch (error) {
      throw new Error(`Failed to scrape Instagram page: ${error.message}`);
    }
  }

  /**
   * Download with fallback methods
   */
  async downloadWithFallback(url, parsed, options = {}) {
    const { downloadDir, error } = options;
    const destDir = path.join(downloadDir || process.cwd(), 'downloads', 'instagram');
    const outputDir = path.join(destDir, parsed.contentType || 'media', parsed.shortcode || 'unknown');
    await fs.ensureDir(outputDir);

    // Save URL for debugging/manual processing
    const infoPath = path.join(outputDir, 'download_info.json');
    await fs.writeJson(infoPath, {
      url,
      ...parsed,
      status: 'failed',
      error: error || 'Download gagal',
      downloadedAt: new Date().toISOString()
    }, { spaces: 2 });

    return {
      success: false,
      platform: this.name,
      outputDir,
      error: error || 'Gagal mengunduh media Instagram. Pastikan URL publik dan coba lagi.',
    };
  }

  /**
   * HTTP GET request
   */
  httpGet(url, redirects = 0) {
    return new Promise((resolve, reject) => {
      const client = url.startsWith('https') ? https : http;
      const request = client.get(url, {
        timeout: 15000,
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
          'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          ...(this.sessionId && { 'Cookie': `sessionid=${this.sessionId}` })
        }
      }, (res) => {
        if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location && redirects < 5) {
          res.resume();
          const nextUrl = new URL(res.headers.location, url).href;
          resolve(this.httpGet(nextUrl, redirects + 1));
          return;
        }
        if (res.statusCode < 200 || res.statusCode >= 300) {
          res.resume();
          reject(new Error(`HTTP ${res.statusCode}`));
          return;
        }
        let data = '';
        res.setEncoding('utf8');
        res.on('data', chunk => data += chunk);
        res.on('end', () => resolve(data));
      });
      request.on('timeout', () => {
        request.destroy(new Error('Request timeout'));
      });
      request.on('error', reject);
    });
  }

  /**
   * HTTP POST request
   */
  httpPost(url, body) {
    return new Promise((resolve, reject) => {
      const urlObj = new URL(url);
      const postData = JSON.stringify(body);

      const options = {
        hostname: urlObj.hostname,
        port: urlObj.port || (urlObj.protocol === 'https:' ? 443 : 80),
        path: urlObj.pathname + urlObj.search,
        method: 'POST',
        timeout: 8000,
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(postData),
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
          'Accept': 'application/json'
        }
      };

      const client = urlObj.protocol === 'https:' ? https : http;

      const req = client.request(options, (res) => {
        let data = '';
        res.setEncoding('utf8');
        res.on('data', chunk => data += chunk);
        res.on('end', () => {
          if (res.statusCode < 200 || res.statusCode >= 300) {
            reject(new Error(`HTTP ${res.statusCode}`));
            return;
          }
          try {
            resolve(JSON.parse(data));
          } catch (e) {
            resolve(data);
          }
        });
      });

      req.on('timeout', () => {
        req.destroy(new Error('Request timeout'));
      });
      req.on('error', reject);
      req.write(postData);
      req.end();
    });
  }

  /**
   * Download file to disk
   */
  downloadFile(url, destPath, redirects = 0) {
    return new Promise((resolve, reject) => {
      const client = url.startsWith('https') ? https : http;
      const request = client.get(url, {
        timeout: 60000,
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
        }
      }, (response) => {
        if ([301, 302, 303, 307, 308].includes(response.statusCode) && response.headers.location && redirects < 5) {
          response.resume();
          const nextUrl = new URL(response.headers.location, url).href;
          this.downloadFile(nextUrl, destPath, redirects + 1).then(resolve).catch(reject);
          return;
        }

        if (response.statusCode < 200 || response.statusCode >= 300) {
          response.resume();
          reject(new Error(`HTTP ${response.statusCode}`));
          return;
        }

        const file = fs.createWriteStream(destPath);
        response.pipe(file);
        file.on('finish', () => {
          file.close();
          resolve(destPath);
        });
        file.on('error', (err) => {
          fs.unlink(destPath, () => {});
          reject(err);
        });
      });

      request.on('timeout', () => {
        request.destroy(new Error('Request timeout'));
      });
      request.on('error', (err) => {
        fs.unlink(destPath, () => {});
        reject(err);
      });
    });
  }

  /**
   * Validate API key
   */
  async validateApiKey(key) {
    // Instagram doesn't have public API keys
    // Session ID validation would be needed
    return {
      valid: true,
      message: 'Instagram uses session authentication. Use setSessionId() instead.'
    };
  }
}

export default InstagramPlatform;
