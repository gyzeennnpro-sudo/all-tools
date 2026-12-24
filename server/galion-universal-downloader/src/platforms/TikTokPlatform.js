/**
 * TikTok Platform - Download from TikTok
 * Uses open-source APIs and methods
 * Supports: Videos, Profiles, Sounds, Slideshows
 */

import fs from 'fs-extra';
import path from 'path';
import https from 'https';
import http from 'http';
import {
  YTDLP_FILE_MARKER,
  buildMetadataFromInfo,
  findSidecarFile,
  formatYtDlpError,
  getMediaType,
  readInfoJsonForFile,
  resolveYtDlpPath,
  runYtDlp,
} from '../core/YtDlpHelper.js';

// TikTok URL patterns
const TIKTOK_PATTERNS = {
  video: /tiktok\.com\/@([^\/]+)\/video\/(\d+)/,
  photo: /tiktok\.com\/@([^\/]+)\/photo\/(\d+)/,
  shortVideo: /vm\.tiktok\.com\/([A-Za-z0-9]+)/,
  profile: /tiktok\.com\/@([^\/\?]+)/,
  sound: /tiktok\.com\/music\/([^\/\?]+)/,
  tag: /tiktok\.com\/tag\/([^\/\?]+)/
};

// Open-source TikTok API endpoints
const API_ENDPOINTS = {
  tikwm: 'https://www.tikwm.com/api/',
  snaptik: 'https://snaptik.app/abc',
  ssstik: 'https://ssstik.io/abc',
  ttsave: 'https://ttsave.app/download',
  musicaldown: 'https://musicaldown.com/download'
};

function resolveMediaUrl(value) {
  if (!value || typeof value !== 'string') return null;
  if (value.startsWith('//')) return `https:${value}`;
  if (value.startsWith('/')) return `https://www.tikwm.com${value}`;
  return value;
}

export class TikTokPlatform {
  constructor(options = {}) {
    this.name = 'TikTok';
    this.id = 'tiktok';
    this.icon = '🎵';
    this.description = 'Videos, Photos, Slideshows';
    this.supportedTypes = ['video', 'photo', 'slideshow'];
    this.requiresAuth = false;
    this.apiKey = null;
    this.ytdlpPath = resolveYtDlpPath(options.ytdlpPath);
  }

  setApiKey(key) {
    this.apiKey = key;
  }

  matches(url) {
    return url.includes('tiktok.com') || url.includes('vm.tiktok.com');
  }

