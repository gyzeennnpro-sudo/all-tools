import { useEffect, useRef, useState } from 'react'
import { TRACKS } from '../data/tools'

export function useMusicPlayer() {
  const [isPlaying, setIsPlaying] = useState(false)
  const [isMuted, setIsMuted] = useState(false)
  const [trackIndex, setTrackIndex] = useState(0)
  const audioRef = useRef(null)
  const isPlayingRef = useRef(false)
  const currentTrack = TRACKS[trackIndex]

  useEffect(() => {
    const audio = new Audio()
    audio.preload = 'metadata'
    audio.addEventListener('ended', () => {
      setTrackIndex((prev) => (prev + 1) % TRACKS.length)
    })
    audioRef.current = audio

    return () => {
      audio.pause()
      audio.src = ''
      audioRef.current = null
    }
  }, [])

  useEffect(() => {
    const audio = audioRef.current
    if (!audio) return
    audio.src = currentTrack.src
    audio.load()
    if (isPlayingRef.current) {
      audio.play().catch(() => setIsPlaying(false))
    }
  }, [trackIndex, currentTrack.src])

  useEffect(() => {
    const audio = audioRef.current
    if (!audio) return
    isPlayingRef.current = isPlaying
    if (isPlaying) {
      audio.play().catch(() => setIsPlaying(false))
    } else {
      audio.pause()
    }
  }, [isPlaying])

  useEffect(() => {
    if (audioRef.current) audioRef.current.muted = isMuted
  }, [isMuted])

  const togglePlay = () => setIsPlaying((prev) => !prev)
  const toggleMute = () => setIsMuted((prev) => !prev)
  const nextTrack = () => setTrackIndex((prev) => (prev + 1) % TRACKS.length)

  return {
    isPlaying,
    isMuted,
    currentTrack,
    togglePlay,
    toggleMute,
    nextTrack,
  }
}
