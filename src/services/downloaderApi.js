export const API_URL =
  import.meta.env.VITE_API_URL ||
  (['localhost', '127.0.0.1'].includes(window.location.hostname)
    ? 'http://localhost:3000'
    : '')

const FORMATS_TIMEOUT_MS = 140 * 1000
const DOWNLOAD_TIMEOUT_MS = 310 * 1000

export function fileUrl(path) {
  if (!path) return null
  if (/^https?:\/\//i.test(path)) return path
  const relative = String(path).replace(/^downloads[\\/]/, '').replaceAll('\\', '/')
  return `${API_URL}/api/files/${relative.split('/').map(encodeURIComponent).join('/')}`
}

export function proxyMediaUrl(url, name = '') {
  if (!url) return null
  if (!/^https?:\/\//i.test(url)) return url
  const params = new URLSearchParams({ url })
  if (name) params.set('name', name)
  return `${API_URL}/api/media?${params.toString()}`
}

export function mediaFileUrl(file) {
  if (!file) return null
  const rawPath = file.path || file.filePath || file.filename || ''
  const name = String(rawPath).replaceAll('\\', '/').split('/').pop() || ''
  if (file.sourceUrl) return proxyMediaUrl(file.sourceUrl, name)
  return fileUrl(rawPath)
}

function timeoutSignal(ms) {
  return typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function'
    ? AbortSignal.timeout(ms)
    : undefined
}

function createDownloadError(message, { status = 0, retryable = true } = {}) {
  const error = new Error(message)
  error.status = status
  error.retryable = retryable
  return error
}

function isHtmlOrGatewayText(text) {
  return /<!doctype|<html|<head|<body|bad gateway|service unavailable|gateway timeout|internal server error|request entity too large|error occurred while trying to proxy/i.test(
    text,
  )
}

function isRetryableStatus(status) {
  return status === 408 || status === 425 || status === 429 || status >= 500
}

function friendlyHttpError(status, serverMessage, fallback) {
  const raw = typeof serverMessage === 'string' ? serverMessage.trim() : ''
  const message = raw && raw.length <= 300 && !isHtmlOrGatewayText(raw) ? raw : ''
  if (message) return message
  if (status === 429) {
    return 'Terlalu banyak permintaan dalam waktu singkat. Tunggu beberapa menit lalu coba lagi.'
  }
  if (status === 408 || status === 504) {
    return 'Server terlalu lama merespons. Coba lagi atau pilih kualitas yang lebih rendah.'
  }
  if (status === 413) {
    return 'File terlalu besar untuk diproses server. Coba pilih kualitas yang lebih rendah.'
  }
  if (status === 404) return 'Konten atau file yang diminta tidak ditemukan.'
  if (status >= 500) return 'Server sedang sibuk atau mengalami kendala. Coba lagi beberapa saat lagi.'
  return fallback
}

function mapNetworkError(error) {
  if (error?.name === 'TimeoutError' || error?.name === 'AbortError') {
    return createDownloadError(
      'Permintaan terlalu lama sehingga dihentikan. Coba lagi atau pilih kualitas yang lebih rendah.',
    )
  }
  return createDownloadError(
    'Tidak dapat terhubung ke server. Periksa koneksi internet lalu coba lagi.',
  )
}

async function readResponsePayload(response) {
  const text = await response.text().catch(() => '')
  if (!text) return { data: null, text: '' }
  try {
    return { data: JSON.parse(text), text }
  } catch {
    return { data: null, text }
  }
}

async function requestJson(url, options, fallback) {
  let response
  try {
    response = await fetch(url, options)
  } catch (error) {
    throw mapNetworkError(error)
  }
  const { data, text } = await readResponsePayload(response)
  if (!response.ok) {
    const serverMessage = data?.error || data?.message || text
    throw createDownloadError(friendlyHttpError(response.status, serverMessage, fallback), {
      status: response.status,
      retryable: isRetryableStatus(response.status),
    })
  }
  if (!data || typeof data !== 'object') {
    throw createDownloadError('Respons server tidak dapat dibaca. Coba lagi beberapa saat lagi.')
  }
  return data
}

async function fetchBlob(url, options, fallback, timeoutMs = DOWNLOAD_TIMEOUT_MS) {
  let response
  try {
    response = await fetch(url, { ...options, signal: timeoutSignal(timeoutMs) })
  } catch (error) {
    throw mapNetworkError(error)
  }
  if (!response.ok) {
    const { data, text } = await readResponsePayload(response)
    const serverMessage = data?.error || data?.message || text
    throw createDownloadError(friendlyHttpError(response.status, serverMessage, fallback), {
      status: response.status,
      retryable: isRetryableStatus(response.status),
    })
  }
  let blob
  try {
    blob = await response.blob()
  } catch (error) {
    throw mapNetworkError(error)
  }
  if (!blob || blob.size === 0) {
    throw createDownloadError('File yang diterima kosong. Coba lagi beberapa saat lagi.')
  }
  return blob
}

export async function analyzeVideo(url) {
  return requestJson(
    `${API_URL}/api/analyze?url=${encodeURIComponent(url)}`,
    { signal: timeoutSignal(FORMATS_TIMEOUT_MS) },
    'Gagal menganalisis URL',
  )
}

export async function downloadVideo(url, options = {}) {
  return requestJson(
    `${API_URL}/api/download`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url, downloadFiles: true, options }),
      signal: timeoutSignal(DOWNLOAD_TIMEOUT_MS),
    },
    'Gagal mengunduh video',
  )
}

