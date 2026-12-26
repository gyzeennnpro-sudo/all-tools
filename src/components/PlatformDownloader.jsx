import { useEffect, useState } from 'react'
import {
  downloadMediaFile,
  downloadVideo,
  downloadYouTubeFormat,
  downloadZipBlob,
  fileUrl,
  getYouTubeFormats,
  mediaFileUrl,
  proxyMediaUrl,
} from '../services/downloaderApi'
import gyzenIcon from '../assets/gyzen-icon.png'
import DownloaderError from './DownloaderError'
import DownloaderHeader from './DownloaderHeader'
import DownloaderProfile from './DownloaderProfile'

const platforms = {
  youtube: {
    title: 'YouTube Downloader',
    platformLabel: 'YouTube',
    subtitle: 'Khusus konten YouTube — unduh video atau audio MP3.',
    placeholder: 'Tempel URL video YouTube',
    error: 'Masukkan URL YouTube yang diawali http:// atau https://',
    host: ['youtube.com', 'www.youtube.com', 'youtu.be', 'm.youtube.com'],
  },
  instagram: {
    title: 'Instagram Downloader',
    platformLabel: 'Instagram',
    subtitle: 'Khusus konten Instagram — unduh foto, video, reels, dan MP3.',
    placeholder: 'Tempel URL Instagram',
    error: 'Masukkan URL Instagram yang diawali http:// atau https://',
    host: ['instagram.com', 'www.instagram.com'],
  },
}

