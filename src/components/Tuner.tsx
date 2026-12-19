import { useState, useEffect, useRef, useCallback } from 'react'
import { NOTE_NAMES } from '../music'
import { detectPitch, minBufferSize } from '../pitch'
import { useWakeLock } from '../hooks'
import { usePersistedState, oneOf } from '../storage'
import './Tuner.css'

const TUNINGS: Record<string, string[]> = {
  'Standard':      ['E2', 'A2', 'D3', 'G3', 'B3', 'E4'],
  'Drop D':        ['D2', 'A2', 'D3', 'G3', 'B3', 'E4'],
  'Drop C':        ['C2', 'G2', 'C3', 'F3', 'A3', 'D4'],
  '4-String Bass': ['E1', 'A1', 'D2', 'G2'],
  '5-String Bass': ['B0', 'E1', 'A1', 'D2', 'G2'],
}

function freqToNoteInfo(freq: number) {
  if (freq <= 0) return null
  const midi = 69 + 12 * Math.log2(freq / 440)
  const rounded = Math.round(midi)
  const cents = Math.round((midi - rounded) * 100)
  const noteIdx = ((rounded % 12) + 12) % 12
  const octave = Math.floor(rounded / 12) - 1
  return {
    note: NOTE_NAMES[noteIdx],
    octave,
    cents,
    freq: Math.round(freq * 10) / 10,
  }
}

type NoteInfo = ReturnType<typeof freqToNoteInfo>

// SVG semicircular gauge: arc spans 140° (-70° to +70° from 12 o'clock)
const CX = 100, CY = 105, R = 80
const MAX_DEG = 70

function polarToXY(deg: number, radius: number) {
  const rad = ((deg - 90) * Math.PI) / 180
  return { x: CX + radius * Math.cos(rad), y: CY + radius * Math.sin(rad) }
}

function arcPath(r: number, startDeg: number, endDeg: number) {
  const s = polarToXY(startDeg, r)
  const e = polarToXY(endDeg, r)
  const large = endDeg - startDeg > 180 ? 1 : 0
  return `M ${s.x} ${s.y} A ${r} ${r} 0 ${large} 1 ${e.x} ${e.y}`
}

