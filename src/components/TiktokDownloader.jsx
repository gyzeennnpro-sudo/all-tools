import { useEffect, useState } from 'react'
import {
  downloadMediaFile,
  downloadVideo,
  downloadZipBlob,
  mediaFileUrl,
  proxyMediaUrl,
} from '../services/downloaderApi'
import gyzenIcon from '../assets/gyzen-icon.png'
import DownloaderError from './DownloaderError'
import DownloaderHeader from './DownloaderHeader'
import DownloaderProfile from './DownloaderProfile'

function formatCount(value) {
  const number = Number(value) || 0
  if (number >= 1000000) return `${(number / 1000000).toFixed(1)}JT`
  if (number >= 1000) return `${(number / 1000).toFixed(1)}K`
  return String(number)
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

function fileNameFromPath(path, fallback = 'download') {
  return path?.replaceAll('\\', '/').split('/').pop() || fallback
}

function folderFromPath(path) {
  const normalized = (path || '').replaceAll('\\', '/')
  const index = normalized.lastIndexOf('/')
  return index === -1 ? '' : normalized.slice(0, index)
}

function saveBlob(blob, filename) {
  const objectUrl = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = objectUrl
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(objectUrl), 1000)
}

function FormatCard({ file, label, duration, selected, onSelect }) {
  const [fetchedSize, setFetchedSize] = useState('')
  const size = file?.size ? formatBytes(Number(file.size)) : fetchedSize

  useEffect(() => {
    if (file?.size || !file?.url) return

    let active = true
    fetch(file.url, { method: 'HEAD' })
      .then((response) => {
        if (active && response.ok) {
          setFetchedSize(formatBytes(Number(response.headers.get('content-length'))))
        }
      })
      .catch(() => {})

    return () => {
      active = false
    }
  }, [file?.url, file?.size])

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

export default function TiktokDownloader() {
  const [url, setUrl] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [result, setResult] = useState(null)
  const [selectedFormat, setSelectedFormat] = useState('')
  const [zipping, setZipping] = useState(false)
  const [downloadingPath, setDownloadingPath] = useState('')

  useEffect(() => {
    document.title = 'TikTok Downloader • All Tools GYZN'
  }, [])

  const clearError = () => setError(null)
  const showError = (message, { title = 'Terjadi kendala', retry = null } = {}) => {
    setError({ title, message, retry })
  }

  const analyzeUrl = async (targetUrl) => {
    clearError()
    setLoading(true)
    try {
      const response = await downloadVideo(targetUrl)
      setResult(response.result || null)
      const firstFormat = (response.result?.files || []).find(
        (file) => file.type?.startsWith('video_') || file.type === 'audio',
      )
      setSelectedFormat(firstFormat?.type || '')
      if (!response.result) throw new Error('Server tidak mengembalikan hasil.')
    } catch (requestError) {
      showError(requestError.message || 'Gagal memproses link TikTok.', {
        title: 'Gagal memproses link',
        retry: requestError.retryable === false ? null : () => analyzeUrl(targetUrl),
      })
    } finally {
      setLoading(false)
    }
  }

  const handleSubmit = (event) => {
    event.preventDefault()
    if (loading) return
    clearError()
    setResult(null)
    setSelectedFormat('')

    const targetUrl = url.trim()
    try {
      const parsed = new URL(targetUrl)
      const hostname = parsed.hostname.toLowerCase()
      const isTikTokHost =
        hostname === 'tiktok.com' ||
        hostname.endsWith('.tiktok.com') ||
        hostname === 'vm.tiktok.com' ||
        hostname === 'vt.tiktok.com'
      if (!['http:', 'https:'].includes(parsed.protocol) || !isTikTokHost) {
        throw new Error()
      }
    } catch {
      showError('Masukkan URL TikTok yang diawali http:// atau https://', { title: 'Link tidak valid' })
      return
    }

    analyzeUrl(targetUrl)
  }

  const metadata = result?.metadata || {}
  const author = metadata.author || {}
  const stats = metadata.statistics || {}
  const files = (result?.files || []).map((file) => ({
    ...file,
    url: mediaFileUrl(file),
  }))
  const cover = files.find((file) => file.type === 'cover')
  const coverUrl = cover?.url || proxyMediaUrl(metadata.thumbnail) || null
  const imageFiles = files.filter((file) => file.type?.startsWith('image_'))
  const formatFiles = files.filter(
    (file) => file.type?.startsWith('video_') || file.type === 'audio',
  )
  const selectedFile =
    formatFiles.find((file) => file.type === selectedFormat) || formatFiles[0]
  const audioFile = formatFiles.find((file) => file.type === 'audio')

  const downloadFile = async (file, fallbackName) => {
    if (!file?.url || downloadingPath) return
    clearError()
    setDownloadingPath(file.path || file.url)
    try {
      const blob = await downloadMediaFile(file.url)
      saveBlob(blob, fileNameFromPath(file.path, fallbackName))
    } catch (requestError) {
      showError(requestError.message || 'Gagal mengunduh file.', {
        title: 'Gagal mengunduh file',
        retry: requestError.retryable === false ? null : () => downloadFile(file, fallbackName),
      })
    } finally {
      setDownloadingPath('')
    }
  }

  const downloadPhotoZip = async () => {
    if (!imageFiles.length || zipping) return
    clearError()
    setZipping(true)

    try {
      const folder = result?.outputDir || folderFromPath(imageFiles[0]?.path)
      const remoteFiles = imageFiles
        .filter((file) => file.sourceUrl)
        .map((file, index) => ({
          url: file.sourceUrl,
          name: fileNameFromPath(file.path, `tiktok-photo-${index + 1}.jpg`),
        }))
      const useRemote = remoteFiles.length === imageFiles.length && remoteFiles.length > 0

      const blob = await downloadZipBlob(
        useRemote ? { files: remoteFiles, name: 'tiktok' } : { folder },
      )
      const zipName = `${folder?.split('/').filter(Boolean).pop() || 'tiktok'}.zip`
      saveBlob(blob, zipName)
    } catch (requestError) {
      showError(requestError.message || 'Gagal membuat file ZIP.', {
        title: 'Gagal membuat file ZIP',
        retry: requestError.retryable === false ? null : () => downloadPhotoZip(),
      })
    } finally {
      setZipping(false)
    }
  }

  return (
    <main className="downloader-page">
      <DownloaderHeader
        title="TikTok Downloader"
        subtitle="Khusus konten TikTok — unduh video, foto, slideshow, dan MP3."
        platform="TikTok"
      />

      <img className="gyzen-page-icon" src={gyzenIcon} alt="Gyzen" />

      <form id="tiktok-download-form" className="downloader-search" onSubmit={handleSubmit}>
        <input
          value={url}
          onChange={(event) => setUrl(event.target.value)}
          placeholder="Tempel URL video TikTok"
          aria-label="URL video TikTok"
          disabled={loading}
        />
        {url && (
          <button
            type="button"
            className="downloader-search-clear"
            onClick={() => setUrl('')}
            disabled={loading}
            aria-label="Hapus link"
            title="Hapus link"
          >
            <svg className="downloader-search-clear-icon" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M6.5 6.5 17.5 17.5M17.5 6.5 6.5 17.5" />
            </svg>
          </button>
        )}
      </form>

      <button
        className="search-button"
        type="submit"
        form="tiktok-download-form"
        disabled={loading}
        aria-busy={loading}
      >
        {loading ? (
          <>
            <span className="loading-spinner" aria-hidden="true" />
            Memproses...
          </>
        ) : 'Download'}
      </button>

      {error && (
        <DownloaderError
          title={error.title}
          message={error.message}
          onRetry={error.retry && !loading && !downloadingPath && !zipping ? error.retry : undefined}
          onDismiss={clearError}
        />
      )}

      {result && (
        <section className="downloader-result">
          {imageFiles.length > 0 ? (
            <div className="tiktok-photo-layout">
              <DownloaderProfile author={author} fallbackName="tiktok" className="photo-profile" />

              <div className="photo-actions">
                <button type="button" onClick={downloadPhotoZip} disabled={zipping}>
                  <span className="photo-action-icon">▣</span>
                  <span>
                    {zipping ? (
                      <>
                        <span className="loading-spinner" aria-hidden="true" />
                        Menyiapkan...
                      </>
                    ) : 'Download all items as ZIP'}
                    <small>HD, no watermark</small>
                  </span>
                </button>
                <button type="button" disabled>
                  <span className="photo-action-icon">▷</span>
                  <span>Download as video<small>Convert your slides as MP4</small></span>
                </button>
                {audioFile && (
                  <button
                    type="button"
                    onClick={() => downloadFile(audioFile, 'tiktok-audio.mp3')}
                    disabled={Boolean(downloadingPath)}
                  >
                    <span className="photo-action-icon">♫</span>
                    <span>
                      {downloadingPath === audioFile.path ? (
                        <>
                          <span className="loading-spinner" aria-hidden="true" />
                          Menyiapkan...
                        </>
                      ) : 'Download MP3'}
                    </span>
                  </button>
                )}
              </div>

              <div className="photo-slides">
                {imageFiles.map((image, index) => (
                  <div className="photo-slide" key={image.path}>
                    <img src={image.url} alt={`Slide ${index + 1}`} />
                    <span className="photo-count">{String(index + 1).padStart(2, '0')}/{String(imageFiles.length).padStart(2, '0')}</span>
                    <button
                      type="button"
                      className="photo-download-slide"
                      onClick={() => downloadFile(image, `tiktok-photo-${index + 1}.jpg`)}
                      disabled={Boolean(downloadingPath)}
                    >
                      {downloadingPath === image.path ? (
                        <>
                          <span className="loading-spinner" aria-hidden="true" />
                          Menyiapkan...
                        </>
                      ) : (
                        <>↓ <span>Download this slide</span></>
                      )}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <>
              <DownloaderProfile author={author} fallbackName="tiktok" className="result-profile" />

              {selectedFile?.type?.startsWith('video_') && selectedFile.url ? (
                <video key={selectedFile.url} className="downloader-video-preview" src={selectedFile.url} poster={coverUrl} controls playsInline preload="metadata" />
              ) : (
                coverUrl && <img className="downloader-cover downloader-cover-preview" src={coverUrl} alt="Thumbnail video" />
              )}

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
                {selectedFile?.url && (
                  <button
                    type="button"
                    className="format-download"
                    onClick={() => downloadFile(selectedFile, selectedFile.type === 'audio' ? 'tiktok-audio.mp3' : 'tiktok.mp4')}
                    disabled={Boolean(downloadingPath)}
                  >
                    {downloadingPath === selectedFile.path ? (
                      <>
                        <span className="loading-spinner" aria-hidden="true" />
                        Menyiapkan file...
                      </>
                    ) : `Download ${selectedFile.type === 'audio' ? 'MP3' : 'MP4'}`}
                  </button>
                )}
              </div>
            </>
          )}
        </section>
      )}
    </main>
  )
}
