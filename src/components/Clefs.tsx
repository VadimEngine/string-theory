// Clefs drawn as vector shapes rather than the Unicode glyphs (𝄞 𝄢): those
// come from whatever music font the device happens to have — each with its
// own size and baseline, and some phones have none — so they could not be
// lined up with the staff reliably.
//
// Both are drawn in units where one staff space (line to line) is 10, with
// the origin on the line the clef names, then scaled to the staff.

interface ClefProps {
  x: number        // horizontal centre of the clef
  lineY: number    // y of the line the clef marks (G for treble, F for bass)
  space: number    // distance between staff lines
  color?: string
}

const DEFAULT_COLOR = 'rgba(255,255,255,0.7)'

// G clef: the spiral is centred on the G line (second from the bottom); the
// whole shape runs from a little above the staff to a little below it.
export function TrebleClef({ x, lineY, space, color = DEFAULT_COLOR }: ClefProps) {
  return (
    <g transform={`translate(${x} ${lineY}) scale(${space / 10})`}
      fill="none" stroke={color} strokeLinecap="round" strokeLinejoin="round">
      <path strokeWidth="2.3" d="
        M 1.5 5.5
        C -4 6.5 -7 0 -3.5 -5
        C 0 -10.5 9.5 -9 10.5 -0.5
        C 11.5 8.5 4 14.5 -3.5 13.5
        C -12.5 12.5 -16.5 3 -12.5 -6.5
        C -9 -15 1 -22 5 -31.5
        C 7.5 -37.5 6.5 -44 2.5 -46
        C -1 -44.5 -4 -39 -3 -31.5
        L 3.5 18.5
        C 4.5 25.5 0 29 -5 27.5" />
      <circle cx="-5.6" cy="24.6" r="3" fill={color} stroke="none" />
    </g>
  )
}

// F clef: the head sits on the F line (second from the top) and the two dots
// sit in the spaces either side of it.
export function BassClef({ x, lineY, space, color = DEFAULT_COLOR }: ClefProps) {
  return (
    <g transform={`translate(${x} ${lineY}) scale(${space / 10})`}
      fill="none" stroke={color} strokeLinecap="round" strokeLinejoin="round">
      <path strokeWidth="2.5" d="
        M -11.5 0.5
        C -12.5 -7.5 -4 -11 2.5 -9.5
        C 9.5 -8 12.5 -1 10.5 6.5
        C 8 16 -0.5 23.5 -12 28" />
      <circle cx="-9.2" cy="0.4" r="3.4" fill={color} stroke="none" />
      <circle cx="17.5" cy="-5" r="1.9" fill={color} stroke="none" />
      <circle cx="17.5" cy="5" r="1.9" fill={color} stroke="none" />
    </g>
  )
}
