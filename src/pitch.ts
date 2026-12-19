// ── Pitch detection (McLeod Pitch Method) ─────────────────────────
// Returns the fundamental frequency of `buffer` in Hz, or -1 when there is no
// clear pitch (silence, noise).
//
// The normalised square difference function (NSDF) peaks at every lag that is
// a whole number of periods. Each positive lobe's highest point is a "key
// maximum"; the fundamental is the FIRST key maximum that comes close to the
// strongest one. Taking simply the first peak above a fixed level — as this
// used to — jumps an octave up on strings whose 2nd harmonic is louder than
// the fundamental (most low guitar and bass strings), and taking the single
// strongest peak can land an octave down.

const MIN_FREQ = 28     // just under B0 (30.9 Hz), the low string of a 5-string bass
const MAX_FREQ = 1400   // above the 12th fret of the high E string (659 Hz) with room to spare
const SILENCE_RMS   = 0.008
const MIN_CLARITY   = 0.5   // strongest key maximum must reach this to count as pitched
const KEY_MAX_RATIO = 0.9   // first key maximum within this fraction of the strongest wins

// Samples needed to hear two full periods of the lowest note; the analyser's
// buffer must be at least this long or low bass strings cannot be detected.
export function minBufferSize(sampleRate: number): number {
  return Math.ceil((sampleRate / MIN_FREQ) * 2)
}

export function detectPitch(buffer: Float32Array, sampleRate: number): number {
  const N = buffer.length

  // prefix[i] = sum of squares of the first i samples — gives each lag's
  // normalising energy without a second inner loop.
  const prefix = new Float64Array(N + 1)
  for (let i = 0; i < N; i++) prefix[i + 1] = prefix[i] + buffer[i] * buffer[i]
  const total = prefix[N]
  if (Math.sqrt(total / N) < SILENCE_RMS) return -1

  const minLag = Math.max(2, Math.floor(sampleRate / MAX_FREQ))
  const maxLag = Math.min(Math.ceil(sampleRate / MIN_FREQ), Math.floor(N / 2))
  if (maxLag <= minLag + 2) return -1

  // m(lag) = 2·Σ x[i]·x[i+lag] / (Σ x[i]² + Σ x[i+lag]²)
  const nsdf = new Float32Array(maxLag + 2)
  for (let lag = minLag; lag <= maxLag + 1; lag++) {
    let acf = 0
    for (let i = 0; i < N - lag; i++) acf += buffer[i] * buffer[i + lag]
    const energy = prefix[N - lag] + (total - prefix[lag])
    nsdf[lag] = energy > 0 ? (2 * acf) / energy : 0
  }

  // Skip the tail of the lobe around lag 0 (it is not a period), then record
  // the highest point of every positive lobe after it.
  let lag = minLag
  while (lag <= maxLag && nsdf[lag] > 0) lag++

  const keyMaxima: number[] = []
  let lobeBest = -1
  for (; lag <= maxLag; lag++) {
    if (nsdf[lag] > 0) {
      if (lobeBest === -1 || nsdf[lag] > nsdf[lobeBest]) lobeBest = lag
    } else if (lobeBest !== -1) {
      keyMaxima.push(lobeBest)
      lobeBest = -1
    }
  }
  if (lobeBest !== -1) keyMaxima.push(lobeBest)
  if (keyMaxima.length === 0) return -1

  let strongest = 0
  for (const k of keyMaxima) strongest = Math.max(strongest, nsdf[k])
  if (strongest < MIN_CLARITY) return -1

  const peak = keyMaxima.find(k => nsdf[k] >= strongest * KEY_MAX_RATIO)!

  // Parabolic interpolation for sub-sample accuracy
  const y1 = nsdf[peak - 1], y2 = nsdf[peak], y3 = nsdf[peak + 1]
  const curve = 2 * y2 - y1 - y3
  const period = curve > 0 ? peak + (y3 - y1) / (2 * curve) : peak

  return sampleRate / period
}
