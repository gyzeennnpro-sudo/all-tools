import { useEffect, useState } from 'react'
import { downloadVideo } from '../services/downloaderApi'
import gyzenIcon from '../assets/gyzen-icon.png'

const API_URL =
  import.meta.env.VITE_API_URL || 'http://localhost:3000'

function formatCount(value) {
  const number = Number(value) || 0
  if (number >= 1000000) return `${(number / 1000000).toFixed(1)}JT`
  if (number >= 1000) return `${(number / 1000).toFixed(1)}K`
  return String(number)
}

function fileUrl(path) {
  if (!path) return null
  const relative = path
    .replace(/^downloads[\\/]/, '')
    .replaceAll('\\', '/')
  return `${API_URL}/api/files/${relative}`
}

function formatDuration(seconds) {
  const value = Number(seconds) || 0
  const minutes = Math.floor(value / 60)
  const rest = value % 60
  return `${minutes}:${String(rest).padStart(2, '0')}`
}

function formatBytes(bytes) {
  if (!bytes) return ''
  if (bytes >= 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${bytes} B`
}

function FormatCard({ file, label, duration, selected, onSelect }) {
  const [size, setSize] = useState('')

  useEffect(() => {
    if (!file?.url) return

    let active = true
    fetch(file.url, { method: 'HEAD' })
      .then((response) => {
        if (active && response.ok) {
          setSize(formatBytes(Number(response.headers.get('content-length'))))
        }
      })
      .catch(() => {})

    return () => {
      active = false
    }
  }, [file?.url])

  const extension = file.type === 'audio' ? 'MP3' : 'MP4'

  return (
    <button
      type="button"
      className={`format-card ${selected ? 'is-selected' : ''}`}
      onClick={onSelect}
      aria-pressed={selected}
    >
      <span className="format-radio" aria-hidden="true" />
      <span className="format-icon">{extension}</span>
      <span className="format-copy">
        <strong>{label}</strong>
        <small>
          {duration ? `${formatDuration(duration)} • ` : ''}
          {size || extension}
        </small>
      </span>
    </button>
  )
}

export default function TiktokDownloaderPage() {
  const [url, setUrl] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState(null)
  const [selectedFormat, setSelectedFormat] = useState('')
  const [zipping, setZipping] = useState(false)

  const handleSubmit = async (event) => {
    event.preventDefault()
    setError('')
    setResult(null)

    try {
      const parsed = new URL(url.trim())
      if (!['http:', 'https:'].includes(parsed.protocol)) throw new Error()
    } catch {
      setError('Masukkan URL TikTok yang diawali http:// atau https://')
      return
    }

    setLoading(true)
    try {
      const response = await downloadVideo(url.trim())
      setResult(response.result || null)
      const firstFormat = (response.result?.files || []).find(
        (file) => file.type?.startsWith('video_') || file.type === 'audio',
      )
      setSelectedFormat(firstFormat?.type || '')
      if (!response.result) setError('Galion tidak mengembalikan hasil.')
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setLoading(false)
    }
  }

  const metadata = result?.metadata || {}
  const author = metadata.author || {}
  const stats = metadata.statistics || {}
  const files = (result?.files || []).map((file) => ({
    ...file,
    url: fileUrl(file.path),
  }))
  const cover = files.find((file) => file.type === 'cover')
  const imageFiles = files.filter((file) => file.type?.startsWith('image_'))
  const formatFiles = files.filter(
    (file) => file.type?.startsWith('video_') || file.type === 'audio',
  )
  const selectedFile =
    formatFiles.find((file) => file.type === selectedFormat) || formatFiles[0]

  const downloadPhotoZip = async () => {
    if (!imageFiles.length || zipping) return
    setZipping(true)

    try {
      for (const image of imageFiles) {
        const link = document.createElement('a')
        link.href = image.url
        link.download = image.path.split(/[\\/]/).pop() || 'tiktok-photo.jpg'
        link.target = '_blank'
        document.body.appendChild(link)
        link.click()
        link.remove()
        await new Promise((resolve) => setTimeout(resolve, 250))
      }
    } finally {
      setZipping(false)
    }
  }

  return (
    <main className="downloader-page">
      <header className="downloader-page-header">
        <a className="page-back" href="/" aria-label="Kembali">←</a>
        <h1>TikTok Downloader</h1>
      </header>

      <img className="gyzen-page-icon" src={gyzenIcon} alt="Gyzen" />

      <form id="tiktok-download-form" className="downloader-search" onSubmit={handleSubmit}>
        <input
          value={url}
          onChange={(event) => setUrl(event.target.value)}
          placeholder="Tempel URL video TikTok"
          aria-label="URL video TikTok"
        />
      </form>

      <button
        className="search-button"
        type="submit"
        form="tiktok-download-form"
        disabled={loading}
      >
        {loading ? 'Memproses...' : 'Download'}
      </button>

      {error && <p className="downloader-error" role="alert">{error}</p>}

      {result && (
        <section className="downloader-result">
          {imageFiles.length > 0 ? (
            <div className="tiktok-photo-layout">
              <div className="downloader-profile photo-profile">
                {author.avatar ? <img src={author.avatar} alt="" /> : <span>{(author.unique_id || 'T')[0].toUpperCase()}</span>}
                <div>
                  <strong>{author.nickname || author.unique_id || 'unknown'}</strong>
                  <p>@{author.unique_id || 'unknown'}</p>
                </div>
              </div>

              <div className="photo-actions">
                <button type="button" onClick={downloadPhotoZip}>
                  <span className="photo-action-icon">▣</span>
                  <span>{zipping ? 'Menyiapkan...' : 'Download all items as ZIP'}<small>HD, no watermark</small></span>
                </button>
                <button type="button" disabled>
                  <span className="photo-action-icon">▷</span>
                  <span>Download as video<small>Convert your slides as MP4</small></span>
                </button>
                {formatFiles.find((file) => file.type === 'audio') && (
                  <a href={formatFiles.find((file) => file.type === 'audio').url} download target="_blank" rel="noreferrer">
                    <span className="photo-action-icon">♫</span>
                    <span>Download MP3</span>
                  </a>
                )}
              </div>

              <div className="photo-slides">
                {imageFiles.map((image, index) => (
                  <div className="photo-slide" key={image.path}>
                    <img src={image.url} alt={`Slide ${index + 1}`} />
                    <span className="photo-count">{String(index + 1).padStart(2, '0')}/{String(imageFiles.length).padStart(2, '0')}</span>
                    <a className="photo-download-slide" href={image.url} download target="_blank" rel="noreferrer">
                      ↓ <span>Download this slide</span>
                    </a>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <>
              {selectedFile?.type?.startsWith('video_') && selectedFile.url ? (
                <video className="downloader-video-preview" src={selectedFile.url} poster={cover?.url} controls playsInline preload="metadata" />
              ) : (
                cover?.url && <img className="downloader-cover downloader-cover-preview" src={cover.url} alt="Thumbnail video" />
              )}

              <div className="downloader-profile">
                {author.avatar ? <img src={author.avatar} alt="" /> : <span>{(author.unique_id || 'T')[0].toUpperCase()}</span>}
                <div>
                  <strong>@{author.unique_id || 'unknown'}</strong>
                  {author.nickname && <p>{author.nickname}</p>}
                </div>
              </div>
              {metadata.title && <p className="downloader-caption">{metadata.title}</p>}
              <div className="downloader-stats">
                <div><strong>{formatCount(stats.plays)}</strong><span>PLAYS</span></div>
                <div><strong>{formatCount(stats.likes)}</strong><span>LIKES</span></div>
                <div><strong>{formatCount(stats.comments)}</strong><span>KOMEN</span></div>
                <div><strong>{formatCount(stats.shares)}</strong><span>SHARE</span></div>
              </div>
              <div className="format-picker">
                <div className="format-picker-heading">
                  <div><span>PILIH FORMAT</span><small>Pilih kualitas yang ingin diunduh</small></div>
                  {selectedFile && <b>{selectedFile.type === 'audio' ? 'MP3' : 'MP4'}</b>}
                </div>
                <div className="format-picker-grid">
                  {formatFiles.map((file) => {
                    const label = file.type === 'video_no_watermark' ? 'MP4 • No Watermark' : file.type === 'video_watermark' ? 'MP4 • Watermark' : 'MP3 • Audio'
                    return <FormatCard key={`${file.type}-${file.path}`} file={file} label={label} duration={metadata.duration} selected={selectedFile?.type === file.type} onSelect={() => setSelectedFormat(file.type)} />
                  })}
                </div>
                {selectedFile?.url && <a className="format-download" href={selectedFile.url} download target="_blank" rel="noreferrer">Download {selectedFile.type === 'audio' ? 'MP3' : 'MP4'}</a>}
              </div>
            </>
          )}
        </section>
      )}
    </main>
  )
}
