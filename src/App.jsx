import { useEffect, useMemo, useRef, useState } from 'react'
import heroBanner from './assets/anime.mp4'
import { InfoModal } from './components/InfoModal'
import {
  ArrowRightIcon,
  BatteryIcon,
  BoltIcon,
  CategoryIcon,
  CompassIcon,
  CrownIcon,
  DeviceIcon,
  GlobeIcon,
  GridIcon,
  MenuIcon,
  NextIcon,
  PauseIcon,
  PlayIcon,
  SignalIcon,
  ToolCardIcon,
  UserIcon,
  VolumeIcon,
} from './components/Icons'
import { NavDrawer } from './components/NavDrawer'
import { ToolModal } from './components/ToolModal'
import { CATEGORIES, TOOLS } from './data/tools'
import { useClientInfo } from './hooks/useClientInfo'
import { useMusicPlayer } from './hooks/useMusicPlayer'
import './App.css'

function App() {
  const [activeCategory, setActiveCategory] = useState('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedTool, setSelectedTool] = useState(null)
  const [infoSection, setInfoSection] = useState(null)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const heroVideoRef = useRef(null)

  const clientInfo = useClientInfo()
  const player = useMusicPlayer()

  useEffect(() => {
    const video = heroVideoRef.current
    if (!video) return undefined

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          video.play().catch(() => {})
        } else {
          video.pause()
        }
      },
      { threshold: 0.15 }
    )

    observer.observe(video)
    return () => observer.disconnect()
  }, [])

  const filteredTools = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return TOOLS.filter((tool) => {
      const matchCategory =
        activeCategory === 'all' || tool.category === activeCategory
      const matchQuery =
        !q ||
        tool.name.toLowerCase().includes(q) ||
        tool.description.toLowerCase().includes(q)
      return matchCategory && matchQuery
    })
  }, [activeCategory, searchQuery])

  const sectionTitle =
    activeCategory === 'all'
      ? 'Semua Tools'
      : `${CATEGORIES.find((c) => c.id === activeCategory)?.label || ''} Tools`

  return (
    <div className="app-shell">
      <header className="top-bar">
        <div className="brand-left">
          <button
            type="button"
            className="logo-btn"
            onClick={() => setInfoSection('about')}
            aria-label="Informasi All Tools GYZN"
          >
            <CompassIcon className="logo-svg" />
          </button>
          <div className="brand-copy">
            <span className="brand-title">Menu Informasi</span>
            <div className="brand-links">
              <button
                type="button"
                className="text-link"
                onClick={() => setInfoSection('about')}
              >
                About Dev
              </button>
              <span aria-hidden="true">•</span>
              <button
                type="button"
                className="text-link"
                onClick={() => setInfoSection('bug')}
              >
                Report Bug
              </button>
              <span aria-hidden="true">•</span>
              <button
                type="button"
                className="text-link"
                onClick={() => setInfoSection('wa')}
              >
                Saluran WhatsApp
              </button>
            </div>
          </div>
        </div>

        <div className="header-actions">
          <div
            className="audio-pill"
            role="region"
            aria-label={`Pemutar musik: ${player.currentTrack.title}`}
            title={player.currentTrack.title}
          >
            <div
              className={`eq-bars ${player.isPlaying && !player.isMuted ? 'is-playing' : ''}`}
              aria-hidden="true"
            >
              <span className="eq-bar b1" />
              <span className="eq-bar b2" />
              <span className="eq-bar b3" />
              <span className="eq-bar b4" />
              <span className="eq-bar b5" />
            </div>

            <button
              type="button"
              className="audio-btn"
              onClick={player.toggleMute}
              aria-label={player.isMuted ? 'Bunyikan musik' : 'Bisukan musik'}
            >
              <VolumeIcon muted={player.isMuted} className="audio-svg" />
            </button>

            <button
              type="button"
              className="audio-btn"
              onClick={player.togglePlay}
              aria-label={player.isPlaying ? 'Jeda musik' : 'Putar musik'}
            >
              {player.isPlaying ? (
                <PauseIcon className="audio-svg" />
              ) : (
                <PlayIcon className="audio-svg" />
              )}
            </button>

            <button
              type="button"
              className="audio-btn"
              onClick={player.nextTrack}
              aria-label={`Lagu berikutnya (${player.currentTrack.title})`}
            >
              <NextIcon className="audio-svg" />
            </button>
          </div>

          <button
            type="button"
            className="menu-btn"
            onClick={() => setDrawerOpen(true)}
            aria-label="Buka menu navigasi"
            aria-expanded={drawerOpen}
          >
            <MenuIcon className="menu-svg" />
          </button>
        </div>
      </header>

      <main className="main-content">
        <section className="hero-banner" aria-label="Banner All Tools GYZN">
          <video
            ref={heroVideoRef}
            src={heroBanner}
            className="hero-img"
            width="1280"
            height="720"
            autoPlay
            muted
            loop
            playsInline
            preload="metadata"
            decoding="async"
            aria-hidden="true"
          />
          <div className="hero-scrim" aria-hidden="true" />
          <div className="hero-overlay">
            <h1 className="hero-heading">
              <BoltIcon className="hero-bolt" />
              <span>All Tools GYZN</span>
            </h1>
            <p className="hero-by">by GYZN</p>
          </div>
        </section>

        <section className="status-card" aria-label="Informasi Perangkat & Status">
          <div className="status-top">
            <div className="avatar-circle" aria-hidden="true">
              <UserIcon className="avatar-svg" />
            </div>

            <div className="status-meta-grid">
              <div className="meta-item">
                <GlobeIcon className="meta-icon" />
                <span className="meta-label">NEGARA</span>
                <span className="meta-value">{clientInfo.country}</span>
              </div>

              <div className="meta-item">
                <DeviceIcon className="meta-icon" />
                <span className="meta-label">DEVICE</span>
                <span className="meta-value">{clientInfo.device}</span>
              </div>

              <div className="meta-item">
                <GlobeIcon className="meta-icon" />
                <span className="meta-label">BROWSER</span>
                <span className="meta-value">{clientInfo.browser}</span>
              </div>

              <div className="meta-item">
                <SignalIcon className="meta-icon" />
                <span className="meta-label">STATUS</span>
                <span className={`meta-status ${clientInfo.online ? 'is-online' : 'is-offline'}`}>
                  <span className="status-dot" aria-hidden="true" />
                  {clientInfo.online ? 'Online' : 'Offline'}
                </span>
              </div>
            </div>
          </div>

          <div className="status-pills-row">
            <div className="info-pill battery-pill">
              <BatteryIcon className="pill-battery-svg" />
              <span className="battery-track" aria-hidden="true">
                <span
                  className="battery-fill"
                  style={{ width: `${clientInfo.battery}%` }}
                />
              </span>
              <span className="pill-text">{clientInfo.battery}%</span>
            </div>

            <div className="info-pill role-pill">
              <UserIcon className="pill-icon-svg" />
              <span className="pill-text">Role : {clientInfo.role}</span>
            </div>

            <button
              type="button"
              className="info-pill vvip-pill"
              onClick={() => setInfoSection('vvip')}
            >
              <CrownIcon className="pill-icon-svg" />
              <span className="pill-text">VVIP</span>
            </button>
          </div>
        </section>

        <nav className="category-bar" aria-label="Filter kategori tools">
          {CATEGORIES.map((category) => {
            const isActive = activeCategory === category.id
            return (
              <button
                key={category.id}
                type="button"
                className={`cat-pill ${isActive ? 'is-active' : ''}`}
                onClick={() => setActiveCategory(category.id)}
                aria-pressed={isActive}
              >
                <CategoryIcon name={category.icon} className="cat-svg" />
                <span>{category.label}</span>
              </button>
            )
          })}
        </nav>

        <section className="tools-section" aria-labelledby="tools-heading">
          <div className="section-header">
            <GridIcon className="section-icon" />
            <h2 id="tools-heading" className="section-title">
              {sectionTitle}
            </h2>
            <span className="section-line" aria-hidden="true" />
          </div>

          {filteredTools.length === 0 ? (
            <div className="empty-tools">
              <p>Tidak ada tool yang cocok dengan pencarian &ldquo;{searchQuery}&rdquo;.</p>
              <button
                type="button"
                className="reset-filter-btn"
                onClick={() => {
                  setSearchQuery('')
                  setActiveCategory('all')
                }}
              >
                Tampilkan Semua Tools
              </button>
            </div>
          ) : (
            <div className="tools-grid">
              {filteredTools.map((tool) => (
                <button
                  key={tool.id}
                  type="button"
                  className="tool-card"
                  onClick={() => {
                    if (tool.category === 'downloader') {
                      const routes = {
                        'Tiktok Downloader': '/tiktok-downloader',
                        'YouTube Downloader': '/youtube-downloader',
                        'Instagram Downloader': '/instagram-downloader',
                      }
                      window.location.href = routes[tool.id] || '/tiktok-downloader'
                      return
                    }
                    setSelectedTool(tool)
                  }}
                >
                  <span className="tool-icon-wrap">
                    <ToolCardIcon name={tool.icon} className="tool-card-svg" />
                  </span>
                  <span className="tool-name">{tool.name}</span>
                  <span className="tool-desc">{tool.description}</span>
                  <span className="tool-badges">
                    {(tool.badges || [tool.badge]).filter(Boolean).map((badge) => (
                      <span className="tool-badge" key={badge}>{badge}</span>
                    ))}
                  </span>
                  <span className="tool-arrow" aria-hidden="true">
                    <ArrowRightIcon className="arrow-svg" />
                  </span>
                </button>
              ))}
            </div>
          )}
        </section>
      </main>

      {selectedTool && (
        <ToolModal
          key={selectedTool.id}
          tool={selectedTool}
          onClose={() => setSelectedTool(null)}
        />
      )}
      {infoSection && (
        <InfoModal
          key={infoSection}
          section={infoSection}
          onClose={() => setInfoSection(null)}
        />
      )}
      <NavDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        activeCategory={activeCategory}
        onSelectCategory={setActiveCategory}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        onOpenInfo={setInfoSection}
      />
    </div>
  )
}

export default App
