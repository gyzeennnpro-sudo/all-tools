export default function DownloaderHeader({ title, subtitle, platform }) {
  const kicker = platform ? `Downloader ${platform}` : 'Downloader'

  return (
    <header className="downloader-page-header">
      <a className="page-back" href="/" aria-label="Kembali ke beranda">
        <span aria-hidden="true">←</span>
        <span>Beranda</span>
      </a>
      <div className="downloader-page-heading">
        <span className="downloader-page-kicker">{kicker}</span>
        <h1 className="downloader-page-title">{title}</h1>
        {subtitle && <p className="downloader-page-subtitle">{subtitle}</p>}
      </div>
    </header>
  )
}
