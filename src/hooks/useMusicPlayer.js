import { useCallback, useEffect, useRef, useState } from 'react'
import { TRACKS } from '../data/tools'

export function useMusicPlayer() {
  const [isPlaying, setIsPlaying] = useState(false)
  const [isMuted, setIsMuted] = useState(false)
  const [trackIndex, setTrackIndex] = useState(0)

  const ctxRef = useRef(null)
  const gainRef = useRef(null)
  const timerRef = useRef(null)
  const stepRef = useRef(0)

  const currentTrack = TRACKS[trackIndex]

  const stopLoop = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current)
      timerRef.current = null
    }
  }, [])

  const triggerNote = useCallback((track, step) => {
    const ctx = ctxRef.current
    const master = gainRef.current
    if (!ctx || !master || ctx.state !== 'running') return

    const now = ctx.currentTime
    const scale = [1, 1.2, 1.33, 1.5, 1.78, 2]
    const ratio = scale[(step * 2 + (step % 3)) % scale.length]
    const freq = track.rootHz * ratio

    const osc = ctx.createOscillator()
    const env = ctx.createGain()
    osc.type = step % 4 === 0 ? 'triangle' : 'sine'
    osc.frequency.setValueAtTime(freq, now)

    env.gain.setValueAtTime(0.001, now)
    env.gain.exponentialRampToValueAtTime(0.14, now + 0.03)
    env.gain.exponentialRampToValueAtTime(0.001, now + 0.36)

    osc.connect(env)
    env.connect(master)
    osc.start(now)
    osc.stop(now + 0.38)
  }, [])

  useEffect(() => {
    if (!isPlaying) {
      stopLoop()
      return
    }

    const AudioCtx = window.AudioContext || window.webkitAudioContext
    if (!AudioCtx) return

    if (!ctxRef.current) {
      const ctx = new AudioCtx()
      const master = ctx.createGain()
      master.gain.value = isMuted ? 0 : 0.35
      master.connect(ctx.destination)
      ctxRef.current = ctx
      gainRef.current = master
    }

    if (ctxRef.current.state === 'suspended') {
      ctxRef.current.resume().catch(() => {})
    }

    const intervalMs = Math.round((60 / currentTrack.bpm / 2) * 1000)
    triggerNote(currentTrack, stepRef.current++)

    timerRef.current = setInterval(() => {
      triggerNote(currentTrack, stepRef.current++)
    }, intervalMs)

    return () => stopLoop()
  }, [isPlaying, currentTrack, isMuted, stopLoop, triggerNote])

  useEffect(() => {
    if (gainRef.current && ctxRef.current) {
      gainRef.current.gain.setTargetAtTime(
        isMuted ? 0 : 0.35,
        ctxRef.current.currentTime,
        0.04,
      )
    }
  }, [isMuted])

  useEffect(() => {
    return () => {
      stopLoop()
      if (ctxRef.current) {
        ctxRef.current.close().catch(() => {})
      }
    }
  }, [stopLoop])

  const togglePlay = () => setIsPlaying((prev) => !prev)
  const toggleMute = () => setIsMuted((prev) => !prev)
  const nextTrack = () => {
    stepRef.current = 0
    setTrackIndex((prev) => (prev + 1) % TRACKS.length)
  }

  return {
    isPlaying,
    isMuted,
    currentTrack,
    togglePlay,
    toggleMute,
    nextTrack,
  }
}
