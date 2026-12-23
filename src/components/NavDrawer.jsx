import { useEffect } from 'react'
import { CATEGORIES } from '../data/tools'
import { CategoryIcon, CloseIcon } from './Icons'

export function NavDrawer({
  open,
  onClose,
  activeCategory,
  onSelectCategory,
  searchQuery,
  onSearchChange,
  onOpenInfo,
}) {
  useEffect(() => {
    if (!open) return
    const handleKey = (e) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [open, onClose])

  if (!open) return null

  return (
    <div className="drawer-backdrop" onClick={onClose}>
      <nav
        className="drawer-panel"
        aria-label="Menu navigasi utama"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="drawer-top">
          <span className="drawer-brand">All Tools GYZN</span>
          <button
            type="button"
            className="icon-close-btn"
            onClick={onClose}
            aria-label="Tutup menu"
          >
            <CloseIcon className="close-svg" />
          </button>
        </div>

        <label className="field-label" htmlFor="drawer-search">
          Cari Tools
        </label>
        <input
          id="drawer-search"
          type="search"
          className="tool-input"
          placeholder="Ketik nama tool..."
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
        />

        <div className="drawer-section">
          <span className="drawer-label">Kategori</span>
          <div className="drawer-links">
            {CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                className={`drawer-link ${activeCategory === cat.id ? 'is-active' : ''}`}
                onClick={() => {
                  onSelectCategory(cat.id)
                  onClose()
                }}
              >
                <CategoryIcon name={cat.icon} className="cat-svg" />
                <span>{cat.label}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="drawer-section">
          <span className="drawer-label">Informasi</span>
          <div className="drawer-links">
            <button
              type="button"
              className="drawer-link"
              onClick={() => {
                onClose()
                onOpenInfo('about')
              }}
            >
              About Dev
            </button>
            <button
              type="button"
              className="drawer-link"
              onClick={() => {
                onClose()
                onOpenInfo('bug')
              }}
            >
              Report Bug
            </button>
            <button
              type="button"
              className="drawer-link"
              onClick={() => {
                onClose()
                onOpenInfo('wa')
              }}
            >
              Saluran WhatsApp
            </button>
          </div>
        </div>
      </nav>
    </div>
  )
}
