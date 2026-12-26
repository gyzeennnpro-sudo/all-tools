import './DownloaderError.css'

export default function DownloaderError({
  title = 'Terjadi kendala',
  message,
  onRetry,
  onDismiss,
}) {
  if (!message) return null

  return (
    <div className="downloader-error-card" role="alert" aria-live="assertive">
      <span className="downloader-error-icon" aria-hidden="true">
        <svg viewBox="0 0 24 24" focusable="false">
          <path d="M12 3.6 21 19.2H3L12 3.6Z" />
          <path d="M12 9.4v4.4" />
          <path d="M12 16.6h.01" />
        </svg>
      </span>
      <div className="downloader-error-body">
        <strong className="downloader-error-title">{title}</strong>
        <p className="downloader-error-message">{message}</p>
        {(onRetry || onDismiss) && (
          <div className="downloader-error-actions">
            {onRetry && (
              <button type="button" className="downloader-error-retry" onClick={onRetry}>
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M20 11a8 8 0 1 0-2.3 5.7" />
                  <path d="M20 4v7h-7" />
                </svg>
                Coba lagi
              </button>
            )}
            {onDismiss && (
              <button type="button" className="downloader-error-dismiss" onClick={onDismiss}>
                Tutup
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
