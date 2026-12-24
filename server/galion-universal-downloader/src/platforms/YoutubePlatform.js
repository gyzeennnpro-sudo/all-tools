/**
 * YouTube Platform Module
 * Download videos, channels, playlists
 * Uses yt-dlp for reliable video downloading
 */

import axios from 'axios';
import fs from 'fs-extra';
import path from 'path';
import { spawn } from 'child_process';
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

export class YoutubePlatform {
  constructor(options = {}) {
    this.name = 'YouTube';
    this.id = 'youtube';
    this.icon = '🎬';
    this.description = 'Videos, Playlists, Channels, Shorts';
    this.supportedTypes = ['video', 'playlist', 'channel', 'shorts'];
    this.requiresAuth = false;
    
    this.apiKey = options.apiKey || null;
    this.timeout = options.timeout || 300000;
    this.ytdlpPath = resolveYtDlpPath(options.ytdlpPath);
  }

  /**
   * Set API key (YouTube Data API)
   */
  setApiKey(apiKey) {
    this.apiKey = apiKey;
  }

  /**
   * Parse URL and determine content type
   */
  async parseUrl(url) {
    const patterns = {
      video: /(?:youtube\.com\/watch\?v=|youtu\.be\/)([a-zA-Z0-9_-]{11})/,
      shorts: /youtube\.com\/shorts\/([a-zA-Z0-9_-]{11})/,
      playlist: /youtube\.com\/playlist\?list=([a-zA-Z0-9_-]+)/,
      channel: /youtube\.com\/(c\/|channel\/|@)([^\/\?]+)/
    };

    for (const [type, pattern] of Object.entries(patterns)) {
      const match = url.match(pattern);
      if (match) {
        return {
          contentType: type,
          id: match[1],
          url: url
        };
      }
    }

    return { contentType: 'unknown', url };
  }

  /**
   * Main download handler
   */
  async download(url, options = {}) {
    const parsed = await this.parseUrl(url);
    
    switch (parsed.contentType) {
      case 'video':
      case 'shorts':
        return this.downloadVideo(url, options);
      case 'playlist':
        return this.downloadPlaylist(url, options);
      case 'channel':
        return this.downloadChannel(parsed.id, options);
      default:
        return this.downloadVideo(url, options);
    }
  }

