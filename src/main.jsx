import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import TiktokDownloader from './components/TiktokDownloader.jsx'
import YoutubeDownloader from './components/YoutubeDownloader.jsx'
import InstagramDownloader from './components/InstagramDownloader.jsx'

const path = window.location.pathname
let page = <App />
if (path === '/tiktok-downloader') page = <TiktokDownloader />
if (path === '/youtube-downloader') page = <YoutubeDownloader />
if (path === '/instagram-downloader') page = <InstagramDownloader />

createRoot(document.getElementById('root')).render(
  <StrictMode>
    {page}
  </StrictMode>,
)
