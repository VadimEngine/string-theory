import { useState, useRef, useEffect } from 'react'
import { NOTE_NAMES, FLAT_NOTE_NAMES, ROOT_NAMES, PC_FROM_A, usesFlatEnharmonic } from '../music'
import { playNote, loadVoice } from '../audio'
import { usePianoScroll } from '../hooks'
import ScrollBar from './ScrollBar'
import { SCALE_INTERVALS, CHORD_INTERVALS } from './scaleChordData'
import PatternDropdown from './PatternDropdown'
import Toggle from './Toggle'
import Piano from './Piano'
import Fretboard, { NoteStyle } from './Fretboard'
import './Scales.css'

const SCALE_DESCRIPTIONS: Record<string, string> = {
  'Major Pentatonic': '5-note major, no half steps',
  'Minor Pentatonic': '5-note minor, foundation of rock & blues',
  'Blues':            'Minor pentatonic + blue note (b5)',
  'Major':            'Ionian · Major Scale',
  'Minor':            'Aeolian · Natural minor',
  'Dorian':           'Minor with a bright 6th',
  'Phrygian':         'Dark, Spanish-sounding',
  'Lydian':           'Dreamy, floating',
  'Mixolydian':       'Bluesy, rock',
  'Locrian':          'Unstable, tense',
  'Harmonic Minor':   'Natural minor with raised 7th',
  'Melodic Minor':    'Natural minor with raised 6th & 7th',
  'Hungarian Minor':  'Exotic, gypsy flavor',
  'Double Harmonic':  'Byzantine, Arabic sound',
  'Whole Tone':       'All whole steps, 6-note symmetric',
  'Diminished':       '8-note alternating whole & half steps',
  'Chromatic':        'All 12 semitones',
}

type Mode       = 'scales' | 'chords'
type Instrument = 'guitar' | 'piano'