export async function getYouTubeFormats(url) {
  return requestJson(
    `${API_URL}/api/youtube/formats`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url }),
      signal: timeoutSignal(FORMATS_TIMEOUT_MS),
    },
    'Gagal membaca format YouTube',
  )
}

export async function downloadMediaFile(url, fallback = 'Gagal mengunduh file.') {
  return fetchBlob(url, {}, fallback)
}

export async function downloadZipBlob({ files = null, name = 'download', folder = '' } = {}) {
  if (Array.isArray(files) && files.length) {
    return fetchBlob(
      `${API_URL}/api/zip`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ files, name }),
      },
      'Gagal membuat file ZIP.',
    )
  }
  if (!folder) {
    throw createDownloadError('Folder foto tidak ditemukan.', { retryable: false })
  }
  return fetchBlob(
    `${API_URL}/api/zip?path=${encodeURIComponent(folder)}`,
    {},
    'Gagal membuat file ZIP.',
  )
}

function filenameFromResponse(response, fallback) {
  const encodedName = response.headers.get('x-download-name')
  if (encodedName) {
    try {
      return decodeURIComponent(encodedName)
    } catch {
      return encodedName
    }
  }
  const disposition = response.headers.get('content-disposition') || ''
  const starMatch = disposition.match(/filename\*=UTF-8''([^;]+)/i)
  if (starMatch) {
    try {
      return decodeURIComponent(starMatch[1].trim())
    } catch {
      return starMatch[1].trim()
    }
  }
  const plainMatch = disposition.match(/filename="?([^";]+)"?/i)
  if (plainMatch) return plainMatch[1].trim()
  return fallback
}

export async function downloadYouTubeFormat(url, formatId, kind, container, hasAudio = false) {
  let response
  try {
    response = await fetch(`${API_URL}/api/youtube/download`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url, formatId, kind, container, hasAudio }),
      signal: timeoutSignal(DOWNLOAD_TIMEOUT_MS),
    })
  } catch (error) {
    throw mapNetworkError(error)
  }

  const contentType = response.headers.get('content-type') || ''
  if (!response.ok) {
    const { data, text } = await readResponsePayload(response)
    const serverMessage = data?.error || data?.message || text
    throw createDownloadError(friendlyHttpError(response.status, serverMessage, 'Gagal mengunduh YouTube'), {
      status: response.status,
      retryable: isRetryableStatus(response.status),
    })
  }

  if (contentType.includes('application/json')) {
    let data = null
    try {
      data = await response.json()
    } catch {
      data = null
    }
    if (!data?.path) {
      throw createDownloadError('Hasil download tidak lengkap. Coba lagi beberapa saat lagi.')
    }
    const blob = await fetchBlob(
      fileUrl(data.path),
      {},
      'File hasil download belum tersedia. Coba unduh ulang.',
    )
    return { blob, name: data.name || `youtube-${kind}.${container}` }
  }

  let blob
  try {
    blob = await response.blob()
  } catch (error) {
    throw mapNetworkError(error)
  }
  if (!blob || blob.size === 0) {
    throw createDownloadError('File yang diterima kosong. Coba lagi beberapa saat lagi.')
  }
  const fallbackName = `youtube-${kind}.${container}`
  return { blob, name: filenameFromResponse(response, fallbackName) }
}
