export function CompassIcon({ className = '' }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="9.5" fill="currentColor" fillOpacity="0.18" stroke="currentColor" strokeWidth="1.6" />
      <polygon points="15.5,8.5 13.4,13.4 8.5,15.5 10.6,10.6" fill="currentColor" />
      <circle cx="12" cy="12" r="1.2" fill="#0d0608" />
    </svg>
  )
}

export function VolumeIcon({ muted = false, className = '' }) {
  if (muted) {
    return (
      <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" fill="currentColor" fillOpacity="0.25" />
        <line x1="22" y1="9" x2="16" y2="15" />
        <line x1="16" y1="9" x2="22" y2="15" />
      </svg>
    )
  }
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" fill="currentColor" />
      <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
      <path d="M18.5 5.5a9 9 0 0 1 0 13" />
    </svg>
  )
}

export function PlayIcon({ className = '' }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M7.5 5.25a.75.75 0 0 1 1.14-.64l10.5 6.75a.75.75 0 0 1 0 1.28l-10.5 6.75a.75.75 0 0 1-1.14-.64V5.25Z" />
    </svg>
  )
}

export function PauseIcon({ className = '' }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <rect x="6" y="5" width="4" height="14" rx="1.2" />
      <rect x="14" y="5" width="4" height="14" rx="1.2" />
    </svg>
  )
}

export function NextIcon({ className = '' }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M5.5 6.2a.75.75 0 0 1 1.15-.63l8.2 5.43a.75.75 0 0 1 0 1.25l-8.2 5.43A.75.75 0 0 1 5.5 17.05V6.2Z" />
      <rect x="16.5" y="5.75" width="2.2" height="12.5" rx="1" />
    </svg>
  )
}

export function MenuIcon({ className = '' }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
      <line x1="4" y1="6.5" x2="20" y2="6.5" />
      <line x1="4" y1="12" x2="20" y2="12" />
      <line x1="4" y1="17.5" x2="20" y2="17.5" />
    </svg>
  )
}

export function BoltIcon({ className = '' }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M13.6 2.3a.6.6 0 0 0-1.08-.23L5.3 12.2a.6.6 0 0 0 .49.95H11l-1.6 8.55a.6.6 0 0 0 1.07.47l8.22-10.3a.6.6 0 0 0-.47-.97H13l.6-8.6Z" />
    </svg>
  )
}

export function UserIcon({ className = '' }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <circle cx="12" cy="8.2" r="4" />
      <path d="M4.5 19.5c0-3.5 3.36-5.5 7.5-5.5s7.5 2 7.5 5.5v.5h-15v-.5Z" />
    </svg>
  )
}

export function GlobeIcon({ className = '' }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true">
      <circle cx="12" cy="12" r="9.5" />
      <ellipse cx="12" cy="12" rx="4.2" ry="9.5" />
      <line x1="2.8" y1="9" x2="21.2" y2="9" />
      <line x1="2.8" y1="15" x2="21.2" y2="15" />
    </svg>
  )
}

export function DeviceIcon({ className = '' }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.85" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="6" y="2.8" width="12" height="18.4" rx="2.4" />
      <line x1="10.5" y1="17.8" x2="13.5" y2="17.8" />
    </svg>
  )
}

export function SignalIcon({ className = '' }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <rect x="3" y="15" width="3" height="5" rx="1" />
      <rect x="8" y="12" width="3" height="8" rx="1" />
      <rect x="13" y="8.5" width="3" height="11.5" rx="1" />
      <rect x="18" y="5" width="3" height="15" rx="1" />
    </svg>
  )
}

export function BatteryIcon({ className = '' }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <rect x="2.5" y="6.5" width="16.5" height="11" rx="2.2" />
      <rect x="5" y="9" width="8.5" height="6" rx="1" fill="currentColor" stroke="none" />
      <path d="M21 10v4" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  )
}

export function CrownIcon({ className = '' }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M3.5 18.5h17l1.2-9.2-5 3.6L12 5.5 7.3 12.9l-5-3.6 1.2 9.2Zm.5 2a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-.8H4v.8Z" />
    </svg>
  )
}

export function GridIcon({ className = '' }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true">
      <rect x="4" y="4" width="6.5" height="6.5" rx="1.3" />
      <rect x="13.5" y="4" width="6.5" height="6.5" rx="1.3" />
      <rect x="4" y="13.5" width="6.5" height="6.5" rx="1.3" />
      <rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.3" />
    </svg>
  )
}

export function DownloadIcon({ className = '' }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 4v11" />
      <path d="m7.5 10.5 4.5 4.5 4.5-4.5" />
      <path d="M5 19.5h14" />
    </svg>
  )
}

export function WandIcon({ className = '' }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 20 15.5 8.5" />
      <path d="m14 6 4 4" />
      <path d="M19 3v3" />
      <path d="M17.5 4.5h3" />
      <path d="M9.5 4.5v2" />
      <path d="M8.5 5.5h2" />
    </svg>
  )
}

export function WrenchIcon({ className = '' }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M14.7 6.3a4.5 4.5 0 0 0-5.8 5.8L4 17a2 2 0 1 0 2.8 2.8l4.9-4.9a4.5 4.5 0 0 0 5.8-5.8l-2.6 2.6-2.8-2.8 2.6-2.6Z" />
    </svg>
  )
}

export function ArrowRightIcon({ className = '' }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M5 12h14" />
      <path d="m13 6 6 6-6 6" />
    </svg>
  )
}

