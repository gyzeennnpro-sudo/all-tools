import { ArrowRightIcon } from './Icons'

export default function DownloaderHeader({ title }) {
  return (
    <header className="downloader-page-header">
      <a className="page-back" href="/" aria-label="Kembali ke beranda">
        <ArrowRightIcon className="page-back-icon" />
      </a>
      <h1 className="downloader-page-title">{title}</h1>
    </header>
  )
}