export default function Tuner() {
  const [active, setActive]         = useState(false)
  const [tuning, setTuning]         = usePersistedState('st-tuning', oneOf(Object.keys(TUNINGS), 'Standard'))
  const [noteInfo, setNoteInfo]     = useState<NoteInfo>(null)
  const [volume, setVolume]         = useState(0)
  const [tunedStrings, setTunedStrings] = useState<Set<string>>(new Set())
  const [error, setError]           = useState('')

  const streamRef      = useRef<MediaStream | null>(null)
  const analyserRef    = useRef<AnalyserNode | null>(null)
  const audioCtxRef    = useRef<AudioContext | null>(null)
  const timerRef       = useRef<ReturnType<typeof setInterval> | null>(null)
  const bufferRef      = useRef<Float32Array<ArrayBuffer> | null>(null)
  // Set on unmount, so a mic stream that arrives after the user has already
  // left the tab (the permission prompt was still open) is shut straight down.
  const unmountedRef   = useRef(false)

  useWakeLock(active)
  // Require CONFIRM_FRAMES consecutive in-tune detections before locking green
  const CONFIRM_FRAMES = 5
  const pendingTuneRef = useRef<{ key: string; count: number } | null>(null)

  const analyze = useCallback(() => {
    if (!analyserRef.current) return
    if (bufferRef.current?.length !== analyserRef.current.fftSize) {
      bufferRef.current = new Float32Array(analyserRef.current.fftSize)
    }
    const buf = bufferRef.current
    analyserRef.current.getFloatTimeDomainData(buf)

    // RMS → 0-1 volume level (scale so typical playing fills ~60-80%)
    let sum = 0
    for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i]
    setVolume(Math.min(1, Math.sqrt(sum / buf.length) * 6))

    const freq = detectPitch(buf, analyserRef.current.context.sampleRate)
    if (freq > 0) {
      const info = freqToNoteInfo(freq)
      setNoteInfo(info)
      if (info) {
        const key = `${info.note}${info.octave}`
        if (Math.abs(info.cents) <= 5) {
          // Accumulate consecutive in-tune frames; only lock after CONFIRM_FRAMES
          if (pendingTuneRef.current?.key === key) {
            pendingTuneRef.current.count++
          } else {
            pendingTuneRef.current = { key, count: 1 }
          }
          if (pendingTuneRef.current.count >= CONFIRM_FRAMES) {
            setTunedStrings(prev => prev.has(key) ? prev : new Set([...prev, key]))
          }
        } else {
          // Note detected but out of tune — reset pending and un-mark if it was green
          if (pendingTuneRef.current?.key === key) pendingTuneRef.current = null
          setTunedStrings(prev => {
            if (!prev.has(key)) return prev
            const n = new Set(prev); n.delete(key); return n
          })
        }
      }
    }
  }, [])

  const startTuner = useCallback(async () => {
    setError('')
    if (!navigator.mediaDevices?.getUserMedia) {
      setError('This browser cannot use the microphone here. Open the app over https.')
      return
    }
    try {
      // The phone's voice-call processing treats a sustained string as
      // background noise and suppresses it, so ask for the raw signal.
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
        video: false,
      })
      if (unmountedRef.current) {
        stream.getTracks().forEach(track => track.stop())
        return
      }
      streamRef.current = stream
      const ctx = new AudioContext()
      audioCtxRef.current = ctx
      if (ctx.state === 'suspended') await ctx.resume()
      const analyser = ctx.createAnalyser()
      // Long enough to hold two periods of the lowest bass string
      analyser.fftSize = 2 ** Math.ceil(Math.log2(minBufferSize(ctx.sampleRate)))
      analyserRef.current = analyser
      ctx.createMediaStreamSource(stream).connect(analyser)
      setActive(true)
      timerRef.current = setInterval(analyze, 80)
    } catch (err) {
      const name = err instanceof DOMException ? err.name : ''
      setError(
        name === 'NotFoundError' ? 'No microphone was found on this device.'
        : name === 'NotReadableError' ? 'The microphone is in use by another app.'
        : 'Microphone access denied. Please allow mic access and try again.'
      )
    }
  }, [analyze])

  const stopTuner = useCallback(() => {
    if (timerRef.current) clearInterval(timerRef.current)
    streamRef.current?.getTracks().forEach(t => t.stop())
    audioCtxRef.current?.close()
    streamRef.current = null
    audioCtxRef.current = null
    analyserRef.current = null
    pendingTuneRef.current = null
    setActive(false)
    setNoteInfo(null)
    setVolume(0)
    setTunedStrings(new Set())
  }, [])

  useEffect(() => {
    unmountedRef.current = false
    return () => {
      unmountedRef.current = true
      if (timerRef.current) clearInterval(timerRef.current)
      streamRef.current?.getTracks().forEach(t => t.stop())
      audioCtxRef.current?.close()
    }
  }, [])

  const cents      = noteInfo?.cents ?? 0
  const inTune     = active && noteInfo !== null && Math.abs(cents) <= 5
  const needleDeg  = -MAX_DEG + (MAX_DEG * 2) * ((cents + 50) / 100)
  const needleColor = inTune ? '#4ade80' : active && noteInfo ? '#f87171' : 'rgba(255,255,255,0.2)'

  return (
    <div className="tuner">
      {/* Tuning presets */}
      <div className="tuner-presets">
        {Object.keys(TUNINGS).map(name => (
          <button
            key={name}
            className={`preset-btn${tuning === name ? ' active' : ''}`}
            onClick={() => { setTuning(name); setTunedStrings(new Set()); pendingTuneRef.current = null }}
          >
            {name}
          </button>
        ))}
      </div>

      {/* String reference */}
      <div className="tuner-strings">
        {TUNINGS[tuning].map((s, i) => {
          const tuned    = tunedStrings.has(s)
          const detected = !tuned && noteInfo != null && s === `${noteInfo.note}${noteInfo.octave}`
          return (
            <div key={i} className={`string-note${tuned ? ' tuned' : detected ? ' detected' : ''}`}>
              {s}
            </div>
          )
        })}
      </div>

      {/* Volume meter */}
      <div className="volume-meter" aria-label="Volume level">
        {Array.from({ length: 20 }, (_, i) => {
          const lit = active && volume >= (i + 1) / 20
          const color = i < 13 ? 'green' : i < 17 ? 'yellow' : 'red'
          return (
            <div
              key={i}
              className={`vol-bar${lit ? ` lit-${color}` : ''}`}
            />
          )
        })}
      </div>

      {/* Gauge */}
      <div className="tuner-gauge-wrap">
        <svg viewBox="0 25 200 110" className="tuner-gauge-svg">
          {/* Background arc */}
          <path d={arcPath(R, -MAX_DEG, MAX_DEG)} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="6" strokeLinecap="round" />

          {/* Center tick */}
          {(() => { const p0 = polarToXY(0, R - 10); const p1 = polarToXY(0, R + 6); return (
            <line x1={p0.x} y1={p0.y} x2={p1.x} y2={p1.y} stroke="#4ade80" strokeWidth="2" strokeLinecap="round" />
          )})()}

          {/* Side ticks at ±25 and ±50 cents */}
          {[-MAX_DEG, -MAX_DEG/2, MAX_DEG/2, MAX_DEG].map(deg => {
            const p0 = polarToXY(deg, R - 6)
            const p1 = polarToXY(deg, R + 4)
            return <line key={deg} x1={p0.x} y1={p0.y} x2={p1.x} y2={p1.y} stroke="rgba(255,255,255,0.25)" strokeWidth="1.5" strokeLinecap="round" />
          })}

          {/* Needle — rotated around pivot via CSS transform so transition works */}
          <g
            style={{
              transformOrigin: `${CX}px ${CY}px`,
              transform: `rotate(${needleDeg}deg)`,
              transition: 'transform 0.08s ease-out',
            }}
          >
            <line
              x1={CX} y1={CY}
              x2={CX} y2={CY - 70}
              stroke={needleColor}
              strokeWidth="2.5"
              strokeLinecap="round"
              style={{ transition: 'stroke 0.15s' }}
            />
          </g>

          {/* Pivot */}
          <circle cx={CX} cy={CY} r="4" fill="rgba(255,255,255,0.55)" />
        </svg>

        {/* Cent labels */}
        <div className="gauge-labels">
          <span>-50</span>
          <span>0</span>
          <span>+50</span>
        </div>
      </div>

      {/* Note readout */}
      <div className={`tuner-readout${inTune ? ' in-tune' : ''}`}>
        {active && noteInfo ? (
          <>
            <span className="readout-note">{noteInfo.note}<span className="readout-octave">{noteInfo.octave}</span></span>
            <span className="readout-freq">{noteInfo.freq} Hz</span>
            <span className="readout-cents">{cents > 0 ? '+' : ''}{cents} ¢</span>
            {inTune && <span className="readout-intune">✓ In Tune</span>}
          </>
        ) : (
          <span className="readout-idle">—</span>
        )}
      </div>

      {error && <p className="tuner-error">{error}</p>}

      {/* Toggle */}
      <button
        className={`tuner-toggle${active ? ' stop' : ''}`}
        onClick={active ? stopTuner : startTuner}
      >
        {active ? 'Stop' : 'Start Tuner'}
      </button>
    </div>
  )
}