function formatBytes(bytes) {
  const value = Number(bytes) || 0
  if (value >= 1024 * 1024) return `${(value / 1024 / 1024).toFixed(1)} MB`
  if (value >= 1024) return `${(value / 1024).toFixed(1)} KB`
  return value ? `${value} B` : ''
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

function fileNameFromPath(path, fallback = 'download') {
  return path?.replaceAll('\\', '/').split('/').pop() || fallback
}

function folderFromPath(path) {
  const normalized = (path || '').replaceAll('\\', '/')
  const index = normalized.lastIndexOf('/')
  return index === -1 ? '' : normalized.slice(0, index)
}

export default function PlatformDownloader({ platform }) {
  const config = platforms[platform]
  const [url, setUrl] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [result, setResult] = useState(null)
  const [selectedPath, setSelectedPath] = useState('')
  const [downloading, setDownloading] = useState(false)
  const [downloadingKey, setDownloadingKey] = useState('')
  const [downloadingPath, setDownloadingPath] = useState('')
  const [zipping, setZipping] = useState(false)
  const [youtubeFormats, setYoutubeFormats] = useState(null)
  const [formatTab, setFormatTab] = useState('video')
  const [analyzedUrl, setAnalyzedUrl] = useState('')

  useEffect(() => {
    document.title = `${config.title} • All Tools GYZN`
  }, [config.title])

  const clearError = () => setError(null)
  const showError = (message, { title = 'Terjadi kendala', retry = null } = {}) => {
    setError({ title, message, retry })
  }

  const analyzeUrl = async (targetUrl) => {
    clearError()
    setLoading(true)
    try {
      if (platform === 'youtube') {
        const formats = await getYouTubeFormats(targetUrl)
        if (!formats.video?.length && !formats.audio?.length) {
          throw new Error('Format YouTube tidak ditemukan untuk video ini.')
        }
        setAnalyzedUrl(targetUrl)
        setFormatTab(formats.video?.length ? 'video' : 'audio')
        setYoutubeFormats(formats)
        setResult({ metadata: {
          title: formats.title,
          thumbnail: formats.thumbnail,
          duration: formats.duration,
          author: formats.author || null,
        } })
        return
      }
      const response = await downloadVideo(targetUrl)
      const nextResult = response.result || null
      setResult(nextResult)
      const files = nextResult?.files || []
      const first = files.find((file) => {
        if (!file || typeof file !== 'object') return false
        return file.type?.startsWith('video') || file.type === 'audio' || file.type?.startsWith('image')
      })
      setSelectedPath(first?.path || '')
      if (!nextResult) throw new Error('Tidak ada hasil yang diterima dari server.')
    } catch (requestError) {
      showError(requestError.message || 'Gagal memproses link.', {
        title: platform === 'youtube' ? 'Gagal mengambil info video' : 'Gagal memproses link',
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
    setSelectedPath('')
    setDownloadingPath('')
    setYoutubeFormats(null)
    setAnalyzedUrl('')

    const targetUrl = url.trim()
    try {
      const parsed = new URL(targetUrl)
      const hostname = parsed.hostname.toLowerCase()
      if (!['http:', 'https:'].includes(parsed.protocol) ||
          !config.host.some((host) => hostname === host || hostname.endsWith(`.${host}`))) {
        throw new Error()
      }
    } catch {
      showError(config.error, { title: 'Link tidak valid' })
      return
    }

    analyzeUrl(targetUrl)
  }

  const metadata = result?.metadata || {}
  const files = (result?.files || []).map((file) => {
    if (typeof file === 'string') {
      const relative = file.replace(/^downloads[\\/]/, '').replaceAll('\\', '/')
      const ext = relative.split('.').pop()?.toLowerCase()
      return {
        path: relative,
        type: ['jpg', 'jpeg', 'png', 'webp'].includes(ext) ? 'image' : ext === 'mp3' || ext === 'm4a' ? 'audio' : 'video',
        url: fileUrl(relative),
      }
    }
    const rawPath = file.path || file.filePath || file.filename
    return { ...file, path: rawPath, url: mediaFileUrl({ ...file, path: rawPath }) }
  })
  const downloadable = files.filter((file) => file.url && (
    file.type?.startsWith('video') ||
    file.type === 'audio' ||
    file.type?.startsWith('image')
  ))
  const selected = downloadable.find((file) => file.path === selectedPath) || downloadable[0]
  const imageFiles = downloadable.filter((file) => file.type?.startsWith('image'))
  const videoFiles = downloadable.filter((file) => file.type?.startsWith('video'))
  const audioFiles = downloadable.filter((file) => file.type === 'audio')
  const nonImageFiles = downloadable.filter((file) => !file.type?.startsWith('image'))
  const isInstagramSlides = platform === 'instagram'
    && imageFiles.length > 0
    && imageFiles.length + videoFiles.length > 1
  const selectedNonImage = nonImageFiles.find((file) => file.path === selectedPath) || nonImageFiles[0]
  const cover = files.find((file) => file.type === 'cover' || file.type === 'thumbnail')
  const coverUrl = cover?.url || proxyMediaUrl(metadata.thumbnail || '')
  const title = metadata.title || metadata.caption || metadata.description || config.title
  const caption = metadata.caption || metadata.description || ''
  const isAudio = selected?.type === 'audio'
  const previewIsVideo = Boolean(selected?.type?.startsWith('video') && selected.url)
  const previewImage = selected?.type?.startsWith('image') && selected.url
    ? selected.url
    : coverUrl || (!isAudio ? selected?.url : null)

  const handleDownload = async (file = selected) => {
    if (!file?.url || downloading) return
    clearError()
    setDownloading(true)
    try {
      const blob = await downloadMediaFile(file.url)
      saveBlob(blob, fileNameFromPath(file.path, 'download'))
    } catch (requestError) {
      showError(requestError.message || 'Gagal mengunduh file.', {
        title: 'Gagal mengunduh file',
        retry: requestError.retryable === false ? null : () => handleDownload(file),
      })
    } finally {
      setDownloading(false)
    }
  }

  const handleFormatDownload = async (formatId, kind, container = kind === 'audio' ? 'm4a' : 'mp4', hasAudio = false) => {
    if (downloading) return
    const key = `${formatId}-${kind}-${container}`
    clearError()
    setDownloading(true)
    setDownloadingKey(key)
    try {
      const { blob, name } = await downloadYouTubeFormat(analyzedUrl || url.trim(), formatId, kind, container, hasAudio)
      saveBlob(blob, name || 'youtube-download')
    } catch (requestError) {
      showError(requestError.message || 'Gagal mengunduh format YouTube.', {
        title: 'Gagal mengunduh dari YouTube',
        retry: requestError.retryable === false
          ? null
          : () => handleFormatDownload(formatId, kind, container, hasAudio),
      })
    } finally {
      setDownloading(false)
      setDownloadingKey('')
    }
  }

  const downloadFile = async (file, fallbackName) => {
    if (!file?.url || downloadingPath || zipping) return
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
          name: fileNameFromPath(file.path, `instagram-slide-${index + 1}.jpg`),
        }))
      const useRemote = remoteFiles.length === imageFiles.length && remoteFiles.length > 0

      const blob = await downloadZipBlob(
        useRemote ? { files: remoteFiles, name: 'instagram' } : { folder },
      )
      const zipName = `${folder?.split('/').filter(Boolean).pop() || 'instagram'}.zip`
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
        title={config.title}
        subtitle={config.subtitle}
        platform={config.platformLabel}
      />

      <img className="gyzen-page-icon" src={gyzenIcon} alt="Gyzen" />

      <form id="platform-download-form" className="downloader-search" onSubmit={handleSubmit}>
        <input
          value={url}
          onChange={(event) => setUrl(event.target.value)}
          placeholder={config.placeholder}
          aria-label={config.title}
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
        form="platform-download-form"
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
          onRetry={error.retry && !loading && !downloading && !downloadingPath && !zipping ? error.retry : undefined}
          onDismiss={clearError}
        />
      )}

      {result && (
        <section className="downloader-result">
          {isInstagramSlides ? (
            <>
              <div className="tiktok-photo-layout">
                <DownloaderProfile author={metadata.author} fallbackName="instagram" className="photo-profile" />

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
                      <small>{String(imageFiles.length).padStart(2, '0')} foto • HD, original quality</small>
                    </span>
                  </button>
                  {audioFiles[0] && (
                    <button
                      type="button"
                      onClick={() => downloadFile(audioFiles[0], 'instagram-audio.mp3')}
                      disabled={Boolean(downloadingPath) || zipping}
                    >
                      <span className="photo-action-icon">♫</span>
                      <span>
                        {downloadingPath === audioFiles[0].path ? (
                          <>
                            <span className="loading-spinner" aria-hidden="true" />
                            Menyiapkan...
                          </>
                        ) : 'Download MP3'}
                        <small>Ekstrak audio dari slide video</small>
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
                        onClick={() => downloadFile(image, `instagram-slide-${index + 1}.jpg`)}
                        disabled={Boolean(downloadingPath) || zipping}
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

              {nonImageFiles.length > 0 && (
                <div className="format-picker">
                  <div className="format-picker-heading">
                    <div><span>PILIH FORMAT</span><small>Unduh video atau audio dari slide ini</small></div>
                    {selectedNonImage && <b>{selectedNonImage.type === 'audio' ? 'MP3' : 'MP4'}</b>}
                  </div>
                  <div className="format-picker-grid">
                    {nonImageFiles.map((file) => {
                      const audio = file.type === 'audio'
                      const sameType = nonImageFiles.filter((item) => item.type === file.type)
                      const suffix = sameType.length > 1
                        ? ` ${sameType.findIndex((item) => item.path === file.path) + 1}`
                        : ''
                      return (
                        <button
                          type="button"
                          key={`${file.type}-${file.path}`}
                          className={`format-card ${selectedNonImage?.path === file.path ? 'is-selected' : ''}`}
                          onClick={() => setSelectedPath(file.path)}
                          aria-pressed={selectedNonImage?.path === file.path}
                        >
                          <span className="format-radio" aria-hidden="true" />
                          <span className="format-icon">{audio ? 'MP3' : 'MP4'}</span>
                          <span className="format-copy">
                            <strong>{audio ? `MP3 • Audio${suffix}` : `MP4 • Video${suffix}`}</strong>
                            <small>{formatBytes(file.size) || file.type}</small>
                          </span>
                        </button>
                      )
                    })}
                  </div>
                  {selectedNonImage?.url && (
                    <button
                      type="button"
                      className="format-download"
                      onClick={() => downloadFile(selectedNonImage, selectedNonImage.type === 'audio' ? 'instagram-audio.mp3' : 'instagram-video.mp4')}
                      disabled={Boolean(downloadingPath) || zipping}
                    >
                      {downloadingPath === selectedNonImage.path ? (
                        <>
                          <span className="loading-spinner" aria-hidden="true" />
                          Menyiapkan file...
                        </>
                      ) : `Download ${selectedNonImage.type === 'audio' ? 'MP3' : 'MP4'}`}
                    </button>
                  )}
                </div>
              )}
            </>
          ) : (
            <>
              <DownloaderProfile
                author={metadata.author}
                fallbackName={platform === 'instagram' ? 'instagram' : 'youtube'}
                className="result-profile"
              />

              {previewIsVideo ? (
            <video key={selected.url} className="downloader-video-preview" src={selected.url} poster={coverUrl} controls playsInline preload="metadata" />
          ) : (
            previewImage && (
              <img
                className="downloader-cover downloader-cover-preview"
                src={previewImage}
                alt={title}
              />
            )
          )}

          <div className="platform-result-copy">
            <strong>{title}</strong>
            {caption && caption !== title && <p className="platform-result-caption">{caption}</p>}
          </div>

          {platform === 'youtube' && youtubeFormats && (
            <div className="youtube-format-table">
              <div className="youtube-format-tabs" role="tablist">
                <button type="button" className={formatTab === 'video' ? 'is-active' : ''} onClick={() => setFormatTab('video')}>▣ Video</button>
                <button type="button" className={formatTab === 'audio' ? 'is-active' : ''} onClick={() => setFormatTab('audio')}>♪ Audio</button>
              </div>
              <div className="youtube-format-header">
                <strong>File type</strong><strong>File size</strong><strong>Action</strong>
              </div>
              {formatTab === 'video' ? (
                youtubeFormats.video.map((format) => {
                  const key = `${format.formatId}-video-mp4`
                  const busy = downloadingKey === key
                  return (
                    <div className="youtube-format-row" key={format.formatId}>
                      <span>{format.height}p <small>{format.ext}</small>{format.vcodec ? <small>{format.vcodec}</small> : null}</span>
                      <span>{format.size ? formatBytes(format.size) : '-'}</span>
                      <button type="button" onClick={() => handleFormatDownload(format.formatId, 'video', 'mp4', format.hasAudio)} disabled={downloading}>
                        {busy ? (
                          <>
                            <span className="loading-spinner" aria-hidden="true" />
                            Menyiapkan...
                          </>
                        ) : '↓ Download'}
                      </button>
                    </div>
                  )
                })
              ) : (
                youtubeFormats.audio.flatMap((format) => [
                  { container: 'm4a', format },
                  { container: 'mp3', format },
                ]).map(({ container, format }) => {
                  const key = `${format.formatId}-audio-${container}`
                  const busy = downloadingKey === key
                  return (
                    <div className="youtube-format-row" key={key}>
                      <span>{format.abr}k <small>({container})</small></span>
                      <span>{format.size ? formatBytes(format.size) : '-'}</span>
                      <button type="button" onClick={() => handleFormatDownload(format.formatId, 'audio', container)} disabled={downloading}>
                        {busy ? (
                          <>
                            <span className="loading-spinner" aria-hidden="true" />
                            Menyiapkan...
                          </>
                        ) : '↓ Download'}
                      </button>
                    </div>
                  )
                })
              )}
            </div>
          )}

          {downloadable.length > 0 && (
            <div className="format-picker">
              <div className="format-picker-heading">
                <div><span>PILIH FORMAT</span><small>Pilih file yang ingin diunduh</small></div>
                {selected && <b>{isAudio ? 'MP3' : selected.type?.startsWith('image') ? 'IMAGE' : 'MP4'}</b>}
              </div>
              <div className="format-picker-grid">
                {downloadable.map((file) => {
                  const image = file.type?.startsWith('image')
                  const audio = file.type === 'audio'
                  const sameType = downloadable.filter((item) => item.type === file.type)
                  const suffix = sameType.length > 1
                    ? ` ${sameType.findIndex((item) => item.path === file.path) + 1}`
                    : ''
                  const label = image
                    ? `Image • Original${suffix}`
                    : audio
                      ? `MP3 • Audio${suffix}`
                      : `MP4 • Video${suffix}`
                  return (
                    <button
                      type="button"
                      key={`${file.type}-${file.path}`}
                      className={`format-card ${selected?.path === file.path ? 'is-selected' : ''}`}
                      onClick={() => setSelectedPath(file.path)}
                      aria-pressed={selected?.path === file.path}
                    >
                      <span className="format-radio" aria-hidden="true" />
                      <span className="format-icon">{image ? 'IMG' : audio ? 'MP3' : 'MP4'}</span>
                      <span className="format-copy"><strong>{label}</strong><small>{formatBytes(file.size) || file.type}</small></span>
                    </button>
                  )
                })}
              </div>
              {selected?.url && (
                <button
                  type="button"
                  className="format-download"
                  onClick={handleDownload}
                  disabled={downloading}
                >
                  {downloading ? (
                    <>
                      <span className="loading-spinner" aria-hidden="true" />
                      Menyiapkan file...
                    </>
                  ) : `Download ${isAudio ? 'MP3' : selected.type?.startsWith('image') ? 'Image' : 'MP4'}`}
                </button>
              )}
            </div>
          )}
            </>
          )}
        </section>
      )}
    </main>
  )
}