  /**
   * Download a single video
   */
  async downloadVideo(url, options = {}) {
    const {
      downloadDir,
      onProgress,
      quality = 'best',
      audioOnly = false,
    } = options;

    const videoDir = path.join(downloadDir || process.cwd(), 'downloads', 'youtube');
    await fs.ensureDir(videoDir);

    const heightLimits = { '1080p': 1080, '720p': 720, '480p': 480, '360p': 360 };
    const heightLimit = heightLimits[quality] || (audioOnly ? null : 1080);

    const args = [
      '--no-warnings',
      '--no-playlist',
      '--newline',
      '--progress',
      '-o', path.join(videoDir, '%(title)s.%(ext)s'),
      '--write-info-json',
      '--write-thumbnail',
      '--write-description',
      '--print', `after_move:${YTDLP_FILE_MARKER}%(filepath)s`,
      // Long video support - retry on failures
      '--retries', '10',
      '--fragment-retries', '10',
      '--retry-sleep', '5',
      // Handle slow connections
      '--socket-timeout', '30',
      // Continue partial downloads
      '--continue',
      // Buffer handling for long videos
      '--buffer-size', '16K',
      '--http-chunk-size', '10M',
    ];

    if (audioOnly) {
      args.push('-f', 'bestaudio/best', '-x', '--audio-format', 'mp3', '--audio-quality', '0');
    } else {
      args.push(
        '-f',
        `bestvideo[ext=mp4][height<=${heightLimit}]+bestaudio[ext=m4a]/bestvideo[height<=${heightLimit}]+bestaudio/best[ext=mp4][height<=${heightLimit}]/best[height<=${heightLimit}]/best`,
        '--merge-output-format', 'mp4'
      );
    }

    args.push('--', url);

    if (onProgress) {
      onProgress({ status: 'Mengambil informasi video...', progress: 10 });
    }

    const beforeFiles = new Set(await fs.readdir(videoDir));
    const run = await runYtDlp(this.ytdlpPath, args, {
      onProgress: (progress) => {
        if (!onProgress) return;
        onProgress({
          status: progress.status || 'Mengunduh video...',
          progress: 15 + (progress.progress || 0) * 0.75,
          speed: progress.speed,
          eta: progress.eta,
        });
      },
    });

    if (run.code !== 0) {
      throw new Error(formatYtDlpError(run, 'Download YouTube gagal'));
    }

    const mediaPaths = [];
    const seen = new Set();
    for (const reportedPath of run.files) {
      let absolute = path.resolve(reportedPath);
      if (!(await fs.pathExists(absolute))) {
        const fallbackPath = path.join(videoDir, path.basename(reportedPath));
        if (await fs.pathExists(fallbackPath)) absolute = fallbackPath;
      }
      if (!(await fs.pathExists(absolute)) || seen.has(absolute)) continue;
      if (getMediaType(absolute) === 'image') continue;
      seen.add(absolute);
      mediaPaths.push(absolute);
    }

    if (mediaPaths.length === 0) {
      // Fallback: detect newly created media files compared to before the download
      const afterFiles = await fs.readdir(videoDir);
      for (const name of afterFiles) {
        if (beforeFiles.has(name)) continue;
        const absolute = path.join(videoDir, name);
        const kind = getMediaType(absolute);
        if ((kind === 'video' || kind === 'audio') && !seen.has(absolute)) {
          seen.add(absolute);
          mediaPaths.push(absolute);
        }
      }
    }

    if (mediaPaths.length === 0) {
      throw new Error('Download YouTube gagal: tidak ada file yang dihasilkan.');
    }

    const firstMedia = mediaPaths[0];
    const info = await readInfoJsonForFile(firstMedia);
    const metadata = info
      ? buildMetadataFromInfo(info, { url })
      : {
          title: path.basename(firstMedia, path.extname(firstMedia)),
          url,
          downloadedAt: new Date().toISOString(),
        };
    if (info?.thumbnail) metadata.thumbnail = info.thumbnail;
    if (info?.id) metadata.id = info.id;

    const files = [];
    const addedThumbnails = new Set();
    for (const mediaPath of mediaPaths) {
      const stat = await fs.stat(mediaPath);
      const mediaType = getMediaType(mediaPath);
      files.push({
        path: mediaPath,
        type: mediaType === 'audio' ? 'audio' : 'video',
        size: stat.size,
      });

      const thumbnailPath = await findSidecarFile(mediaPath);
      if (thumbnailPath && !addedThumbnails.has(thumbnailPath)) {
        addedThumbnails.add(thumbnailPath);
        const thumbStat = await fs.stat(thumbnailPath);
        files.push({ path: thumbnailPath, type: 'thumbnail', size: thumbStat.size });
      }
    }

    if (onProgress) onProgress({ status: 'Selesai', progress: 100 });

    return {
      success: true,
      platform: this.name,
      contentType: 'video',
      videoId: info?.id || null,
      url,
      outputDir: videoDir,
      files,
      metadata,
      audioOnly: Boolean(audioOnly),
      quality: audioOnly ? 'audio' : quality,
    };
  }

  /**
   * Download entire playlist
   */
  async downloadPlaylist(url, options = {}) {
    const { downloadDir, onProgress, quality = 'best' } = options;

    const playlistDir = path.join(downloadDir || process.cwd(), 'downloads', 'youtube_playlist');
    await fs.ensureDir(playlistDir);

    return new Promise((resolve, reject) => {
      const args = [
        '--no-warnings',
        '--newline',
        '--progress',
        '-o', path.join(playlistDir, '%(playlist_title)s/%(playlist_index)03d - %(title)s.%(ext)s'),
        '--write-info-json',
        '-f', 'bestvideo[ext=mp4]+bestaudio[ext=m4a]/best[ext=mp4]/best',
        '--merge-output-format', 'mp4',
        '--yes-playlist',
        url
      ];

      let currentVideo = 0;
      let totalVideos = 0;

      const ytdlp = spawn(this.ytdlpPath, args);

      ytdlp.stdout.on('data', (data) => {
        const output = data.toString();
        
        // Parse video count
        const countMatch = output.match(/Downloading (\d+) videos/);
        if (countMatch) {
          totalVideos = parseInt(countMatch[1]);
        }

        const indexMatch = output.match(/\[download\] Downloading video (\d+) of (\d+)/);
        if (indexMatch) {
          currentVideo = parseInt(indexMatch[1]);
          totalVideos = parseInt(indexMatch[2]);
          if (onProgress) {
            onProgress({
              current: currentVideo,
              total: totalVideos,
              progress: (currentVideo / totalVideos) * 100,
              status: `Downloading video ${currentVideo}/${totalVideos}`
            });
          }
        }
      });

      ytdlp.on('close', async (code) => {
        if (code === 0) {
          resolve({
            success: true,
            type: 'playlist',
            url,
            totalVideos,
            outputDir: playlistDir
          });
        } else {
          resolve({
            success: false,
            type: 'playlist',
            url,
            error: 'yt-dlp not installed or playlist download failed',
            outputDir: playlistDir
          });
        }
      });

      ytdlp.on('error', () => {
        resolve({
          success: false,
          type: 'playlist',
          url,
          error: 'yt-dlp not installed',
          outputDir: playlistDir
        });
      });
    });
  }

