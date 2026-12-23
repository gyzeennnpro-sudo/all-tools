import { useEffect, useState } from 'react'

function detectBrowser() {
  if (typeof navigator === 'undefined') return 'Chrome'
  const ua = navigator.userAgent
  if (ua.includes('Edg/')) return 'Edge'
  if (ua.includes('OPR/') || ua.includes('Opera')) return 'Opera'
  if (ua.includes('Firefox/')) return 'Firefox'
  if (ua.includes('Chrome/')) return 'Chrome'
  if (ua.includes('Safari/')) return 'Safari'
  return 'Browser'
}

function detectDevice() {
  if (typeof navigator === 'undefined') return 'Desktop'
  return /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent)
    ? 'Mobile'
    : 'Desktop'
}

export function useClientInfo() {
  const [online, setOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  )
  const [battery, setBattery] = useState(49)

  useEffect(() => {
    const onOnline = () => setOnline(true)
    const onOffline = () => setOnline(false)
    window.addEventListener('online', onOnline)
    window.addEventListener('offline', onOffline)

    let batteryObj = null
    const updateBattery = () => {
      if (batteryObj) {
        setBattery(Math.round(batteryObj.level * 100))
      }
    }

    if (typeof navigator !== 'undefined' && typeof navigator.getBattery === 'function') {
      navigator
        .getBattery()
        .then((bat) => {
          batteryObj = bat
          updateBattery()
          bat.addEventListener('levelchange', updateBattery)
        })
        .catch(() => {
          // Keep default fallback when Battery API is blocked
        })
    }

    return () => {
      window.removeEventListener('online', onOnline)
      window.removeEventListener('offline', onOffline)
      if (batteryObj) {
        batteryObj.removeEventListener('levelchange', updateBattery)
      }
    }
  }, [])

  return {
    country: 'ID Indonesia',
    device: detectDevice(),
    browser: detectBrowser(),
    online,
    battery,
    role: 'member',
  }
}
