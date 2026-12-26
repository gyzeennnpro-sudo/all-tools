import crypto from 'node:crypto'
import { spawn } from 'node:child_process'
import net from 'node:net'
import os from 'node:os'
import path from 'node:path'
import { Readable } from 'node:stream'
import { fileURLToPath } from 'node:url'
import express from 'express'
import cors from 'cors'
import archiver from 'archiver'
import fs from 'fs-extra'
import { rateLimit } from 'express-rate-limit'
import { get as getBlob, head as headBlob, list as listBlobs, put as putBlob } from '@vercel/blob'

import { PlatformManager } from './galion-universal-downloader/src/core/PlatformManager.js'
import { TikTokPlatform } from './galion-universal-downloader/src/platforms/TikTokPlatform.js'
import { InstagramPlatform } from './galion-universal-downloader/src/platforms/InstagramPlatform.js'
import { YoutubePlatform } from './galion-universal-downloader/src/platforms/YoutubePlatform.js'
import {
  YTDLP_FILE_MARKER,
  formatYtDlpError,
  resolveFfmpegPath,
  resolveYtDlpPath,
  runYtDlp,
} from './galion-universal-downloader/src/core/YtDlpHelper.js'

const SUPPORTED_PLATFORMS = ['tiktok', 'instagram', 'youtube']
const MULTIPART_THRESHOLD = 8 * 1024 * 1024
const MAX_BLOB_FILE_SIZE = 500 * 1024 * 1024

const MEDIA_HOST_SUFFIXES = [
  'tiktokcdn.com',
  'tiktokcdn-us.com',
  'tiktokcdn-eu.com',
  'tiktokv.com',
  'tiktokv.us',
  'tikwm.com',
  'ibytedtos.com',
  'byteoversea.com',
  'muscdn.com',
  'tiktok.com',
  'cdninstagram.com',
  'fbcdn.net',
  'instagram.com',
  'googlevideo.com',
  'ytimg.com',
  'ggpht.com',
  'googleusercontent.com',
  'youtube.com',
]

const MIME_TYPES = {
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.mkv': 'video/x-matroska',
  '.mov': 'video/quicktime',
  '.m4v': 'video/x-m4v',
  '.mp3': 'audio/mpeg',
  '.m4a': 'audio/mp4',
  '.aac': 'audio/aac',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.opus': 'audio/ogg',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.avif': 'image/avif',
  '.zip': 'application/zip',
}

function isAllowedMediaUrl(value) {
  try {
    const parsed = new URL(value)
    if (!['http:', 'https:'].includes(parsed.protocol)) return false
    const host = parsed.hostname.toLowerCase()
    return MEDIA_HOST_SUFFIXES.some((suffix) => host === suffix || host.endsWith(`.${suffix}`))
  } catch {
    return false
  }
}

function guessContentType(filePath, fallback = 'application/octet-stream') {
  const ext = path.extname(String(filePath || '')).toLowerCase()
  return MIME_TYPES[ext] || fallback
}

function buildUpstreamHeaders(targetUrl, extra = {}) {
  const headers = {
    'User-Agent':
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    Accept: '*/*',
    ...extra,
  }
  const host = String(targetUrl || '').toLowerCase()
  if (!headers.Referer) {
    if (host.includes('instagram') || host.includes('cdninstagram') || host.includes('fbcdn')) {
      headers.Referer = 'https://www.instagram.com/'
    } else if (host.includes('tiktok') || host.includes('tikwm') || host.includes('ibytedtos') || host.includes('byteoversea')) {
      headers.Referer = 'https://www.tiktok.com/'
    } else if (host.includes('youtube') || host.includes('googlevideo') || host.includes('ytimg')) {
      headers.Referer = 'https://www.youtube.com/'
    }
  }
  return headers
}

async function fetchAllowedMedia(targetUrl, options = {}) {
  const { method = 'GET', headers = {}, signal } = options
  let currentUrl = targetUrl
  for (let hop = 0; hop < 6; hop += 1) {
    if (!isAllowedMediaUrl(currentUrl)) {
      const error = new Error('URL media tidak diizinkan')
      error.status = 403
      throw error
    }
    const response = await fetch(currentUrl, {
      method,
      headers: buildUpstreamHeaders(currentUrl, headers),
      redirect: 'manual',
      signal,
    })
    if ([301, 302, 303, 307, 308].includes(response.status)) {
      const location = response.headers.get('location')
      try {
        await response.body?.cancel()
      } catch {}
      if (!location) return { response, finalUrl: currentUrl }
      currentUrl = new URL(location, currentUrl).href
      continue
    }
    return { response, finalUrl: currentUrl }
  }
  const error = new Error('Terlalu banyak redirect media')
  error.status = 502
  throw error
}

function isValidHttpUrl(value) {
  try {
    const url = new URL(value)
    return ['http:', 'https:'].includes(url.protocol)
  } catch {
    return false
  }
}

function isYouTubeUrl(value) {
  try {
    const url = new URL(value)
    const host = url.hostname.toLowerCase()
    return ['http:', 'https:'].includes(url.protocol) &&
      (host === 'youtube.com' || host.endsWith('.youtube.com') || host === 'youtu.be')
  } catch {
    return false
  }
}

function isSingleYouTubeVideoUrl(value) {
  if (!isYouTubeUrl(value)) return false
  try {
    const parsed = new URL(value)
    const host = parsed.hostname.toLowerCase()
    if (host === 'youtu.be') return Boolean(parsed.pathname.split('/').filter(Boolean)[0])
    if (parsed.pathname === '/playlist') return false
    if (/^\/(?:@|channel\/|c\/)/.test(parsed.pathname)) return false
    if (parsed.searchParams.get('v')) return true
    return /\/(?:shorts|embed|live)\/[a-zA-Z0-9_-]{11}/.test(parsed.pathname)
  } catch {
    return false
  }
}

function getYouTubeVideoId(value) {
  try {
    const parsed = new URL(value)
    if (parsed.hostname.toLowerCase() === 'youtu.be') {
      return parsed.pathname.split('/').filter(Boolean)[0] || null
    }
    const v = parsed.searchParams.get('v')
    if (v) return v
    const match = parsed.pathname.match(/\/(?:shorts|embed|live)\/([a-zA-Z0-9_-]{11})/)
    return match?.[1] || null
  } catch {
    return null
  }
}

