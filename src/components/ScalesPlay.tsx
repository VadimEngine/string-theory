import { useState, useRef, useEffect, useCallback } from 'react'
import { NOTE_NAMES, FLAT_NOTE_NAMES, ROOT_NAMES, PC_FROM_A, MIDDLE_C, WHITE_W, playNote, usesFlatEnharmonic } from '../music'
import { SCALE_INTERVALS, CHORD_INTERVALS, SCALE_GROUPS, CHORD_GROUPS, SCALE_DISPLAY_NAMES } from './scaleChordData'
import Piano from './Piano'
import Fretboard, { NoteStyle } from './Fretboard'
import './Scales.css'
import './ScalesPlay.css'

type Kind       = 'scale' | 'chord'
type Instrument = 'guitar' | 'piano'

interface PlayItem {
  id: string
  kind: Kind
  root: number
  type: string
  beats: number
}

const MIN_BEATS     = 1
const MAX_BEATS     = 16
const DEFAULT_BEATS = 4
const DRAG_THRESHOLD = 6
const MIN_BPM     = 40
const MAX_BPM     = 240
const DEFAULT_BPM = 100
const BPM_STEP    = 5

export default function ScalesPlay() {
  const [items, setItems]           = useState<PlayItem[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [draggingId, setDraggingId] = useState<string | null>(null)
  const [isPlaying, setIsPlaying]   = useState(false)

  const chipRefs      = useRef<Map<string, HTMLDivElement>>(new Map())
  const dragIdRef      = useRef<string | null>(null)
  const dragStartXRef  = useRef(0)
  const dragMovedRef   = useRef(false)
  const playTimeoutRef = useRef<number | null>(null)

  // ── Builder state ─────────────────────────────────────────────
  const [kind, setKind]               = useState<Kind>('scale')
  const [root, setRoot]               = useState(4)
  const [patternType, setPatternType] = useState('Major')
  const [beats, setBeats]             = useState(DEFAULT_BEATS)
  const [bpm, setBpm]                 = useState(DEFAULT_BPM)
  const [dropdownOpen, setDropdownOpen] = useState(false)

  const [instrument, setInstrument] = useState<Instrument>('guitar')
  const [chordMode, setChordMode]   = useState(false)

  const audioCtxRef    = useRef<AudioContext | null>(null)
  const pianoScrollRef = useRef<HTMLDivElement>(null)
  const dropdownRef    = useRef<HTMLDivElement>(null)

  const closeDropdown = useCallback(() => setDropdownOpen(false), [])

  useEffect(() => {
    if (!dropdownOpen) return
    function onOutside(e: PointerEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        closeDropdown()
      }
    }
    document.addEventListener('pointerdown', onOutside)
    return () => document.removeEventListener('pointerdown', onOutside)
  }, [dropdownOpen, closeDropdown])

  useEffect(() => {
    if (instrument !== 'piano') return
    const el = pianoScrollRef.current
    if (!el) return
    el.scrollLeft = MIDDLE_C.left + 24 - el.clientWidth / 2 + WHITE_W / 2
    const onWheel = (e: WheelEvent) => {
      if (e.deltaX !== 0) return
      e.preventDefault()
      el.scrollLeft += e.deltaY
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [instrument])

  useEffect(() => () => { audioCtxRef.current?.close() }, [])

  // ── Playback: cycle through the list and repeat ────────────────
  useEffect(() => {
    if (!isPlaying || items.length === 0) return
    let cancelled = false

    function playStep(i: number) {
      if (cancelled) return
      const item = items[i % items.length]
      setSelectedId(item.id)

      if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') {
        audioCtxRef.current = new AudioContext()
      }
      const ctx = audioCtxRef.current
      const ivals = (item.kind === 'scale' ? SCALE_INTERVALS : CHORD_INTERVALS)[item.type]
      const doPlay = () => ivals.forEach(interval => playNote(item.root + interval, ctx))
      ctx.state === 'suspended' ? ctx.resume().then(doPlay) : doPlay()

      playTimeoutRef.current = window.setTimeout(() => playStep(i + 1), item.beats * (60000 / bpm))
    }

    playStep(0)
    return () => {
      cancelled = true
      if (playTimeoutRef.current !== null) clearTimeout(playTimeoutRef.current)
    }
  }, [isPlaying, items, bpm])

  useEffect(() => {
    if (items.length === 0) setIsPlaying(false)
  }, [items])

  function addItem() {
    setItems(prev => [...prev, { id: crypto.randomUUID(), kind, root, type: patternType, beats }])
  }

  function removeItem(id: string) {
    setItems(prev => prev.filter(i => i.id !== id))
    setSelectedId(sel => (sel === id ? null : sel))
  }

  function selectItem(id: string) {
    setSelectedId(sel => (sel === id ? null : id))
  }

  function togglePlayback() {
    if (items.length === 0) return
    setIsPlaying(p => !p)
  }

  function replaceSelected() {
    if (!selectedId) return
    setItems(prev => prev.map(it =>
      it.id === selectedId ? { ...it, kind, root, type: patternType, beats } : it
    ))
  }

  // ── Drag-to-reorder ───────────────────────────────────────────
  function targetIndex(pointerX: number, draggedId: string, list: PlayItem[]): number {
    let target = 0
    for (const it of list) {
      if (it.id === draggedId) continue
      const el = chipRefs.current.get(it.id)
      if (!el) continue
      const mid = el.getBoundingClientRect().left + el.getBoundingClientRect().width / 2
      if (pointerX > mid) target++
    }
    return target
  }

  function handleChipPointerDown(e: React.PointerEvent<HTMLDivElement>, id: string) {
    if ((e.target as HTMLElement).closest('.play-chip-remove')) return
    dragIdRef.current = id
    dragStartXRef.current = e.clientX
    dragMovedRef.current = false
    e.currentTarget.setPointerCapture(e.pointerId)
  }

  function handleChipPointerMove(e: React.PointerEvent<HTMLDivElement>) {
    const id = dragIdRef.current
    if (!id) return
    if (!dragMovedRef.current) {
      if (Math.abs(e.clientX - dragStartXRef.current) < DRAG_THRESHOLD) return
      dragMovedRef.current = true
      setDraggingId(id)
    }
    setItems(prev => {
      const idx = prev.findIndex(it => it.id === id)
      if (idx === -1) return prev
      const without = prev.filter(it => it.id !== id)
      const target  = Math.min(targetIndex(e.clientX, id, prev), without.length)
      if (target === idx) return prev
      const next = [...without]
      next.splice(target, 0, prev[idx])
      return next
    })
  }

  function handleChipPointerUp(id: string) {
    if (dragIdRef.current !== id) return
    dragIdRef.current = null
    setDraggingId(null)
    if (!dragMovedRef.current) selectItem(id)
    dragMovedRef.current = false
  }

  function handleChipPointerCancel(id: string) {
    if (dragIdRef.current !== id) return
    dragIdRef.current = null
    setDraggingId(null)
    dragMovedRef.current = false
  }

  const selected = items.find(i => i.id === selectedId) ?? null
  // When nothing from the list is selected, show the builder's current scale/chord instead.
  const displaySource: { kind: Kind; root: number; type: string } = selected ?? { kind, root, type: patternType }
  const intervals = (displaySource.kind === 'scale' ? SCALE_INTERVALS : CHORD_INTERVALS)[displaySource.type]
  const noteSet   = new Set(intervals.map(i => (displaySource.root + i) % 12))
  const flatKey   = usesFlatEnharmonic(displaySource.root, displaySource.type)
  const names     = flatKey ? FLAT_NOTE_NAMES : NOTE_NAMES

  function press(midi: number) {
    if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') {
      audioCtxRef.current = new AudioContext()
    }
    const ctx = audioCtxRef.current
    const play = () => {
      if (chordMode && displaySource.kind === 'chord') {
        // Root at or to the left of the pressed note (nearest below)
        const semAbove = ((midi - displaySource.root) % 12 + 12) % 12
        const baseRoot = midi - semAbove
        intervals.forEach(interval => playNote(baseRoot + interval, ctx))
      } else {
        playNote(midi, ctx)
      }
    }
    ctx.state === 'suspended' ? ctx.resume().then(play) : play()
  }

  function getKeyClass(midi: number): string {
    const pc = midi % 12
    if (pc === displaySource.root) return ' lit-root'
    if (noteSet.has(pc)) return ' lit-scale'
    return ''
  }

  function getNoteDisplay(midi: number): NoteStyle | null {
    const pc = midi % 12
    if (!noteSet.has(pc)) return null
    const isRoot = pc === displaySource.root
    return {
      fill:      isRoot ? '#4ade80' : 'rgba(255,255,255,0.14)',
      stroke:    isRoot ? 'rgba(74,222,128,0.7)' : 'rgba(255,255,255,0.45)',
      labelFill: isRoot ? '#000' : '#fff',
      label:     names[pc],
    }
  }

  function itemLabel(source: { kind: Kind; root: number; type: string }): string {
    const typeLabel = source.kind === 'scale' ? (SCALE_DISPLAY_NAMES[source.type] ?? source.type) : source.type
    return `${ROOT_NAMES[source.root]} ${typeLabel}`
  }

  return (
    <div className="scales">

      {/* ── Builder row ──────────────────────────────────────── */}
      <div className="play-builder">
        <div className="selectors-row">
          <div className="seg-control">
            {(['scale', 'chord'] as Kind[]).map(k => (
              <button key={k}
                className={`seg-btn${kind === k ? ' active' : ''}`}
                onClick={() => {
                  const avail = k === 'scale' ? SCALE_INTERVALS : CHORD_INTERVALS
                  if (!avail[patternType]) setPatternType('Major')
                  setDropdownOpen(false)
                  setKind(k)
                }}
              >{k === 'scale' ? 'Scale' : 'Chord'}</button>
            ))}
          </div>

          <div className="beats-stepper">
            <button className="beats-btn" disabled={beats <= MIN_BEATS}
              onClick={() => setBeats(b => Math.max(MIN_BEATS, b - 1))}>−</button>
            <span className="beats-value">{beats} beat{beats !== 1 ? 's' : ''}</span>
            <button className="beats-btn" disabled={beats >= MAX_BEATS}
              onClick={() => setBeats(b => Math.min(MAX_BEATS, b + 1))}>+</button>
          </div>

          <div className="beats-stepper">
            <button className="beats-btn" disabled={bpm <= MIN_BPM}
              onClick={() => setBpm(b => Math.max(MIN_BPM, b - BPM_STEP))}>−</button>
            <span className="beats-value">{bpm} BPM</span>
            <button className="beats-btn" disabled={bpm >= MAX_BPM}
              onClick={() => setBpm(b => Math.min(MAX_BPM, b + BPM_STEP))}>+</button>
          </div>
        </div>

        <div className="scale-type-row">
          <div className="pattern-dropdown" ref={dropdownRef}>
            <button
              className={`pattern-trigger${dropdownOpen ? ' open' : ''}`}
              onClick={() => setDropdownOpen(v => !v)}
            >
              <span>{kind === 'scale' ? (SCALE_DISPLAY_NAMES[patternType] ?? patternType) : patternType}</span>
              <svg width="10" height="6" viewBox="0 0 10 6" fill="none" aria-hidden>
                <path d="M1 1l4 4 4-4" stroke="currentColor" strokeWidth="1.6"
                  strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>

            {dropdownOpen && (
              <div className="pattern-menu">
                {kind === 'scale' ? (
                  SCALE_GROUPS.map(group => (
                    <div key={group.label}>
                      <div className="pattern-group-label">{group.label}</div>
                      {group.types.map(t => (
                        <button key={t}
                          className={`pattern-item${patternType === t ? ' active' : ''}`}
                          onClick={() => { setPatternType(t); setDropdownOpen(false) }}
                        >{SCALE_DISPLAY_NAMES[t] ?? t}</button>
                      ))}
                    </div>
                  ))
                ) : (
                  CHORD_GROUPS.map(group => (
                    <div key={group.label}>
                      <div className="pattern-group-label">{group.label}</div>
                      {group.types.map(t => (
                        <button key={t}
                          className={`pattern-item${patternType === t ? ' active' : ''}`}
                          onClick={() => { setPatternType(t); setDropdownOpen(false) }}
                        >{t}</button>
                      ))}
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        </div>

        <div className="root-picker">
          {PC_FROM_A.map(pc => (
            <button key={pc}
              className={`root-btn${root === pc ? ' active' : ''}`}
              onClick={() => setRoot(pc)}
              translate="no"
            >{ROOT_NAMES[pc]}</button>
          ))}
        </div>

        <div className="play-builder-actions">
          <button className="play-add-btn" onClick={addItem}>+ Add to list</button>
          {selected && (
            <button className="play-replace-btn" onClick={replaceSelected}>Replace selected</button>
          )}
        </div>
      </div>

      {/* ── Transport ────────────────────────────────────────── */}
      <div className="play-transport">
        <button className={`play-transport-btn${isPlaying ? ' playing' : ''}`}
          onClick={togglePlayback}
          disabled={items.length === 0}
        >{isPlaying ? '⏹ Stop' : '▶ Play'}</button>
      </div>

      {/* ── Horizontal beat list ─────────────────────────────── */}
      <div className="play-list-wrap">
        <div className="play-list">
          {items.length === 0 && (
            <div className="play-list-empty">No items yet — build one above and tap "Add to list"</div>
          )}
          {items.map(item => (
            <div key={item.id}
              ref={el => { if (el) chipRefs.current.set(item.id, el); else chipRefs.current.delete(item.id) }}
              className={`play-chip${selectedId === item.id ? ' active' : ''}${draggingId === item.id ? ' dragging' : ''}`}
              onPointerDown={e => handleChipPointerDown(e, item.id)}
              onPointerMove={handleChipPointerMove}
              onPointerUp={() => handleChipPointerUp(item.id)}
              onPointerCancel={() => handleChipPointerCancel(item.id)}
            >
              <span className="play-chip-label" translate="no">{itemLabel(item)}</span>
              <span className="play-chip-beats">{item.beats} beat{item.beats !== 1 ? 's' : ''}</span>
              <button className="play-chip-remove"
                onClick={e => { e.stopPropagation(); removeItem(item.id) }}
                aria-label="Remove">×</button>
            </div>
          ))}
        </div>
      </div>

      {/* ── Instrument selector ─────────────────────────────── */}
      <div className="selectors-row play-instrument-row">
        <div className="seg-control">
          {(['guitar', 'piano'] as Instrument[]).map(inst => (
            <button key={inst}
              className={`seg-btn${instrument === inst ? ' active' : ''}`}
              onClick={() => setInstrument(inst)}
            >{inst.charAt(0).toUpperCase() + inst.slice(1)}</button>
          ))}
        </div>
      </div>

      {/* ── Selected item info ───────────────────────────────── */}
      <div className="scale-info">
        <span className="scale-title" translate="no">{itemLabel(displaySource)}</span>
        {!selected && (
          <span className="scale-description">Current selection — tap an item above to preview it instead</span>
        )}
        {displaySource.kind === 'chord' && (
          <label className="chord-mode-label">
            <span className="labels-toggle-text">Chord mode</span>
            <div className={`toggle-track${chordMode ? ' on' : ''}`}
              onClick={() => setChordMode(v => !v)}>
              <div className="toggle-knob" />
            </div>
          </label>
        )}
      </div>

      {/* ── Guitar fretboard ─────────────────────────────────── */}
      {instrument === 'guitar' && (
        <Fretboard onPress={press} getNoteDisplay={getNoteDisplay} showLabels />
      )}

      {/* ── Piano ────────────────────────────────────────────── */}
      {instrument === 'piano' && (
        <div className="piano-wrap">
          <div className="piano-scroll" ref={pianoScrollRef}>
            <div className="piano-spacer" />
            <Piano onPress={press} getKeyClass={getKeyClass} showLabels />
            <div className="piano-spacer" />
          </div>
        </div>
      )}
    </div>
  )
}
