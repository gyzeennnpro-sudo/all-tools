import { useState } from 'react'
import { proxyMediaUrl } from '../services/downloaderApi'

export default function DownloaderProfile({ author, fallbackName = 'unknown', className = '' }) {
  const avatar = proxyMediaUrl(author?.avatar || '')
  const [failedAvatar, setFailedAvatar] = useState('')

  const rawNickname = String(author?.nickname || '').trim()
  const visibleNickname = rawNickname.replace(/[^\p{L}\p{N}\p{Extended_Pictographic}]/gu, '')
  const handle = String(author?.unique_id || rawNickname || fallbackName || 'unknown').replace(/^@/, '')
  const nickname = (visibleNickname ? rawNickname : '') || handle || fallbackName || 'unknown'
  const initial = (nickname.replace(/^@/, '').trim()[0] || handle[0] || '?').toUpperCase()
  const showAvatar = avatar && failedAvatar !== avatar

  return (
    <div className={`downloader-profile ${className}`.trim()}>
      {showAvatar ? (
        <img src={avatar} alt="" onError={() => setFailedAvatar(avatar)} />
      ) : (
        <span aria-hidden="true">{initial}</span>
      )}
      <div>
        <strong>{nickname}</strong>
        {handle && <p>@{handle}</p>}
      </div>
    </div>
  )
}