  parseUrl(url) {
    for (const [type, pattern] of Object.entries(TIKTOK_PATTERNS)) {
      const match = url.match(pattern);
      if (match) {
        return {
          platformId: this.id,
          platform: this.name,
          url,
          contentType: type,
          username: match[1],
          videoId: match[2] || null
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

  async download(url, options = {}) {
    const parsed = this.parseUrl(url);
    const { onProgress = () => {} } = options;

    onProgress({ status: `Detected ${parsed.contentType} content`, progress: 10 });

    try {
      // Try TikWM API first (most reliable)
      return await this.downloadWithTikWM(url, parsed, options);
    } catch (tikwmError) {
      console.error('TikWM download failed:', tikwmError.message);
      onProgress({ status: 'Mencoba yt-dlp...', progress: 25 });

      try {
        return await this.downloadWithYtDlp(url, parsed, options);
      } catch (ytdlpError) {
        return this.downloadWithFallback(url, parsed, {
          ...options,
          error: ytdlpError.message || tikwmError.message,
        });
      }
    }
  }

  async downloadWithTikWM(url, parsed, options = {}) {
    const { onProgress = () => {}, downloadDir } = options;
    const destDir = path.join(downloadDir || process.cwd(), 'downloads', 'tiktok');

    onProgress({ status: 'Fetching video info via TikWM...', progress: 20 });

    const apiUrl = `${API_ENDPOINTS.tikwm}?url=${encodeURIComponent(url)}`;
    const response = await this.httpGet(apiUrl);
    let data;

    try {
      data = JSON.parse(response);
    } catch (e) {
      throw new Error('Invalid API response');
    }

    if (data.code !== 0 || !data.data) {
      throw new Error(data.msg || 'Failed to fetch video info');
    }

    const videoData = data.data;

    // Create output directory
    const username = videoData.author?.unique_id || parsed.username || 'unknown';
    const videoId = videoData.id || parsed.videoId || Date.now().toString();
    const outputDir = path.join(destDir, username, videoId);
    await fs.ensureDir(outputDir);

    onProgress({ status: 'Downloading video...', progress: 40 });

    const files = [];
    const downloadOptional = async (remoteUrl, filename, type) => {
      const resolvedUrl = resolveMediaUrl(remoteUrl);
      if (!resolvedUrl) return;
      try {
        const destPath = path.join(outputDir, filename);
        await this.downloadFile(resolvedUrl, destPath);
        const stat = await fs.stat(destPath);
        files.push({ path: destPath, type, size: stat.size });
      } catch (error) {
        console.error(`TikTok file failed (${type}): ${error.message}`);
      }
    };

    // Download video without watermark
    if (videoData.play) {
      await downloadOptional(videoData.play, `${videoId}_nowm.mp4`, 'video_no_watermark');
    }

    // Download video with watermark (backup)
    if (videoData.wmplay) {
      await downloadOptional(videoData.wmplay, `${videoId}_wm.mp4`, 'video_watermark');
    }

    // Download audio
    if (videoData.music) {
      await downloadOptional(videoData.music, `${videoId}_audio.mp3`, 'audio');
    }

    // Download cover
    if (videoData.cover) {
      const coverPath = path.join(outputDir, `${videoId}_cover.jpg`);
      const resolvedCover = resolveMediaUrl(videoData.cover);
      try {
        await this.downloadFile(resolvedCover, coverPath);
        const stat = await fs.stat(coverPath);
        files.push({ path: coverPath, type: 'cover', size: stat.size });
      } catch (error) {
        console.error(`TikTok cover failed: ${error.message}`);
      }
    }

    // Download static images for TikTok photo/slideshow posts.
    if (Array.isArray(videoData.images)) {
      for (let index = 0; index < videoData.images.length; index++) {
        if (!videoData.images[index]) continue;
        await downloadOptional(
          videoData.images[index],
          `${videoId}_image_${index + 1}.jpg`,
          `image_${index + 1}`
        );
      }
    }

    if (files.length === 0) {
      throw new Error('TikTok tidak mengembalikan file yang bisa diunduh');
    }

    onProgress({ status: 'Saving metadata...', progress: 80 });

    // Save metadata
    const metadata = {
      url,
      id: videoData.id,
      title: videoData.title,
      author: videoData.author,
      duration: videoData.duration,
      createTime: videoData.create_time,
      thumbnail: resolveMediaUrl(videoData.cover) || null,
      statistics: {
        plays: videoData.play_count,
        likes: videoData.digg_count,
        comments: videoData.comment_count,
        shares: videoData.share_count
      },
      music: {
        title: videoData.music_info?.title,
        author: videoData.music_info?.author
      },
      downloadedAt: new Date().toISOString()
    };

    const metadataPath = path.join(outputDir, 'metadata.json');
    await fs.writeJson(metadataPath, metadata, { spaces: 2 });

    onProgress({ status: 'Complete!', progress: 100 });

    return {
      success: true,
      platform: this.name,
      contentType: parsed.contentType,
      videoId,
      outputDir,
      files,
      metadata,
      metadataPath
    };
  }

  async downloadWithYtDlp(url, parsed, options = {}) {
    const { onProgress = () => {}, downloadDir } = options;
    const destDir = path.join(downloadDir || process.cwd(), 'downloads', 'tiktok');
    const folderKey = parsed.videoId || parsed.username || `tiktok_${Date.now()}`;
    const outputDir = path.join(destDir, parsed.username || 'unknown', folderKey);
    await fs.ensureDir(outputDir);

    const args = [
      '--no-warnings',
      '--newline',
      '--progress',
      '-o', path.join(outputDir, '%(id)s_%(autonumber)s.%(ext)s'),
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

    const beforeFiles = new Set(await fs.readdir(outputDir));
    const run = await runYtDlp(this.ytdlpPath, args, {
      onProgress: (progress) => {
        onProgress({
          status: progress.status || 'Mengunduh video...',
          progress: 30 + (progress.progress || 0) * 55,
          speed: progress.speed,
          eta: progress.eta,
        });
      },
    });

    if (run.code !== 0) {
      throw new Error(formatYtDlpError(run, 'Gagal mengunduh video TikTok'));
    }

    const mediaPaths = [];
    const seen = new Set();
    const addMedia = (filePath) => {
      const absolute = path.resolve(filePath);
      if (seen.has(absolute)) return;
      const kind = getMediaType(absolute);
      if (!['video', 'image', 'audio'].includes(kind)) return;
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
      const afterFiles = await fs.readdir(outputDir);
      for (const name of afterFiles) {
        if (beforeFiles.has(name)) continue;
        addMedia(path.join(outputDir, name));
      }
    }

    if (mediaPaths.length === 0) {
      throw new Error('Tidak ada file TikTok yang berhasil diunduh.');
    }

    const info = await readInfoJsonForFile(mediaPaths[0]);
    const metadata = info
      ? buildMetadataFromInfo(info, { url })
      : {
          title: path.basename(mediaPaths[0], path.extname(mediaPaths[0])),
          url,
          downloadedAt: new Date().toISOString(),
        };
    if (info) {
      metadata.id = info.id || parsed.videoId || folderKey;
      metadata.caption = info.description || info.title || '';
      metadata.createTime = info.timestamp || null;
      metadata.author = {
        ...metadata.author,
        id: info.uploader_id || metadata.author?.id || '',
        unique_id: (info.uploader || metadata.author?.unique_id || '').replace(/^@/, ''),
        nickname: info.channel || info.creator || info.uploader || metadata.author?.nickname || '',
      };
      if (info.thumbnail) metadata.thumbnail = info.thumbnail;
      if (info.track || info.artist) {
        metadata.music = { title: info.track || null, author: info.artist || null };
      }
    }

    const files = [];
    let imageIndex = 0;
    const addedCovers = new Set();
    for (const mediaPath of mediaPaths) {
      const stat = await fs.stat(mediaPath);
      const kind = getMediaType(mediaPath);
      let type;
      if (kind === 'image') {
        imageIndex += 1;
        type = `image_${imageIndex}`;
      } else if (kind === 'audio') {
        type = 'audio';
      } else {
        type = 'video_no_watermark';
      }
      files.push({ path: mediaPath, type, size: stat.size });

      const thumbnailPath = await findSidecarFile(mediaPath);
      if (thumbnailPath && !addedCovers.has(thumbnailPath)) {
        addedCovers.add(thumbnailPath);
        const thumbStat = await fs.stat(thumbnailPath);
        files.push({ path: thumbnailPath, type: 'cover', size: thumbStat.size });
      }
    }

    const metadataPath = path.join(outputDir, 'metadata.json');
    await fs.writeJson(metadataPath, metadata, { spaces: 2 });

    onProgress({ status: 'Selesai', progress: 100 });

    return {
      success: true,
      platform: this.name,
      contentType: parsed.contentType,
      videoId: info?.id || parsed.videoId || folderKey,
      outputDir,
      files,
      metadata,
      metadataPath,
    };
  }

  async downloadWithFallback(url, parsed, options = {}) {
    const { downloadDir, error } = options;
    const destDir = path.join(downloadDir || process.cwd(), 'downloads', 'tiktok');
    const outputDir = path.join(destDir, parsed.username || 'unknown', parsed.videoId || Date.now().toString());
    await fs.ensureDir(outputDir);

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
      error: error || 'Gagal mengunduh video TikTok. Coba lagi beberapa saat lagi.',
    };
  }

  httpGet(url, redirects = 0) {
    return new Promise((resolve, reject) => {
      const client = url.startsWith('https') ? https : http;
      const request = client.get(url, {
        timeout: 15000,
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
          'Accept': 'application/json'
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
          reject(new Error(`TikWM HTTP ${res.statusCode}`));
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

  downloadFile(url, destPath, redirects = 0) {
    return new Promise((resolve, reject) => {
      const client = url.startsWith('https') ? https : http;
      const request = client.get(url, {
        timeout: 120000,
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
          'Referer': 'https://www.tiktok.com/'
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

  async validateApiKey(key) {
    return { valid: true, message: 'TikTok downloads work without API key' };
  }
}

export default TikTokPlatform;