export function CloseIcon({ className = '' }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
      <line x1="6" y1="6" x2="18" y2="18" />
      <line x1="18" y1="6" x2="6" y2="18" />
    </svg>
  )
}

export function ToolCardIcon({ name, className = '' }) {
  switch (name) {
    case 'terabox':
      return (
        <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M4.2 7.5 12 4l7.8 3.5-7.8 3.4L4.2 7.5Z" fillOpacity="0.55" />
          <path d="M3 8.8 11.4 12.5v8.2L3 17V8.8Z" />
          <path d="M21 8.8 12.6 12.5v8.2L21 17V8.8Z" fillOpacity="0.82" />
          <path d="M2.2 6.8 6 4.2l6 2.7-3.8 2.6-6-2.7Zm19.6 0L18 4.2 12 6.9l3.8 2.6 6-2.7Z" />
        </svg>
      )
    case 'instagram':
      return (
        <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <rect x="3.5" y="3.5" width="17" height="17" rx="5" />
          <circle cx="12" cy="12" r="4" />
          <circle cx="17.2" cy="6.8" r="1.1" fill="currentColor" stroke="none" />
        </svg>
      )
    case 'tiktok':
      return (
        <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M16.6 5.82A4.28 4.28 0 0 1 15.54 3h-3.1v12.4a2.6 2.6 0 0 1-2.6 2.5 2.6 2.6 0 0 1-2.6-2.6 2.6 2.6 0 0 1 2.6-2.6c.27 0 .52.04.76.12V9.66a5.8 5.8 0 0 0-.76-.06 5.73 5.73 0 0 0-5.73 5.73A5.73 5.73 0 0 0 9.84 21a5.73 5.73 0 0 0 5.73-5.73V9.02a7.35 7.35 0 0 0 4.3 1.38V7.31a4.28 4.28 0 0 1-3.27-1.49Z" />
        </svg>
      )
    case 'spotify':
      return (
        <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M12 2.5a9.5 9.5 0 1 0 0 19 9.5 9.5 0 0 0 0-19Zm4.36 13.7a.75.75 0 0 1-1.03.25c-2.82-1.72-6.37-2.11-10.55-1.15a.75.75 0 1 1-.33-1.46c4.57-1.05 8.5-.6 11.66 1.33a.75.75 0 0 1 .25 1.03Zm1.16-2.59a.94.94 0 0 1-1.29.31c-3.22-1.98-8.13-2.55-11.94-1.4a.94.94 0 0 1-.54-1.8c4.35-1.32 9.76-.68 13.46 1.6.44.27.58.85.31 1.29Zm.1-2.7c-3.86-2.29-10.23-2.5-13.92-1.38a1.12 1.12 0 1 1-.65-2.15c4.24-1.29 11.27-1.04 15.72 1.6a1.12 1.12 0 0 1-1.15 1.93Z" />
        </svg>
      )
    case 'youtube':
      return (
        <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M21.5 7.2a2.7 2.7 0 0 0-1.9-1.9C17.9 4.8 12 4.8 12 4.8s-5.9 0-7.6.5a2.7 2.7 0 0 0-1.9 1.9A28 28 0 0 0 2 12a28 28 0 0 0 .5 4.8 2.7 2.7 0 0 0 1.9 1.9c1.7.5 7.6.5 7.6.5s5.9 0 7.6-.5a2.7 2.7 0 0 0 1.9-1.9A28 28 0 0 0 22 12a28 28 0 0 0-.5-4.8ZM10 15.2V8.8l5.5 3.2-5.5 3.2Z" />
        </svg>
      )
    case 'quote':
      return (
        <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M9.5 7H5a2 2 0 0 0-2 2v4a2 2 0 0 0 2 2h3v1.5A2.5 2.5 0 0 1 5.5 19H5v2h.5A4.5 4.5 0 0 0 10 16.5V9a2 2 0 0 0-2-2h1.5Zm10 0H15a2 2 0 0 0-2 2v4a2 2 0 0 0 2 2h3v1.5A2.5 2.5 0 0 1 15.5 19H15v2h.5A4.5 4.5 0 0 0 20 16.5V9a2 2 0 0 0-2-2h1.5Z" />
        </svg>
      )
    case 'code':
      return (
        <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M8 6c-1.5 0-2 1-2 2.5v1.5c0 1-.8 2-2 2 1.2 0 2 1 2 2v1.5C6 17 6.5 18 8 18" />
          <path d="M16 6c1.5 0 2 1 2 2.5V10c0 1 .8 2 2 2-1.2 0-2 1-2 2v1.5c0 1.5-.5 2.5-2 2.5" />
        </svg>
      )
    case 'terminal':
      return (
        <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="3" y="4" width="18" height="16" rx="2.5" />
          <path d="m7.5 9.5 3 2.5-3 2.5" />
          <line x1="12.5" y1="14.5" x2="16.5" y2="14.5" />
        </svg>
      )
    case 'shield':
      return (
        <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 3 5 6v6c0 4.5 3 7.8 7 9 4-1.2 7-4.5 7-9V6l-7-3Z" />
          <circle cx="12" cy="11.5" r="1.5" fill="currentColor" />
        </svg>
      )
    case 'wand':
      return <WandIcon className={className} />
    default:
      return <GridIcon className={className} />
  }
}

export function CategoryIcon({ name, className = '' }) {
  switch (name) {
    case 'grid':
      return <GridIcon className={className} />
    case 'download':
      return <DownloadIcon className={className} />
    case 'wand':
      return <WandIcon className={className} />
    case 'wrench':
      return <WrenchIcon className={className} />
    default:
      return <GridIcon className={className} />
  }
}
