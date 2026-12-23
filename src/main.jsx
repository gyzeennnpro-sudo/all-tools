import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import TiktokDownloaderPage from './pages/TiktokDownloaderPage.jsx'

const isTiktokPage =
  window.location.pathname === '/tiktok-downloader'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    {isTiktokPage ? <TiktokDownloaderPage /> : <App />}
  </StrictMode>,
)