  /**
   * Download channel videos
   */
  async downloadChannel(channelId, options = {}) {
    const { downloadDir, onProgress, limit = 50 } = options;

    const channelUrl = channelId.startsWith('@') 
      ? `https://youtube.com/${channelId}/videos`
      : `https://youtube.com/channel/${channelId}/videos`;

    const channelDir = path.join(downloadDir || process.cwd(), 'downloads', `youtube_channel_${channelId}`);
    await fs.ensureDir(channelDir);

    return new Promise((resolve, reject) => {
      const args = [
        '--no-warnings',
        '--newline',
        '-o', path.join(channelDir, '%(upload_date)s - %(title)s.%(ext)s'),
        '--write-info-json',
        '-f', 'bestvideo[ext=mp4]+bestaudio[ext=m4a]/best[ext=mp4]/best',
        '--merge-output-format', 'mp4',
        '--playlist-end', String(limit),
        channelUrl
      ];

      const ytdlp = spawn(this.ytdlpPath, args);
      let downloadedCount = 0;

      ytdlp.stdout.on('data', (data) => {
        if (data.toString().includes('[download]')) {
          downloadedCount++;
          if (onProgress) {
            onProgress({
              current: downloadedCount,
              status: `Downloaded ${downloadedCount} videos`
            });
          }
        }
      });

      ytdlp.on('close', async (code) => {
        resolve({
          success: code === 0,
          type: 'channel',
          channelId,
          downloadedCount,
          outputDir: channelDir
        });
      });

      ytdlp.on('error', () => {
        resolve({
          success: false,
          type: 'channel',
          channelId,
          error: 'yt-dlp not installed',
          outputDir: channelDir
        });
      });
    });
  }

  /**
   * Get video info without downloading
   */
  async getVideoInfo(url) {
    return new Promise((resolve) => {
      const args = [
        '--dump-single-json',
        '--skip-download',
        '--no-warnings',
        '--',
        url
      ];

      const ytdlp = spawn(this.ytdlpPath, args, { windowsHide: true });
      let jsonOutput = '';
      const errorMessages = [];

      ytdlp.stdout.on('data', (data) => {
        jsonOutput += data.toString();
      });

      ytdlp.stderr.on('data', (data) => {
        const text = data.toString();
        for (const line of text.split(/\r?\n/)) {
          const trimmed = line.trim();
          if (trimmed && !trimmed.startsWith('WARNING:')) errorMessages.push(trimmed);
        }
      });

      ytdlp.on('close', (code) => {
        if (code === 0) {
          try {
            const info = JSON.parse(jsonOutput);
            resolve({
              success: true,
              info: {
                id: info.id,
                title: info.title,
                description: info.description,
                duration: info.duration,
                uploader: info.uploader,
                uploadDate: info.upload_date,
                viewCount: info.view_count,
                likeCount: info.like_count,
                thumbnail: info.thumbnail,
                formats: info.formats?.map(f => ({
                  formatId: f.format_id,
                  ext: f.ext,
                  resolution: f.resolution,
                  filesize: f.filesize
                }))
              }
            });
          } catch (e) {
            resolve({ success: false, error: 'Failed to parse video info' });
          }
        } else {
          resolve({ success: false, error: formatYtDlpError({ errorMessages }, 'Gagal mengambil info video') });
        }
      });

      ytdlp.on('error', (error) => {
        resolve({ success: false, error: formatYtDlpError({ spawnError: error, errorMessages }, 'Gagal mengambil info video') });
      });
    });
  }

  /**
   * Validate API key
   */
  async validateApiKey(apiKey) {
    if (!apiKey) {
      return { valid: true, message: 'API key is optional for YouTube downloads' };
    }

    try {
      const response = await axios.get(
        `https://www.googleapis.com/youtube/v3/videos?part=id&id=dQw4w9WgXcQ&key=${apiKey}`
      );
      return { valid: true };
    } catch (error) {
      return { valid: false, error: error.message };
    }
  }

  /**
   * Download gallery (channel thumbnails/profile content)
   */
  async downloadGallery(url, options = {}) {
    return this.downloadChannel(url, options);
  }

  /**
   * Download profile (channel)
   */
  async downloadProfile(url, options = {}) {
    const parsed = await this.parseUrl(url);
    if (parsed.contentType === 'channel') {
      return this.downloadChannel(parsed.id, options);
    }
    return { success: false, error: 'Not a channel URL' };
  }
}

export default YoutubePlatform;
