export const CATEGORIES = [
  { id: 'all', label: 'All', icon: 'grid' },
  { id: 'downloader', label: 'Downloader', icon: 'download' },
  { id: 'maker', label: 'Maker', icon: 'wand' },
  { id: 'tools', label: 'Tools', icon: 'wrench' },
]

export const TOOLS = [
  {
    id: 'Tiktok Downloader',
    name: 'Tiktok Downloader',
    description: 'Download video TikTok tanpa watermark atau audio MP3',
    badge: 'MP4',
    badges: ['MP4', 'MP3'],
    category: 'downloader',
    icon: 'tiktok',
    placeholder: 'https://www.tiktok.com/@user/video/...',
    inputLabel: 'URL Video TikTok',
    actionLabel: 'Download MP4',
  },
  {
    id: 'YouTube Downloader',
    name: 'YouTube Downloader',
    description: 'Download video atau audio MP3 YouTube',
    badge: 'MP4',
    badges: ['MP4', 'MP3'],
    category: 'downloader',
    icon: 'youtube',
    placeholder: 'https://youtu.be/... atau https://youtube.com/watch?v=...',
    inputLabel: 'URL Video YouTube',
    actionLabel: 'Download MP4',
  },
  {
    id: 'Instagram Downloader',
    name: 'Instagram Downloader',
    description: 'Download foto, video, reels, dan MP3 Instagram',
    badge: 'HD',
    badges: ['HD', 'MP3'],
    category: 'downloader',
    icon: 'instagram',
    placeholder: 'https://www.instagram.com/p/... atau /reel/...',
    inputLabel: 'URL Konten Instagram',
    actionLabel: 'Download',
  },
]

export const TRACKS = [
  { id: 1, title: 'Crimson Pulse', bpm: 92, rootHz: 110 },
  { id: 2, title: 'Red Horizon', bpm: 105, rootHz: 130.81 },
  { id: 3, title: 'GYZN Midnight', bpm: 86, rootHz: 98 },
]
