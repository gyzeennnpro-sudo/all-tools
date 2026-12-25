export const API_URL =
  import.meta.env.VITE_API_URL ||
  (['localhost', '127.0.0.1'].includes(window.location.hostname)
    ? 'http://localhost:3000'
    : '')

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

export async function analyzeVideo(url) {
  const response = await fetch(
    `${API_URL}/api/analyze?url=${encodeURIComponent(url)}`,
  )
  const data = await response.json()

  if (!response.ok) {
    throw new Error(data.error || 'Gagal menganalisis URL')
  }

  return data
}

export async function downloadVideo(url, options = {}) {
  const response = await fetch(`${API_URL}/api/download`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url, downloadFiles: true, options }),
  })
  let data = null
  try {
    data = await response.json()
  } catch {
    data = null
  }

  if (!response.ok) {
    throw new Error(data?.error || 'Gagal mengunduh video')
  }

  return data
}

async function readJsonResponse(response, fallbackMessage) {
  let data = null
  try {
    data = await response.json()
  } catch {
    data = null
  }
  if (!response.ok) throw new Error(data?.error || fallbackMessage)
  if (!data) throw new Error(fallbackMessage)
  return data
}

export async function getYouTubeFormats(url) {
  const response = await fetch(`${API_URL}/api/youtube/formats`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url }),
  })
  return readJsonResponse(response, 'Gagal membaca format YouTube')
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
  const response = await fetch(`${API_URL}/api/youtube/download`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url, formatId, kind, container, hasAudio }),
  })

  if (!response.ok) {
    let data = null
    try {
      data = await response.json()
    } catch {
      data = null
    }
    throw new Error(data?.error || 'Gagal mengunduh YouTube')
  }

  const contentType = response.headers.get('content-type') || ''
  if (contentType.includes('application/json')) {
    const data = await response.json()
    if (!data?.path) throw new Error('Gagal mengunduh YouTube')
    const fileResponse = await fetch(fileUrl(data.path))
    if (!fileResponse.ok) throw new Error('File hasil download belum tersedia.')
    const blob = await fileResponse.blob()
    return { blob, name: data.name || `youtube-${kind}.${container}` }
  }

  const blob = await response.blob()
  const fallbackName = `youtube-${kind}.${container}`
  return { blob, name: filenameFromResponse(response, fallbackName) }
}
