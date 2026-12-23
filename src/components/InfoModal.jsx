import { useEffect, useState } from 'react'
import { CloseIcon } from './Icons'

export function InfoModal({ section, onClose }) {
  const [bugText, setBugText] = useState('')
  const [sent, setSent] = useState(false)

  useEffect(() => {
    if (!section) return
    const handleKey = (e) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [section, onClose])

  if (!section) return null

  const titles = {
    about: 'About Dev',
    bug: 'Report Bug',
    wa: 'Saluran WhatsApp',
    vvip: 'Status Akses VVIP',
  }

  const handleBugSubmit = (e) => {
    e.preventDefault()
    if (!bugText.trim()) return
    setSent(true)
    setBugText('')
  }

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="info-modal-title"
      onClick={onClose}
    >
      <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3 id="info-modal-title">{titles[section] || 'Informasi'}</h3>
          <button
            type="button"
            className="icon-close-btn"
            onClick={onClose}
            aria-label="Tutup modal informasi"
          >
            <CloseIcon className="close-svg" />
          </button>
        </div>

        {section === 'about' && (
          <div className="info-body">
            <p>
              <strong>All Tools GYZN</strong> adalah pusat utilitas cepat untuk
              downloader, maker, dan web tools ringan dalam satu antarmuka
              crimson gelap.
            </p>
            <p className="info-muted">Dikembangkan oleh GYZN.</p>
          </div>
        )}

        {section === 'bug' && (
          <form onSubmit={handleBugSubmit} className="modal-form">
            <label className="field-label" htmlFor="bug-report-input">
              Jelaskan bug atau kendala yang ditemukan
            </label>
            <textarea
              id="bug-report-input"
              className="tool-textarea"
              rows={3}
              value={bugText}
              onChange={(e) => setBugText(e.target.value)}
              placeholder="Contoh: tombol download tidak merespons di..."
            />
            {sent && (
              <p className="form-success" role="status">
                Laporan bug berhasil dicatat. Terima kasih!
              </p>
            )}
            <button type="submit" className="primary-submit-btn">
              Kirim Laporan
            </button>
          </form>
        )}

        {section === 'wa' && (
          <div className="info-body">
            <p>
              Ikuti pembaruan tools terbaru, status server, dan rilis fitur dari{' '}
              <strong>All Tools GYZN</strong> melalui Saluran WhatsApp resmi.
            </p>
            <a
              className="primary-submit-btn link-btn"
              href="https://whatsapp.com/channel/"
              target="_blank"
              rel="noreferrer"
            >
              Buka Saluran WhatsApp
            </a>
          </div>
        )}

        {section === 'vvip' && (
          <div className="info-body">
            <p>
              Akun kamu saat ini berstatus <strong>Member</strong>. Akses VVIP
              memberikan prioritas antrean dan limit request yang lebih tinggi.
            </p>
          </div>
        )}
      </div>
    </div>
  )
}