function scoreVideoFormat(format) {
  let score = 0
  const ext = format.ext
  const vcodec = String(format.vcodec || '')
  if (ext === 'mp4') score += 4
  else if (ext === 'webm') score += 2
  if (format.protocol === 'https') score += 3
  if (vcodec.startsWith('avc1')) score += 3
  else if (vcodec.startsWith('vp9') || vcodec.startsWith('vp09')) score += 2
  else if (vcodec.startsWith('av01')) score += 1
  if (format.acodec && format.acodec !== 'none') score += 2
  return score
}

function inferMediaType(filePath) {
  const ext = path.extname(filePath).toLowerCase()
  if (['.jpg', '.jpeg', '.png', '.webp', '.gif', '.avif'].includes(ext)) return 'image'
  if (ext === '.mp3' || ext === '.m4a' || ext === '.aac' || ext === '.wav' || ext === '.ogg') return 'audio'
  if (['.mp4', '.webm', '.mkv', '.mov', '.m4v'].includes(ext)) return 'video'
  return 'file'
}

function isInsideRoot(root, target) {
  const resolvedRoot = path.resolve(root)
  const resolvedTarget = path.resolve(target)
  return resolvedTarget === resolvedRoot || resolvedTarget.startsWith(resolvedRoot + path.sep)
}

