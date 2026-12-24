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

export async function downloadYouTubeFormat(url, formatId, kind, container, hasAudio = false) {
  const response = await fetch(`${API_URL}/api/youtube/download`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url, formatId, kind, container, hasAudio }),
  })
  return readJsonResponse(response, 'Gagal mengunduh YouTube')
}
