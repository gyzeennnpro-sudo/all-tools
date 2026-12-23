import { useEffect, useState } from 'react'
import { CloseIcon, ToolCardIcon } from './Icons'
import { downloadVideo } from '../services/downloaderApi'

function utf8ToBase64(str) {
  const bytes = new TextEncoder().encode(str)
  let binary = ''
  bytes.forEach((b) => {
    binary += String.fromCharCode(b)
  })
  return btoa(binary)
}

function base64ToUtf8(b64) {
  const binary = atob(b64)
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0))
  return new TextDecoder().decode(bytes)
}

function generateSecurePassword(length) {
  const len = Math.min(64, Math.max(6, Number(length) || 16))
  const charset =
    'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!@#$%^&*_-+='
  const arr = new Uint32Array(len)
  crypto.getRandomValues(arr)
  return Array.from(arr, (x) => charset[x % charset.length]).join('')
}

export function ToolModal({ tool, onClose }) {
  const [input, setInput] = useState(tool?.id === 'password' ? '16' : '')
  const [mode, setMode] = useState('encode')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState(null)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (!tool) return
    const handleKey = (e) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [tool, onClose])

  if (!tool) return null

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setCopied(false)

    const trimmed = input.trim()
    if (!trimmed && tool.id !== 'password') {
      setError('Masukkan input terlebih dahulu sebelum memproses.')
      return
    }

    if (tool.category === 'downloader') {
      try {
        const parsed = new URL(trimmed)
        if (!['http:', 'https:'].includes(parsed.protocol)) {
          throw new Error('Invalid protocol')
        }
      } catch {
        setError('Masukkan URL valid yang diawali https:// atau http://')
        return
      }

      setLoading(true)
      try {
        const data = await downloadVideo(trimmed)
        const files = data.result?.files || []
        const videoFile =
          files.find((file) => file.type === 'video_no_watermark') ||
          files.find((file) => file.type === 'video_watermark') ||
          files.find((file) => file.path?.toLowerCase().endsWith('.mp4'))
        const fileUrl = videoFile?.path
          ? `${import.meta.env.VITE_API_URL || 'http://localhost:3000'}/api/files/${videoFile.path.replace(/^downloads[\\/]/, '').replaceAll('\\', '/')}`
          : null
        setResult({
          type: 'preview',
          title: data.result?.metadata?.title || `${tool.name} Siap`,
          meta: `Format ${tool.badge} • ${trimmed}`,
          note: fileUrl ? 'Video berhasil diproses.' : 'Download selesai, tetapi file MP4 tidak ditemukan.',
          downloadUrl: fileUrl,
        })
      } catch (submitError) {
        setError(submitError.message)
      } finally {
        setLoading(false)
      }
      return
    }

    if (tool.id === 'json-fmt') {
      try {
        const parsed = JSON.parse(trimmed)
        setResult({ type: 'text', text: JSON.stringify(parsed, null, 2) })
      } catch (err) {
        setError(`JSON tidak valid: ${err.message}`)
      }
      return
    }

    if (tool.id === 'base64') {
      try {
        const output =
          mode === 'encode' ? utf8ToBase64(trimmed) : base64ToUtf8(trimmed)
        setResult({ type: 'text', text: output })
      } catch {
        setError('Input Base64 tidak valid untuk di-decode.')
      }
      return
    }

    if (tool.id === 'password') {
      const len = Number(trimmed || 16)
      if (Number.isNaN(len) || len < 6 || len > 64) {
        setError('Panjang password harus antara 6 sampai 64 karakter.')
        return
      }
      setResult({ type: 'text', text: generateSecurePassword(len) })
      return
    }

    if (tool.id === 'brat') {
      setResult({ type: 'brat', text: trimmed })
      return
    }

    if (tool.id === 'quote') {
      setResult({ type: 'quote', text: trimmed })
    }
  }

  const handleCopy = async (text) => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    } catch {
      setError('Gagal menyalin ke clipboard.')
    }
  }

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="tool-modal-title"
      onClick={onClose}
    >
      <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="modal-title-group">
            <span className="modal-icon-box">
              <ToolCardIcon name={tool.icon} className="modal-tool-icon" />
            </span>
            <div>
              <h3 id="tool-modal-title">{tool.name}</h3>
              <p className="modal-subtitle">{tool.description}</p>
            </div>
          </div>
          <button
            type="button"
            className="icon-close-btn"
            onClick={onClose}
            aria-label="Tutup jendela tool"
          >
            <CloseIcon className="close-svg" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="modal-form">
          {tool.id === 'base64' && (
            <div className="segmented-row" role="group" aria-label="Mode Base64">
              <button
                type="button"
                className={`seg-btn ${mode === 'encode' ? 'is-active' : ''}`}
                onClick={() => setMode('encode')}
              >
                Encode
              </button>
              <button
                type="button"
                className={`seg-btn ${mode === 'decode' ? 'is-active' : ''}`}
                onClick={() => setMode('decode')}
              >
                Decode
              </button>
            </div>
          )}

          <label className="field-label" htmlFor="tool-input">
            {tool.inputLabel}
          </label>
          {tool.id === 'json-fmt' || tool.id === 'quote' || tool.id === 'base64' ? (
            <textarea
              id="tool-input"
              className="tool-textarea"
              rows={4}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={tool.placeholder}
            />
          ) : (
            <input
              id="tool-input"
              className="tool-input"
              type={tool.id === 'password' ? 'number' : 'text'}
              min={tool.id === 'password' ? 6 : undefined}
              max={tool.id === 'password' ? 64 : undefined}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={tool.placeholder}
            />
          )}

          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}

          <button type="submit" className="primary-submit-btn" disabled={loading}>
            {loading ? 'Memproses...' : tool.actionLabel}
          </button>
        </form>

        {result && result.type === 'text' && (
          <div className="result-box">
            <div className="result-top">
              <span>Hasil</span>
              <button
                type="button"
                className="copy-btn"
                onClick={() => handleCopy(result.text)}
              >
                {copied ? 'Tersalin' : 'Salin'}
              </button>
            </div>
            <pre className="result-pre">{result.text}</pre>
          </div>
        )}

        {result && result.type === 'preview' && (
          <div className="result-box">
            <div className="result-top">
              <span>{result.title}</span>
              <span className="mini-badge">{tool.badge}</span>
            </div>
            <p className="result-meta">{result.meta}</p>
            <p className="result-note">{result.note}</p>
            {result.downloadUrl && (
              <a
                className="primary-submit-btn"
                href={result.downloadUrl}
                target="_blank"
                rel="noreferrer"
              >
                Buka / Download
              </a>
            )}
          </div>
        )}

        {result && result.type === 'brat' && (
          <div className="brat-preview" aria-label="Preview stiker brat">
            <span>{result.text}</span>
          </div>
        )}

        {result && result.type === 'quote' && (
          <div className="quote-preview" aria-label="Preview kartu kutipan">
            <p>“{result.text}”</p>
            <span>All Tools GYZN</span>
          </div>
        )}
      </div>
    </div>
  )
}