function sanitizeRelativePath(value) {
  const normalized = String(value || '')
    .replaceAll('\\', '/')
    .replace(/^\/+/, '')
    .replace(/^downloads\//, '')
    .replace(/\/+$/, '')
  if (!normalized || normalized.includes('\0')) return null
  const segments = normalized.split('/')
  if (segments.some((segment) => !segment || segment === '.' || segment === '..')) return null
  return segments.join('/')
}

function setZipHeaders(res, zipName) {
  const fallbackName = zipName.replace(/[^\x20-\x7E]/g, '_').replaceAll('"', '')
  res.setHeader('Content-Type', 'application/zip')
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="${fallbackName}"; filename*=UTF-8''${encodeURIComponent(zipName)}`,
  )
}

function prepareBundledBinaries() {
  if (process.platform !== 'linux') return
  const ytdlpPath = resolveYtDlpPath()
  const ffmpegPath = resolveFfmpegPath()
  const dirs = []
  if (ytdlpPath !== 'yt-dlp') {
    dirs.push(path.dirname(ytdlpPath))
    if (!process.env.YTDLP_PATH) process.env.YTDLP_PATH = ytdlpPath
  }
  if (ffmpegPath !== 'ffmpeg') {
    dirs.push(path.dirname(ffmpegPath))
    if (!process.env.FFMPEG_PATH) process.env.FFMPEG_PATH = ffmpegPath
  }
  if (dirs.length) {
    const uniqueDirs = [...new Set(dirs)]
    const currentPath = process.env.PATH || ''
    process.env.PATH = [...uniqueDirs, currentPath].filter(Boolean).join(path.delimiter)
  }
}

function findUsqueBinary() {
  if (process.env.USQUE_PATH) return process.env.USQUE_PATH
  if (process.platform !== 'linux') return null
  const candidates = []
  if (process.env.GALION_BIN_DIR) {
    candidates.push(path.join(process.env.GALION_BIN_DIR, 'usque'))
  }
  const serverDir = path.dirname(fileURLToPath(import.meta.url))
  candidates.push(path.join(serverDir, '..', 'bin', 'usque'))
  candidates.push(path.join(process.cwd(), 'bin', 'usque'))
  for (const candidate of candidates) {
    try {
      if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) return candidate
    } catch {}
  }
  return null
}

async function ensureUsqueExecutable(candidate) {
  try {
    fs.accessSync(candidate, fs.constants.X_OK)
    return candidate
  } catch {}
  const targetDir = path.join(os.tmpdir(), 'all-tools', 'bin')
  await fs.ensureDir(targetDir)
  const target = path.join(targetDir, 'usque')
  const sourceStat = await fs.stat(candidate)
  try {
    const targetStat = await fs.stat(target)
    fs.accessSync(target, fs.constants.X_OK)
    if (targetStat.size === sourceStat.size) return target
  } catch {}
  await fs.copy(candidate, target)
  await fs.chmod(target, 0o755)
  return target
}

function runUsqueCommand(executable, args, timeoutMs) {
  return new Promise((resolve) => {
    const child = spawn(executable, args, { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] })
    let stdout = ''
    let stderr = ''
    let settled = false
    const finish = (result) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      resolve(result)
    }
    const timer = setTimeout(() => {
      try {
        child.kill('SIGKILL')
      } catch {}
      finish({ code: -1, stdout, stderr: `${stderr}\nWaktu habis`.trim() })
    }, timeoutMs)
    child.stdout.on('data', (chunk) => {
      stdout += chunk.toString()
    })
    child.stderr.on('data', (chunk) => {
      stderr += chunk.toString()
    })
    child.on('error', (error) => finish({ code: -1, stdout, stderr: `${stderr}\n${error.message}`.trim() }))
    child.on('close', (code) => finish({ code, stdout, stderr }))
  })
}

function findFreeLocalPort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer()
    server.unref()
    server.once('error', reject)
    server.listen(0, '127.0.0.1', () => {
      const address = server.address()
      const port = typeof address === 'object' && address ? address.port : 0
      server.close(() => resolve(port))
    })
  })
}

function waitForLocalPort(port, timeoutMs, isAlive) {
  const started = Date.now()
  return new Promise((resolve) => {
    let settled = false
    const finish = (value) => {
      if (settled) return
      settled = true
      resolve(value)
    }
    const attempt = () => {
      if (!isAlive()) return finish(false)
      const socket = net.connect({ host: '127.0.0.1', port })
      socket.setTimeout(1000)
      let retried = false
      const retry = () => {
        if (retried) return
        retried = true
        socket.destroy()
        if (Date.now() - started > timeoutMs) return finish(false)
        setTimeout(attempt, 200)
      }
      socket.once('connect', () => {
        socket.destroy()
        finish(true)
      })
      socket.once('error', retry)
      socket.once('timeout', retry)
    }
    attempt()
  })
}

let usqueProcess = null
let usqueProxyUrl = null
let usqueProxyPromise = null

async function startUsqueProxy(binaryPath) {
  const executable = await ensureUsqueExecutable(binaryPath)
  const configDir = path.join(os.tmpdir(), 'all-tools', 'usque')
  const configPath = path.join(configDir, 'config.json')
  await fs.ensureDir(configDir)
  let configReady = false
  try {
    const stat = await fs.stat(configPath)
    configReady = stat.size > 100
  } catch {}
  if (!configReady) {
    const registered = await runUsqueCommand(
      executable,
      ['register', '-c', configPath, '--accept-tos', '-n', 'all-tools'],
      25000,
    )
    if (registered.code !== 0) {
      throw new Error(`registrasi WARP gagal: ${registered.stderr.trim().slice(-200)}`)
    }
  }

  const port = await findFreeLocalPort()
  const child = spawn(
    executable,
    ['socks', '--http2', '-b', '127.0.0.1', '-p', String(port), '-c', configPath],
    { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] },
  )
  let spawnError = ''
  child.once('error', (error) => {
    spawnError = error.message
  })
  child.stderr.on('data', (chunk) => {
    const text = chunk.toString()
    if (text.includes('ERROR') || text.includes('panic')) {
      console.error('[usque]', text.trim())
    }
  })

  const ready = await waitForLocalPort(port, 10000, () => child.exitCode === null && !spawnError)
  if (!ready) {
    try {
      child.kill('SIGKILL')
    } catch {}
    throw new Error(`proxy WARP tidak siap${spawnError ? `: ${spawnError}` : ''}`)
  }

  usqueProcess = child
  usqueProxyUrl = `socks5h://127.0.0.1:${port}`
  child.once('exit', () => {
    if (usqueProcess === child) {
      usqueProcess = null
      usqueProxyUrl = null
      usqueProxyPromise = null
    }
  })
  return usqueProxyUrl
}

function ensureYouTubeProxy() {
  const configuredProxy = process.env.YOUTUBE_PROXY_URL || process.env.YTDLP_PROXY
  if (configuredProxy) return Promise.resolve(configuredProxy)
  const binaryPath = findUsqueBinary()
  if (!binaryPath) return Promise.resolve(null)
  if (usqueProxyUrl && usqueProcess && usqueProcess.exitCode === null) {
    return Promise.resolve(usqueProxyUrl)
  }
  if (!usqueProxyPromise) {
    usqueProxyPromise = startUsqueProxy(binaryPath).catch((error) => {
      console.error('YouTube proxy tidak tersedia:', error.message)
      usqueProxyPromise = null
      return null
    })
  }
  return usqueProxyPromise
}

function getYouTubeRuntimeArgs() {
  const nodeMajor = Number(String(process.versions.node || '').split('.')[0])
  if (nodeMajor >= 22 && process.execPath) {
    return ['--js-runtimes', `node:${process.execPath}`]
  }
  return []
}

const YOUTUBE_CLIENT_ARGS = [
  '--extractor-args',
  'youtube:player_client=ios_producer',
]

function buildYouTubeYtDlpArgs(extraArgs, proxyUrl) {
  const args = [...getYouTubeRuntimeArgs(), ...YOUTUBE_CLIENT_ARGS]
  if (proxyUrl) args.push('--proxy', proxyUrl)
  return [...args, ...extraArgs]
}

async function resetUsqueProxy({ rotate = false } = {}) {
  if (usqueProcess) {
    try {
      usqueProcess.kill('SIGKILL')
    } catch {}
  }
  usqueProcess = null
  usqueProxyUrl = null
  usqueProxyPromise = null
  if (rotate && !process.env.YOUTUBE_PROXY_URL && !process.env.YTDLP_PROXY) {
    await fs
      .remove(path.join(os.tmpdir(), 'all-tools', 'usque', 'config.json'))
      .catch(() => {})
  }
}

async function runYouTubeYtDlp(extraArgs, options = {}) {
  const { timeoutMs = 120 * 1000, proxyAttemptTimeoutMs = 30 * 1000 } = options
  const deadline = Date.now() + timeoutMs
  const directReserveMs = 15 * 1000

  for (let attempt = 0; attempt < 5; attempt += 1) {
    if (attempt > 0) await resetUsqueProxy({ rotate: true })
    const remainingForProxy = deadline - Date.now() - directReserveMs
    if (remainingForProxy < 5000) break
    const proxyUrl = await ensureYouTubeProxy()
    if (!proxyUrl) break
    const proxyRun = await runYtDlp(resolveYtDlpPath(), buildYouTubeYtDlpArgs(extraArgs, proxyUrl), {
      timeoutMs: Math.min(remainingForProxy, proxyAttemptTimeoutMs),
    })
    if (proxyRun.code === 0) return proxyRun
  }

  await resetUsqueProxy()
  const remaining = deadline - Date.now()
  if (remaining < 1000) {
    return { code: -1, files: [], errorMessages: ['Waktu habis'] }
  }

  return runYtDlp(resolveYtDlpPath(), buildYouTubeYtDlpArgs(extraArgs), {
    timeoutMs: remaining,
  })
}

function normalizeAnalyze(data) {
  const find = (keys) => {
    const queue = [data]
    while (queue.length) {
      const value = queue.shift()
      if (!value || typeof value !== 'object') continue
      for (const [key, item] of Object.entries(value)) {
        if (keys.includes(key) && item != null) return item
        if (item && typeof item === 'object') queue.push(item)
      }
    }
    return undefined
  }

  return {
    title: find(['title', 'name']) || null,
    thumbnail: find(['thumbnail', 'thumbnailUrl', 'cover', 'image']) || null,
    duration: find(['duration', 'durationSeconds']) || null,
    formats: find(['formats', 'qualities', 'quality']) || [],
    download_url: find(['downloadUrl', 'download_url']) || null,
    raw: data,
  }
}

function createBodyMiddleware() {
  const parseJson = express.json({ limit: '1mb' })
  return (req, res, next) => {
    let preParsed
    let hasPreParsed = false
    try {
      if (req.body !== undefined) {
        preParsed = req.body
        hasPreParsed = true
      }
    } catch {
      return res.status(400).json({ error: 'Body JSON tidak valid' })
    }

    if (hasPreParsed) {
      try {
        Object.defineProperty(req, 'body', {
          value: preParsed,
          writable: true,
          configurable: true,
          enumerable: true,
        })
      } catch {}
      return next()
    }

    return parseJson(req, res, next)
  }
}

export async function createGateway() {
  prepareBundledBinaries()

  const isVercel = Boolean(process.env.VERCEL)
  const galionHomeDir = path.resolve(
    process.env.GALION_HOME_DIR ||
      (isVercel
        ? path.join(os.tmpdir(), 'all-tools')
        : path.join(os.homedir(), 'Downloads', 'Galion')),
  )
  const downloadsDir = process.env.GALION_DOWNLOADS_DIR
    ? path.resolve(process.env.GALION_DOWNLOADS_DIR)
    : path.join(galionHomeDir, 'downloads')
  await fs.ensureDir(downloadsDir)

  const blobConfigured = Boolean(
    process.env.BLOB_READ_WRITE_TOKEN ||
      (process.env.BLOB_STORE_ID && process.env.VERCEL),
  )
  let blobAccess = process.env.BLOB_ACCESS === 'private' ? 'private' : 'public'

  const platformManager = new PlatformManager({ downloadDir: galionHomeDir })
  platformManager.registerPlatform('tiktok', new TikTokPlatform())
  platformManager.registerPlatform('instagram', new InstagramPlatform())
  platformManager.registerPlatform('youtube', new YoutubePlatform())

  const app = express()
  if (isVercel) app.set('trust proxy', 1)

  const configuredOrigins = (process.env.CLIENT_ORIGIN || '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean)
  const corsOrigin = configuredOrigins.length
    ? configuredOrigins
    : isVercel
      ? true
      : ['http://localhost:5173', 'http://127.0.0.1:5173']
  app.use(cors({ origin: corsOrigin }))
  app.use(createBodyMiddleware())

  async function putBlobWithAccess(pathname, body, options) {
    const attempts = blobAccess === 'private' ? ['private', 'public'] : ['public', 'private']
    let lastError
    for (const access of attempts) {
      try {
        const result = await putBlob(pathname, body, { ...options, access })
        if (blobAccess !== access) {
          blobAccess = access
          console.log(`[storage] Vercel Blob memakai akses ${access}`)
        }
        return result
      } catch (error) {
        lastError = error
        const message = String(error?.message || '')
        if (!/access|public|private|store|forbidden|400|403/i.test(message)) throw error
      }
    }
    throw lastError
  }

  async function fetchBlobWithAccess(pathname, headers) {
    const attempts = blobAccess === 'private' ? ['private', 'public'] : ['public', 'private']
    let lastError
    for (const access of attempts) {
      try {
        const result = await getBlob(pathname, {
          access,
          ...(headers ? { headers } : {}),
        })
        if (result) {
          if (blobAccess !== access) {
            blobAccess = access
            console.log(`[storage] Vercel Blob memakai akses ${access}`)
          }
          return result
        }
      } catch (error) {
        lastError = error
      }
    }
    if (lastError) throw lastError
    return null
  }

  async function listAllBlobs(prefix) {
    const results = []
    let cursor
    do {
      const page = await listBlobs({ prefix, cursor, limit: 1000 })
      results.push(...(page.blobs || []))
      cursor = page.hasMore ? page.cursor : undefined
    } while (cursor)
    return results
  }

  async function uploadFileToBlob(relativePath, absolutePath, stat) {
    const body = await fs.readFile(absolutePath)
    await putBlobWithAccess(`downloads/${relativePath}`, body, {
      addRandomSuffix: false,
      allowOverwrite: true,
      multipart: stat.size > MULTIPART_THRESHOLD,
    })
  }

  function normalizeDownloadResult(result) {
    if (!result || typeof result !== 'object') return result

    const root = path.resolve(downloadsDir)
    const outputDirAbs = result.outputDir ? path.resolve(result.outputDir) : null

    const toRelative = (absolute, originalValue) => {
      if (path.isAbsolute(absolute)) {
        const fromRoot = path.relative(root, absolute)
        if (fromRoot && !fromRoot.startsWith('..') && !path.isAbsolute(fromRoot)) {
          return fromRoot.split(path.sep).join('/')
        }
        if (outputDirAbs) {
          const fromOutput = path.relative(outputDirAbs, absolute)
          if (fromOutput && !fromOutput.startsWith('..') && !path.isAbsolute(fromOutput)) {
            return fromOutput.split(path.sep).join('/')
          }
        }
        return path.basename(absolute)
      }
      return String(originalValue || absolute)
        .replace(/^downloads[\\/]/, '')
        .replaceAll('\\', '/')
    }

    const normalizedFiles = []
    for (const entry of Array.isArray(result.files) ? result.files : []) {
      if (typeof entry === 'string') {
        const absolute = path.isAbsolute(entry)
          ? path.resolve(entry)
          : path.resolve(outputDirAbs || root, entry)
        const relative = toRelative(absolute, entry)
        if (!relative) continue
        normalizedFiles.push({
          path: relative,
          type: inferMediaType(relative),
          _absolutePath: absolute,
        })
        continue
      }
      if (!entry || typeof entry !== 'object') continue
      const rawPath = entry.path || entry.filePath || entry.filename
      if (!rawPath) continue
      const absolute = path.isAbsolute(rawPath)
        ? path.resolve(rawPath)
        : path.resolve(outputDirAbs || root, rawPath)
      const relative = toRelative(absolute, rawPath)
      if (!relative) continue
      normalizedFiles.push({
        ...entry,
        path: relative,
        type: entry.type || inferMediaType(relative),
        _absolutePath: absolute,
      })
    }

    const normalizedOutputDir = outputDirAbs
      ? toRelative(outputDirAbs, result.outputDir)
      : null

    return {
      ...result,
      ...(normalizedOutputDir ? { outputDir: normalizedOutputDir } : {}),
      files: normalizedFiles,
    }
  }

  function stripInternalPaths(result) {
    if (!result || typeof result !== 'object') return result
    return {
      ...result,
      files: (result.files || []).map((file) => {
        if (!file || typeof file !== 'object') return file
        const { _absolutePath, ...rest } = file
        return rest
      }),
    }
  }

  async function persistResultToStorage(result) {
    const normalized = normalizeDownloadResult(result)
    if (!normalized || typeof normalized !== 'object') return normalized
    if (!blobConfigured) return stripInternalPaths(normalized)

    const runId = crypto.randomUUID().replaceAll('-', '').slice(0, 16)
    const files = []
    let uploadedLocal = false

    for (const file of normalized.files || []) {
      const { _absolutePath, ...rest } = file
      if (rest.sourceUrl) {
        files.push(rest)
        continue
      }
      const absolutePath = _absolutePath || path.resolve(downloadsDir, rest.path)
      let stat
      try {
        stat = await fs.stat(absolutePath)
      } catch {
        continue
      }
      if (!stat.isFile()) continue
      if (stat.size > MAX_BLOB_FILE_SIZE) {
        throw new Error('Ukuran file melebihi batas penyimpanan Vercel Blob (500 MB).')
      }
      await uploadFileToBlob(`${runId}/${rest.path}`, absolutePath, stat)
      uploadedLocal = true
      files.push({ ...rest, path: `${runId}/${rest.path}` })
      await fs.remove(absolutePath).catch(() => {})
    }

    const base = stripInternalPaths(normalized)
    return {
      ...base,
      ...(uploadedLocal && base.outputDir ? { outputDir: `${runId}/${base.outputDir}` } : {}),
      files,
    }
  }

  async function handleFiles(req, res, next) {
    try {
      const splat = req.params.splat
      const raw = Array.isArray(splat) ? splat.join('/') : String(splat || '')
      const relativePath = sanitizeRelativePath(raw)
      if (!relativePath) return res.status(400).json({ error: 'Path tidak valid' })

      const target = path.resolve(downloadsDir, relativePath)
      if (!isInsideRoot(downloadsDir, target)) {
        return res.status(403).json({ error: 'Akses ditolak' })
      }

      const stat = await fs.stat(target).catch(() => null)
      if (stat?.isFile()) {
        return res.sendFile(target)
      }
      if (!blobConfigured) {
        return res.status(404).json({ error: 'File tidak ditemukan' })
      }

      const blobPathname = `downloads/${relativePath}`
      if (req.method === 'HEAD') {
        try {
          const info = await headBlob(blobPathname)
          res.setHeader('Content-Type', info.contentType || 'application/octet-stream')
          res.setHeader('Content-Length', String(info.size))
          res.setHeader('Accept-Ranges', 'bytes')
          return res.status(200).end()
        } catch {
          return res.status(404).end()
        }
      }

      const range = req.headers.range
      const result = await fetchBlobWithAccess(
        blobPathname,
        range ? { Range: range } : undefined,
      )
      if (!result || !result.blob) {
        return res.status(404).json({ error: 'File tidak ditemukan' })
      }

      const headers = result.headers
      const contentRange = headers.get('content-range')
      res.status(contentRange ? 206 : 200)
      res.setHeader(
        'Content-Type',
        headers.get('content-type') || result.blob.contentType || 'application/octet-stream',
      )
      const contentLength = headers.get('content-length')
      if (contentLength) res.setHeader('Content-Length', contentLength)
      if (contentRange) res.setHeader('Content-Range', contentRange)
      res.setHeader('Accept-Ranges', headers.get('accept-ranges') || 'bytes')
      const etag = headers.get('etag')
      if (etag) res.setHeader('ETag', etag)
      const lastModified = headers.get('last-modified')
      if (lastModified) res.setHeader('Last-Modified', lastModified)
      if (!result.stream) return res.end()

      const stream = Readable.fromWeb(result.stream)
      stream.on('error', () => {
        if (!res.headersSent) res.status(502).json({ error: 'Gagal membaca file' })
        else res.destroy()
      })
      req.on('close', () => stream.destroy())
      stream.pipe(res)
    } catch (error) {
      next(error)
    }
  }

  async function handleMedia(req, res, next) {
    try {
      const rawUrl = typeof req.query.url === 'string' ? req.query.url : ''
      if (!rawUrl) return res.status(400).json({ error: 'Parameter url wajib diisi' })
      if (!isAllowedMediaUrl(rawUrl)) {
        return res.status(403).json({ error: 'URL media tidak diizinkan' })
      }

      const name = typeof req.query.name === 'string' ? req.query.name : ''
      const controller = new AbortController()
      res.on('close', () => {
        if (!res.writableEnded) controller.abort()
      })

      const extraHeaders = {}
      if (req.headers.range) extraHeaders.Range = req.headers.range
      const isHead = req.method === 'HEAD'
      const { response: upstream } = await fetchAllowedMedia(rawUrl, {
        method: 'GET',
        headers: extraHeaders,
        signal: controller.signal,
      })

      if (upstream.status === 416) {
        const contentRange = upstream.headers.get('content-range')
        try {
          await upstream.body?.cancel()
        } catch {}
        if (contentRange) res.setHeader('Content-Range', contentRange)
        return res.status(416).end()
      }

      if (!upstream.ok && upstream.status !== 206) {
        try {
          await upstream.body?.cancel()
        } catch {}
        return res
          .status(upstream.status === 404 ? 404 : 502)
          .json({ error: `Gagal mengambil media (HTTP ${upstream.status})` })
      }

      const upstreamType = upstream.headers.get('content-type') || ''
      const guessedType = guessContentType(name || new URL(rawUrl).pathname)
      const contentType =
        upstreamType && !/octet-stream|text\/plain/i.test(upstreamType)
          ? upstreamType
          : guessedType

      res.status(upstream.status === 206 ? 206 : 200)
      res.setHeader('Content-Type', contentType)
      res.setHeader('Accept-Ranges', upstream.headers.get('accept-ranges') || 'bytes')
      res.setHeader('Cache-Control', 'public, max-age=300')
      const contentLength = upstream.headers.get('content-length')
      if (contentLength) res.setHeader('Content-Length', contentLength)
      const contentRange = upstream.headers.get('content-range')
      if (contentRange) res.setHeader('Content-Range', contentRange)
      if (name) {
        const safeName =
          path.posix.basename(String(name).replaceAll('\\', '/')).replace(/[\r\n"\\]/g, '_') ||
          'download'
        const asciiName = safeName.replace(/[^\x20-\x7E]/g, '_')
        res.setHeader(
          'Content-Disposition',
          `inline; filename="${asciiName}"; filename*=UTF-8''${encodeURIComponent(safeName)}`,
        )
      }

      if (isHead || !upstream.body) {
        try {
          await upstream.body?.cancel()
        } catch {}
        return res.end()
      }

      const stream = Readable.fromWeb(upstream.body)
      stream.on('error', () => {
        if (!res.headersSent) res.status(502).json({ error: 'Gagal membaca media' })
        else res.destroy()
      })
      stream.pipe(res)
    } catch (error) {
      if (res.headersSent) {
        res.destroy()
        return
      }
      if (error?.name === 'AbortError') return res.status(499).end()
      next(error)
    }
  }

  app.get('/api/files/*splat', handleFiles)
  app.get('/api/media', handleMedia)

  app.get('/api/youtube/debug', async (req, res) => {
    if (req.query.key !== 'gyzn-diag-9f3a') return res.status(404).json({ error: 'not found' })
    const rawId = String(req.query.id || '')
    const id = /^[A-Za-z0-9_-]{11}$/.test(rawId) ? rawId : 'jNQXAC9IVRw'
    const url = `https://www.youtube.com/watch?v=${id}`
    await ensureYouTubeProxy()
    const sourceConfig = path.join(os.tmpdir(), 'all-tools', 'usque', 'config.json')
    const binaryPath = findUsqueBinary()
    if (!binaryPath) return res.json({ error: 'usque tidak ditemukan' })
    const executable = await ensureUsqueExecutable(binaryPath)
    const modes = [
      { label: 'http2-dual', flags: ['--http2'] },
      { label: 'http2-ipv4', flags: ['--http2', '-S'] },
      { label: 'http2-ipv6', flags: ['--http2', '-F'] },
      { label: 'h3-dual', flags: [] },
      { label: 'h3-ipv4', flags: ['-S'] },
    ]
    const results = []
    for (const mode of modes) {
      const configDir = path.join(os.tmpdir(), 'all-tools', `usque-${mode.label}`)
      await fs.ensureDir(configDir)
      const configPath = path.join(configDir, 'config.json')
      await fs.copy(sourceConfig, configPath).catch(() => {})
      const port = await findFreeLocalPort()
      const child = spawn(
        executable,
        ['socks', ...mode.flags, '-b', '127.0.0.1', '-p', String(port), '-c', configPath],
        { windowsHide: true, stdio: 'ignore' },
      )
      let spawnError = ''
      child.once('error', (error) => {
        spawnError = error.message
      })
      const ready = await waitForLocalPort(port, 10000, () => child.exitCode === null && !spawnError)
      if (!ready) {
        try {
          child.kill('SIGKILL')
        } catch {}
        results.push({ mode: mode.label, ready: false, spawnError })
        await fs.remove(configDir).catch(() => {})
        continue
      }
      const started = Date.now()
      const run = await runYtDlp(
        resolveYtDlpPath(),
        [
          ...getYouTubeRuntimeArgs(),
          '--extractor-args',
          'youtube:player_client=ios_producer',
          '--proxy',
          `socks5h://127.0.0.1:${port}`,
          '--dump-json',
          '--no-warnings',
          '--no-playlist',
          '--',
          url,
        ],
        { timeoutMs: 20000 },
      )
      let summary
      if (run.code === 0) {
        let formats = 0
        try {
          formats = JSON.parse(run.stdout).formats?.length || 0
        } catch {}
        summary = { ok: true, formats }
      } else {
        summary = {
          ok: false,
          errors: (run.errorMessages || [])
            .slice(-1)
            .map((line) => line.replace(/\s+/g, ' ').slice(0, 180)),
        }
      }
      results.push({ mode: mode.label, ms: Date.now() - started, ...summary })
      try {
        child.kill('SIGKILL')
      } catch {}
      await fs.remove(configDir).catch(() => {})
    }
    res.json({ id, results })
  })

  app.use(
    '/api',
    rateLimit({
      windowMs: Number(process.env.RATE_LIMIT_WINDOW_MS || 15 * 60 * 1000),
      limit: Number(process.env.RATE_LIMIT_MAX || 100),
      standardHeaders: 'draft-7',
      legacyHeaders: false,
    }),
  )

  app.get('/api/status', (_req, res) => {
    res.json({
      status: 'online',
      version: '2.0.0',
      platforms: platformManager.getRegisteredPlatforms(),
      storage: blobConfigured ? 'vercel-blob' : 'local',
      downloads: { total: 0, successful: 0, failed: 0 },
      configuredKeys: [],
    })
  })

  app.get('/api/platforms', (_req, res) => {
    res.json(platformManager.getRegisteredPlatforms())
  })

  app.post('/api/parse', async (req, res, next) => {
    try {
      const url = req.body?.url || req.query.url
      if (!isValidHttpUrl(url)) return res.status(400).json({ error: 'URL tidak valid' })
      res.json(await platformManager.parseUrl(url))
    } catch (error) {
      next(error)
    }
  })

  async function handleAnalyze(req, res, next) {
    try {
      const url = req.query.url || req.body?.url
      if (!isValidHttpUrl(url)) return res.status(400).json({ error: 'URL tidak valid' })
      const data = await platformManager.parseUrl(url)
      res.json(normalizeAnalyze(data))
    } catch (error) {
      next(error)
    }
  }

  app.post('/api/analyze', handleAnalyze)
  app.post('/api/info', handleAnalyze)
  app.get('/api/analyze', handleAnalyze)

  async function handleDownload(req, res) {
    const url = req.query.url || req.body?.url
    if (!isValidHttpUrl(url)) {
      return res.status(400).json({ error: 'URL tidak valid' })
    }

    const platformId = platformManager.detectPlatform(url)
    if (!platformManager.platforms.has(platformId)) {
      return res.status(400).json({
        error: 'URL tidak didukung. Gunakan link TikTok, YouTube, atau Instagram.',
      })
    }

    const events = []
    const pushProgress = (event) => {
      events.push({ type: 'progress', ...event })
    }

    pushProgress({ status: 'Detecting platform...', progress: 5 })

    try {
      const parsed = await platformManager.parseUrl(url)
      pushProgress({
        status: `Detected: ${parsed.platformId} - ${parsed.contentType}`,
        progress: 10,
        platform: parsed.platformId,
        contentType: parsed.contentType,
      })
      pushProgress({ status: 'Fetching content...', progress: 20 })

      const clientOptions =
        req.body?.options && typeof req.body.options === 'object' ? req.body.options : {}
      const result = await platformManager.download(url, {
        ...clientOptions,
        remoteOnly: true,
        downloadDir: galionHomeDir,
        onProgress: (progress = {}) => {
          pushProgress({
            ...progress,
            status: progress.status || 'Downloading...',
            progress: 20 + (Number(progress.progress) || 0) * 0.6,
          })
        },
      })

      if (!result || result.success === false) {
        const message = result?.error || 'Gagal memproses download'
        events.push({ type: 'error', message })
        return res.status(502).json({ error: message, events })
      }

      const persisted = await persistResultToStorage(result)
      pushProgress({ status: 'Complete!', progress: 100 })
      events.push({ type: 'complete', result: persisted })
      res.json({ status: 'complete', events, result: persisted })
    } catch (error) {
      const message = error.message || 'Gagal memproses download'
      events.push({ type: 'error', message })
      res.status(error.status || 502).json({ error: message, events })
    }
  }

  app.post('/api/download', handleDownload)
  app.get('/api/download', handleDownload)

  app.post('/api/youtube/formats', async (req, res) => {
    const url = req.body?.url
    if (!isYouTubeUrl(url)) return res.status(400).json({ error: 'URL YouTube tidak valid' })
    if (!isSingleYouTubeVideoUrl(url)) {
      return res.status(400).json({
        error: 'Gunakan URL satu video YouTube, bukan playlist atau channel.',
      })
    }

    const result = await runYouTubeYtDlp(
      ['--dump-json', '--no-warnings', '--no-playlist', '--', url],
      { timeoutMs: 120 * 1000 },
    )
    if (result.code !== 0) {
      return res.status(502).json({
        error: formatYtDlpError(result, 'Gagal membaca format YouTube'),
      })
    }

    let info
    try {
      info = JSON.parse(result.stdout)
    } catch {
      return res.status(502).json({ error: 'Respons format YouTube tidak valid' })
    }

    const videoByHeight = new Map()
    for (const format of info.formats || []) {
      if (!format.height || format.vcodec === 'none') continue
      const ext = format.ext === 'mp4' ? 'mp4' : format.ext
      if (!['mp4', 'webm'].includes(ext)) continue
      const height = Number(format.height)
      const score = scoreVideoFormat(format)
      const current = videoByHeight.get(height)
      if (!current || score > current.score) {
        videoByHeight.set(height, {
          score,
          formatId: format.format_id,
          height,
          ext,
          size: format.filesize || format.filesize_approx || null,
          hasAudio: Boolean(format.acodec && format.acodec !== 'none'),
          vcodec: format.vcodec?.startsWith('avc1') ? 'avc1' : format.vcodec || null,
        })
      }
    }

    const audioByAbr = new Map()
    for (const format of info.formats || []) {
      if (format.vcodec !== 'none' || format.acodec === 'none' || !format.abr) continue
      if (String(format.format_id).includes('-drc')) continue
      const abr = Math.round(Number(format.abr))
      const current = audioByAbr.get(abr)
      if (!current || (format.ext === 'm4a' && current.ext !== 'm4a')) {
        audioByAbr.set(abr, {
          formatId: format.format_id,
          abr,
          ext: format.ext || 'm4a',
          size: format.filesize || format.filesize_approx || null,
        })
      }
    }

    res.json({
      title: info.title,
      thumbnail: info.thumbnail,
      duration: info.duration,
      author: {
        nickname: info.uploader || info.channel || '',
        unique_id: String(info.uploader_id || info.channel || info.uploader || '').replace(/^@/, ''),
        avatar: null,
      },
      video: [...videoByHeight.values()]
        .map((format) => {
          const copy = { ...format }
          delete copy.score
          return copy
        })
        .sort((a, b) => b.height - a.height),
      audio: [...audioByAbr.values()].sort((a, b) => b.abr - a.abr),
    })
  })

  app.post('/api/youtube/download', async (req, res) => {
    const url = req.body?.url
    const formatId = String(req.body?.formatId || '').trim()
    const kind = req.body?.kind === 'audio' ? 'audio' : 'video'
    const container = kind === 'audio' ? (req.body?.container === 'mp3' ? 'mp3' : 'm4a') : 'mp4'
    const hasAudio = Boolean(req.body?.hasAudio)
    if (
      !isSingleYouTubeVideoUrl(url) ||
      !formatId ||
      formatId.length > 64 ||
      !/^[A-Za-z0-9_][A-Za-z0-9_+.,-]*$/.test(formatId)
    ) {
      return res.status(400).json({ error: 'Permintaan download tidak valid' })
    }

    const runId = crypto.randomUUID().replaceAll('-', '').slice(0, 16)
    const outputDir = path.join(downloadsDir, 'youtube', runId)
    const cleanup = () => {
      fs.remove(outputDir).catch(() => {})
    }

    try {
      await fs.ensureDir(outputDir)
      const marker = YTDLP_FILE_MARKER
      const args = [
        '--no-warnings',
        '--no-playlist',
        '--newline',
        '-o',
        path.join(outputDir, '%(title)s [%(id)s].%(ext)s'),
        '--print',
        `after_move:${marker}%(filepath)s`,
      ]

      if (kind === 'audio') {
        args.push('-f', formatId, '-x', '--audio-format', container)
        if (container === 'mp3') args.push('--audio-quality', '0')
      } else {
        const selector = formatId.includes('+')
          ? formatId
          : hasAudio
            ? formatId
            : `${formatId}+bestaudio[ext=m4a]/bestaudio/bestvideo[ext=mp4]+bestaudio[ext=m4a]/best[ext=mp4]/best`
        args.push('-f', selector, '--merge-output-format', container)
      }
      args.push('--', url)

      const run = await runYouTubeYtDlp(args, {
        timeoutMs: 270 * 1000,
        proxyAttemptTimeoutMs: 120 * 1000,
      })
      if (run.code !== 0) {
        cleanup()
        return res.status(502).json({
          error: formatYtDlpError(run, 'Gagal mengunduh YouTube'),
        })
      }

      const root = path.resolve(outputDir)
      const resolveInsideRoot = (value) => {
        if (!value) return null
        const absolute = path.resolve(value)
        if (absolute !== root && !absolute.startsWith(root + path.sep)) return null
        return absolute
      }

      let finalPath = null
      for (const reported of [...(run.files || [])].reverse()) {
        const candidate = resolveInsideRoot(reported)
        if (candidate && (await fs.pathExists(candidate))) {
          finalPath = candidate
          break
        }
      }

      if (!finalPath) {
        const videoId = getYouTubeVideoId(url)
        const names = await fs.readdir(outputDir)
        const candidates = []
        for (const name of names) {
          if (name.endsWith('.part') || name.endsWith('.ytdl')) continue
          const filePath = path.join(outputDir, name)
          const fileStat = await fs.stat(filePath).catch(() => null)
          if (!fileStat?.isFile()) continue
          if (videoId && !name.includes(`[${videoId}]`)) continue
          candidates.push({ filePath, time: fileStat.mtimeMs })
        }
        candidates.sort((a, b) => b.time - a.time)
        finalPath = candidates[0]?.filePath || null
      }

      if (!finalPath || !(await fs.pathExists(finalPath))) {
        cleanup()
        return res.status(502).json({ error: 'File hasil download tidak ditemukan' })
      }

      const finalExt = path.extname(finalPath).toLowerCase()
      if (kind === 'video' && ['.mp3', '.m4a', '.aac', '.wav', '.ogg', '.opus', '.flac'].includes(finalExt)) {
        cleanup()
        return res.status(502).json({
          error: 'Format video yang dipilih tidak tersedia. Coba format lain.',
        })
      }
      if (kind === 'audio' && ['.mp4', '.webm', '.mkv', '.mov'].includes(finalExt)) {
        cleanup()
        return res.status(502).json({
          error: 'Format audio yang dipilih tidak tersedia. Coba format lain.',
        })
      }

      const name = path.basename(finalPath)
      const fileStat = await fs.stat(finalPath)
      const asciiName =
        name.replace(/[^\x20-\x7E]/g, '_').replace(/["\\\r\n]/g, '_') ||
        `youtube-${kind}${finalExt}`
      res.status(200)
      res.setHeader('Content-Type', guessContentType(finalPath, 'application/octet-stream'))
      res.setHeader('Content-Length', String(fileStat.size))
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${asciiName}"; filename*=UTF-8''${encodeURIComponent(name)}`,
      )
      res.setHeader('X-Download-Name', encodeURIComponent(name))
      res.setHeader('Cache-Control', 'no-store')
      res.on('close', cleanup)

      const stream = fs.createReadStream(finalPath)
      stream.on('error', () => {
        cleanup()
        if (!res.headersSent) res.status(502).json({ error: 'Gagal membaca file hasil download' })
        else res.destroy()
      })
      stream.pipe(res)
    } catch (error) {
      cleanup()
      res.status(error.status || 502).json({
        error: error.message || 'Gagal mengunduh YouTube',
      })
    }
  })

  app.post('/api/zip', async (req, res) => {
    const rawFiles = Array.isArray(req.body?.files) ? req.body.files : []
    if (!rawFiles.length) {
      return res.status(400).json({ error: 'Daftar file tidak valid' })
    }
    if (rawFiles.length > 100) {
      return res.status(400).json({ error: 'Terlalu banyak file untuk dibuat ZIP' })
    }

    const entries = []
    for (const [index, item] of rawFiles.entries()) {
      const rawUrl = typeof item === 'string' ? item : item?.url
      if (!isAllowedMediaUrl(rawUrl)) {
        return res.status(403).json({ error: 'URL media tidak diizinkan' })
      }
      const rawName = typeof item === 'object' && item?.name ? String(item.name) : ''
      let safeName = path.posix.basename(rawName.replaceAll('\\', '/').trim())
      safeName = safeName.replace(/[\x00-\x1f\x7f]/g, '').replace(/^\.+/, '')
      if (!safeName) safeName = `file-${index + 1}`
      entries.push({ url: rawUrl, name: safeName })
    }

    const requestedName = typeof req.body?.name === 'string' ? req.body.name : 'download.zip'
    let zipName = path.posix
      .basename(requestedName.replaceAll('\\', '/'))
      .replace(/[\r\n"]/g, '_')
      .trim()
    if (!zipName) zipName = 'download.zip'
    if (!/\.zip$/i.test(zipName)) zipName = `${zipName}.zip`

    setZipHeaders(res, zipName)
    const archive = archiver('zip', { zlib: { level: 9 } })
    let failed = false
    archive.on('error', (error) => {
      console.error('Archive error:', error)
      failed = true
      if (!res.headersSent) res.status(500).json({ error: 'Gagal membuat ZIP' })
      else res.destroy()
    })
    archive.on('warning', (error) => {
      console.warn('Archive warning:', error?.message || error)
    })
    archive.pipe(res)

    try {
      for (const entry of entries) {
        if (failed) break
        const { response: upstream } = await fetchAllowedMedia(entry.url)
        if (!upstream.ok || !upstream.body) {
          try {
            await upstream.body?.cancel()
          } catch {}
          throw new Error(`Gagal mengambil ${entry.name} (HTTP ${upstream.status})`)
        }
        archive.append(Readable.fromWeb(upstream.body), { name: entry.name })
      }
      if (!failed) {
        await archive.finalize()
        await new Promise((resolve) => {
          if (res.writableFinished) return resolve()
          res.once('finish', resolve)
          res.once('close', resolve)
        })
      }
    } catch (error) {
      console.error('Archive remote error:', error)
      if (!failed) {
        failed = true
        if (typeof archive.abort === 'function') archive.abort()
      }
      if (!res.headersSent) res.status(502).json({ error: 'Gagal membuat file ZIP' })
      else res.destroy()
    }
  })

  app.get('/api/zip', async (req, res, next) => {
    try {
      const relativePath = sanitizeRelativePath(req.query.path)
      if (!relativePath) return res.status(400).json({ error: 'Path tidak valid' })

      const root = path.resolve(downloadsDir)
      const target = path.resolve(root, relativePath)
      if (target !== root && !target.startsWith(root + path.sep)) {
        return res.status(403).json({ error: 'Akses ditolak' })
      }

      const stat = await fs.stat(target).catch(() => null)
      if (stat?.isDirectory()) {
        const zipName = `${path.basename(target)}.zip`
        setZipHeaders(res, zipName)
        const archive = archiver('zip', { zlib: { level: 9 } })
        archive.on('error', (error) => {
          console.error('Archive error:', error)
          if (!res.headersSent) res.status(500).json({ error: 'Gagal membuat ZIP' })
          else res.destroy()
        })
        archive.pipe(res)
        archive.directory(target, false)
        archive.finalize()
        return
      }

      if (!blobConfigured) {
        return res.status(404).json({ error: 'Folder tidak ditemukan' })
      }

      const prefix = `downloads/${relativePath}/`
      const blobs = await listAllBlobs(prefix)
      if (!blobs.length) {
        return res.status(404).json({ error: 'Folder tidak ditemukan' })
      }

      const zipName = `${path.posix.basename(relativePath)}.zip`
      setZipHeaders(res, zipName)
      const archive = archiver('zip', { zlib: { level: 9 } })
      let failed = false
      archive.on('error', (error) => {
        console.error('Archive error:', error)
        failed = true
        if (!res.headersSent) res.status(500).json({ error: 'Gagal membuat ZIP' })
        else res.destroy()
      })
      archive.pipe(res)

      try {
        for (const blob of blobs) {
          if (failed) break
          const entryName = blob.pathname.slice(prefix.length)
          if (!entryName) continue
          const result = await fetchBlobWithAccess(blob.pathname)
          if (!result?.stream) continue
          archive.append(Readable.fromWeb(result.stream), { name: entryName })
        }
        if (!failed) await archive.finalize()
      } catch (error) {
        console.error('Archive error:', error)
        if (!res.headersSent) res.status(500).json({ error: 'Gagal membuat ZIP' })
        else res.destroy()
      }
    } catch (error) {
      next(error)
    }
  })

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Endpoint tidak ditemukan' })
  })

  app.use((error, _req, res, _next) => {
    const status = error.status || error.statusCode || 500
    if (res.headersSent) {
      res.destroy()
      return
    }
    res.status(status).json({ error: error.message || 'Internal server error' })
  })

  return app
}

export default createGateway
