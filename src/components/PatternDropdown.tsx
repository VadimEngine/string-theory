import { useState, useRef, useEffect } from 'react'
import { SCALE_GROUPS, CHORD_GROUPS, SCALE_DISPLAY_NAMES } from './scaleChordData'

export type PatternKind = 'scale' | 'chord'

// What to show for a scale/chord type ("Major" → "Major / Ionian" for scales).
export function patternDisplayName(kind: PatternKind, type: string): string {
  return kind === 'scale' ? (SCALE_DISPLAY_NAMES[type] ?? type) : type
}

interface PatternDropdownProps {
  kind: PatternKind
  value: string
  onChange: (type: string) => void
  fullWidth?: boolean
}

// Grouped picker for a scale or chord type. Closes on selection or on a tap
// anywhere outside it.
export default function PatternDropdown({ kind, value, onChange, fullWidth = false }: PatternDropdownProps) {
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    function onOutside(e: PointerEvent) {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', onOutside)
    return () => document.removeEventListener('pointerdown', onOutside)
  }, [open])

  // Switching between scales and chords replaces the list underneath it
  useEffect(() => { setOpen(false) }, [kind])

  const groups = kind === 'scale' ? SCALE_GROUPS : CHORD_GROUPS

  return (
    <div className="pattern-dropdown" ref={rootRef} style={fullWidth ? { display: 'block' } : undefined}>
      <button
        className={`pattern-trigger${open ? ' open' : ''}`}
        style={fullWidth ? { width: '100%' } : undefined}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen(v => !v)}
      >
        <span>{patternDisplayName(kind, value)}</span>
        <svg width="10" height="6" viewBox="0 0 10 6" fill="none" aria-hidden>
          <path d="M1 1l4 4 4-4" stroke="currentColor" strokeWidth="1.6"
            strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>

      {open && (
        <div className="pattern-menu" role="listbox">
          {groups.map(group => (
            <div key={group.label}>
              <div className="pattern-group-label">{group.label}</div>
              {group.types.map(type => (
                <button key={type}
                  role="option"
                  aria-selected={value === type}
                  className={`pattern-item${value === type ? ' active' : ''}`}
                  onClick={() => { onChange(type); setOpen(false) }}
                >{patternDisplayName(kind, type)}</button>
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
