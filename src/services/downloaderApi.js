const API_URL = import.meta.env.VITE_API_URL || ''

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

export async function downloadVideo(url) {
  const response = await fetch(`${API_URL}/api/download`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url, downloadFiles: true }),
  })
  const data = await response.json()

  if (!response.ok) {
    throw new Error(data.error || 'Gagal mengunduh video')
  }

  return data
}