export default function ScalesLearn() {
  const [mode, setMode]               = useState<Mode>('scales')
  const [instrument, setInstrument]   = useState<Instrument>('guitar')
  const [root, setRoot]               = useState(4)
  const [patternType, setPatternType] = useState('Major')
  const [showLabels, setShowLabels]   = useState(true)

  const [chordMode, setChordMode]       = useState(false)

  const pianoScrollRef = useRef<HTMLDivElement>(null)
  usePianoScroll(pianoScrollRef, instrument === 'piano')

  // Fetch the instrument's samples ahead of the first tap
  useEffect(() => { void loadVoice(instrument) }, [instrument])

  const intervals    = (mode === 'scales' ? SCALE_INTERVALS : CHORD_INTERVALS)[patternType]
  const noteSet      = new Set(intervals.map(i => (root + i) % 12))
  const flatKey      = usesFlatEnharmonic(root, patternType)
  const names        = flatKey ? FLAT_NOTE_NAMES : NOTE_NAMES
  const degreeNames  = intervals.map(i => names[(root + i) % 12])
  if (mode === 'scales') degreeNames.push(names[root])
  const noteList     = degreeNames.join(' – ')
  const patternLabel = mode === 'scales'
    ? `${ROOT_NAMES[root]} ${patternType} Scale`
    : `${ROOT_NAMES[root]} ${patternType}`

  function press(midi: number) {
    if (chordMode && mode === 'chords') {
      // Root at or to the left of the pressed note (nearest below)
      const semAbove = ((midi - root) % 12 + 12) % 12
      const baseRoot = midi - semAbove
      intervals.forEach(interval => playNote(baseRoot + interval, { voice: instrument }))
    } else {
      playNote(midi, { voice: instrument })
    }
  }

  function getKeyClass(midi: number): string {
    const pc = midi % 12
    if (pc === root) return ' lit-root'
    if (noteSet.has(pc)) return ' lit-scale'
    return ''
  }

  function getNoteDisplay(midi: number): NoteStyle | null {
    const pc = midi % 12
    if (!noteSet.has(pc)) return null
    const isRoot = pc === root
    return {
      fill:      isRoot ? '#4ade80' : 'rgba(255,255,255,0.14)',
      stroke:    isRoot ? 'rgba(74,222,128,0.7)' : 'rgba(255,255,255,0.45)',
      labelFill: isRoot ? '#000' : '#fff',
      label:     names[pc],
    }
  }

  return (
    <div className="scales">

      {/* ── Top selectors row ───────────────────────────────── */}
      <div className="selectors-row">
        <div className="seg-control">
          {(['scales', 'chords'] as Mode[]).map(m => (
            <button key={m}
              className={`seg-btn${mode === m ? ' active' : ''}`}
              onClick={() => {
                const avail = m === 'scales' ? SCALE_INTERVALS : CHORD_INTERVALS
                if (!avail[patternType]) setPatternType('Major')
                if (m === 'scales') setChordMode(false)
                setMode(m)
              }}
            >{m === 'scales' ? 'Scales' : 'Chords'}</button>
          ))}
        </div>
        <div className="seg-control">
          {(['guitar', 'piano'] as Instrument[]).map(inst => (
            <button key={inst}
              className={`seg-btn${instrument === inst ? ' active' : ''}`}
              onClick={() => setInstrument(inst)}
            >{inst.charAt(0).toUpperCase() + inst.slice(1)}</button>
          ))}
        </div>
      </div>

      {/* ── Pattern type dropdown + chord mode toggle ──────────── */}
      <div className="scale-type-row">
        <PatternDropdown
          kind={mode === 'scales' ? 'scale' : 'chord'}
          value={patternType}
          onChange={setPatternType}
        />
      </div>

      {/* ── Root note picker ─────────────────────────────────── */}
      <div className="root-picker">
        {PC_FROM_A.map(pc => (
          <button key={pc}
            className={`root-btn${root === pc ? ' active' : ''}`}
            onClick={() => setRoot(pc)}
            translate="no"
          >{ROOT_NAMES[pc]}</button>
        ))}
      </div>

      {/* ── Scale / chord info ───────────────────────────────── */}
      <div className="scale-info">
        <span className="scale-title">{patternLabel}</span>
        <span className="scale-notes-text" translate="no">{noteList}</span>
        {mode === 'scales' && SCALE_DESCRIPTIONS[patternType] && (
          <span className="scale-description">{SCALE_DESCRIPTIONS[patternType]}</span>
        )}
        <div className="scale-legend">
          <span className="legend-item">
            <svg width="14" height="14"><circle cx="7" cy="7" r="6" fill="#4ade80" /></svg>
            Root
          </span>
          <span className="legend-item">
            <svg width="14" height="14">
              <circle cx="7" cy="7" r="6"
                fill="rgba(255,255,255,0.14)" stroke="rgba(255,255,255,0.45)" strokeWidth="1.5" />
            </svg>
            {mode === 'chords' ? 'Chord tone' : 'Scale note'}
          </span>
          {mode === 'chords' && (
            <Toggle label="Chord mode" className="chord-mode-label"
              checked={chordMode} onChange={setChordMode} />
          )}
        </div>
      </div>

      {/* ── Guitar fretboard ─────────────────────────────────── */}
      {instrument === 'guitar' && (
        <Fretboard onPress={press} getNoteDisplay={getNoteDisplay} showLabels />
      )}

      {/* ── Piano ────────────────────────────────────────────── */}
      {instrument === 'piano' && (
        <>
          <div className="sp-controls">
            <Toggle label="Note labels" checked={showLabels} onChange={setShowLabels} />
          </div>

          <div className="piano-wrap">
            <div className="piano-scroll" ref={pianoScrollRef}>
              <div className="piano-spacer" />
              <Piano onPress={press} getKeyClass={getKeyClass} showLabels={showLabels} />
              <div className="piano-spacer" />
            </div>
            <ScrollBar target={pianoScrollRef} />
          </div>
        </>
      )}
    </div>
  )
}
