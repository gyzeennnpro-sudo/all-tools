require('dotenv').config()

const path = require('path')
const { spawn } = require('child_process')
const express = require('express')
const cors = require('cors')
const { rateLimit } = require('express-rate-limit')

const app = express()
const port = Number(process.env.PORT || 3000)
const galionUrl = (process.env.GALION_URL || 'http://localhost:4444').replace(/\/$/, '')
const galionDir = path.join(__dirname, 'galion-universal-downloader')
let galionProcess

app.use(cors({ origin: process.env.CLIENT_ORIGIN || 'http://localhost:5173' }))
app.use(express.json({ limit: '1mb' }))
app.use('/api/files', express.static(path.join(galionDir, 'downloads'), {
  fallthrough: false,
  setHeaders(res, filePath) {
    if (path.extname(filePath).toLowerCase() === '.mp4') {
      res.setHeader('Content-Disposition', `attachment; filename="${path.basename(filePath)}"`)
    }
  },
}))
app.use(
  '/api',
  rateLimit({
    windowMs: Number(process.env.RATE_LIMIT_WINDOW_MS || 15 * 60 * 1000),
    limit: Number(process.env.RATE_LIMIT_MAX || 100),
    standardHeaders: 'draft-7',
    legacyHeaders: false,
  }),
)

function isValidHttpUrl(value) {
  try {
    const url = new URL(value)
    return ['http:', 'https:'].includes(url.protocol)
  } catch {
    return false
  }
}

async function galionRequest(route, options = {}) {
  const response = await fetch(`${galionUrl}${route}`, options)
  const text = await response.text()
  let body = text

  try {
    body = text ? JSON.parse(text) : null
  } catch {}

  if (!response.ok) {
    const error = new Error(body?.error || `Galion request failed (${response.status})`)
    error.status = response.status
    throw error
  }

  return body
}

async function ensureGalion() {
  try {
    await galionRequest('/api/status')
    return
  } catch {}

  galionProcess = spawn(process.execPath, ['server.js'], {
    cwd: galionDir,
    env: { ...process.env, PORT: process.env.GALION_PORT || '4444' },
    stdio: 'inherit',
  })

  for (let attempt = 0; attempt < 30; attempt += 1) {
    await new Promise((resolve) => setTimeout(resolve, 1000))
    try {
      await galionRequest('/api/status')
      return
    } catch {}
  }

  throw new Error('Galion Universal Downloader tidak berhasil mulai')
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

app.get('/api/status', async (_req, res, next) => {
  try {
    res.json(await galionRequest('/api/status'))
  } catch (error) {
    next(error)
  }
})

app.get('/api/platforms', async (_req, res, next) => {
  try {
    res.json(await galionRequest('/api/platforms'))
  } catch (error) {
    next(error)
  }
})

async function analyze(req, res, next) {
  const url = req.query.url || req.body?.url
  if (!isValidHttpUrl(url)) {
    return res.status(400).json({ error: 'URL tidak valid' })
  }

  try {
    const data = await galionRequest('/api/parse', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url }),
    })
    res.json(normalizeAnalyze(data))
  } catch (error) {
    next(error)
  }
}

app.post('/api/analyze', analyze)
app.post('/api/info', analyze)
app.get('/api/analyze', analyze)

async function download(req, res, next) {
  const url = req.query.url || req.body?.url
  if (!isValidHttpUrl(url)) {
    return res.status(400).json({ error: 'URL tidak valid' })
  }

  try {
    const response = await fetch(`${galionUrl}/api/download`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        url,
        options: req.body?.options || {},
        downloadFiles: req.body?.downloadFiles !== false,
      }),
    })

    const text = await response.text()
    const events = []
    for (const line of text.split(/\r?\n/).filter(Boolean)) {
      try {
        events.push(JSON.parse(line))
      } catch {}
    }

    const complete = events.find((event) => event.type === 'complete')
    const errorEvent = events.find((event) => event.type === 'error')
    if (!response.ok || errorEvent) {
      return res.status(response.ok ? 502 : response.status).json({
        error: errorEvent?.message || 'Galion gagal memproses download',
        events,
      })
    }

    res.json({ status: 'complete', events, result: complete?.result || null })
  } catch (error) {
    next(error)
  }
}

app.post('/api/download', download)
app.get('/api/download', download)

app.use((error, _req, res, _next) => {
  const status = error.status || 500
  res.status(status).json({ error: error.message || 'Internal server error' })
})

ensureGalion()
  .then(() => {
    app.listen(port, () => {
      console.log(`Gateway aktif di http://localhost:${port}`)
      console.log(`Galion aktif di ${galionUrl}`)
    })
  })
  .catch((error) => {
    console.error(error)
    process.exit(1)
  })

process.on('SIGINT', () => {
  if (galionProcess && !galionProcess.killed) galionProcess.kill()
  process.exit(0)
})
