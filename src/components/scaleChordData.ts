// ── Chord groups for the dropdown ────────────────────────────
export const CHORD_GROUPS = [
  { label: 'Triads',   types: ['Major', 'Minor', 'Sus2', 'Sus4', 'Diminished'] },
  { label: 'Extended', types: ['Dominant 7', 'Major 7', 'Minor 7', 'Add9'] },
]

// ── Pattern intervals ─────────────────────────────────────────
export const SCALE_INTERVALS: Record<string, number[]> = {
  // Pentatonic & Blues
  'Major Pentatonic': [0, 2, 4, 7, 9],
  'Minor Pentatonic': [0, 3, 5, 7, 10],
  'Blues':            [0, 3, 5, 6, 7, 10],
  // Diatonic modes
  'Major':            [0, 2, 4, 5, 7, 9, 11],
  'Minor':            [0, 2, 3, 5, 7, 8, 10],
  'Dorian':           [0, 2, 3, 5, 7, 9, 10],
  'Phrygian':         [0, 1, 3, 5, 7, 8, 10],
  'Lydian':           [0, 2, 4, 6, 7, 9, 11],
  'Mixolydian':       [0, 2, 4, 5, 7, 9, 10],
  'Locrian':          [0, 1, 3, 5, 6, 8, 10],
  // Other heptatonic
  'Harmonic Minor':   [0, 2, 3, 5, 7, 8, 11],
  'Melodic Minor':    [0, 2, 3, 5, 7, 9, 11],
  'Hungarian Minor':  [0, 2, 3, 6, 7, 8, 11],
  'Double Harmonic':  [0, 1, 4, 5, 7, 8, 11],
  // Symmetric
  'Whole Tone':       [0, 2, 4, 6, 8, 10],
  'Diminished':       [0, 2, 3, 5, 6, 8, 9, 11],
  'Chromatic':        [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
}

export const SCALE_GROUPS = [
  { label: 'Pentatonic & Blues', types: ['Major Pentatonic', 'Minor Pentatonic', 'Blues'] },
  { label: 'Diatonic Modes',     types: ['Major', 'Minor', 'Dorian', 'Phrygian', 'Lydian', 'Mixolydian', 'Locrian'] },
  { label: 'Other Scales',       types: ['Harmonic Minor', 'Melodic Minor', 'Hungarian Minor', 'Double Harmonic'] },
  { label: 'Symmetric',          types: ['Whole Tone', 'Diminished', 'Chromatic'] },
]

export const SCALE_DISPLAY_NAMES: Record<string, string> = {
  'Major Pentatonic': 'Major Pentatonic',
  'Minor Pentatonic': 'Minor Pentatonic',
  'Blues':            'Blues',
  'Major':            'Major / Ionian',
  'Minor':            'Minor / Aeolian',
  'Dorian':           'Dorian',
  'Phrygian':         'Phrygian',
  'Lydian':           'Lydian',
  'Mixolydian':       'Mixolydian',
  'Locrian':          'Locrian',
  'Harmonic Minor':   'Harmonic Minor',
  'Melodic Minor':    'Melodic Minor',
  'Hungarian Minor':  'Hungarian Minor',
  'Double Harmonic':  'Double Harmonic Major',
  'Whole Tone':       'Whole Tone',
  'Diminished':       'Diminished',
  'Chromatic':        'Chromatic',
}

export const CHORD_INTERVALS: Record<string, number[]> = {
  'Major':       [0, 4, 7],
  'Minor':       [0, 3, 7],
  'Sus2':        [0, 2, 7],
  'Sus4':        [0, 5, 7],
  'Dominant 7':  [0, 4, 7, 10],
  'Major 7':     [0, 4, 7, 11],
  'Minor 7':     [0, 3, 7, 10],
  'Diminished':  [0, 3, 6],
  'Add9':        [0, 2, 4, 7],
}
