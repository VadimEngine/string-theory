// ── Shared audio engine ───────────────────────────────────────────
// One AudioContext for the whole app. Notes are played from recorded
// instrument samples (public/samples, see scripts/build-samples.mjs); until a
// voice has finished loading — or if it fails to — a synthesised tone is used
// instead, so there is always sound.

export type Voice = 'piano' | 'guitar'

// MIDI numbers of the recorded samples for each voice. Notes in between are
// reached by pitch-shifting the nearest one.
const SAMPLE_MIDIS: Record<Voice, number[]> = {
  piano:  [21, 24, 27, 30, 33, 36, 39, 42, 45, 48, 51, 54, 57, 60, 63, 66, 69, 72, 75, 78, 81, 84, 87, 90, 93, 96, 99, 102, 105, 108],
  guitar: [40, 43, 47, 50, 53, 56, 59, 62, 65, 67, 70, 73, 76, 79],
}

// Furthest a sample may be shifted before it sounds wrong; beyond this the
// synth is used (only matters for notes outside a voice's recorded range).
const MAX_SHIFT_SEMITONES = 4
// Samples are levelled to a -4dB peak, so one note stays under the limiter
// (which would otherwise audibly squash the louder notes) and chords still
// have room before it kicks in.
const SAMPLE_GAIN = 0.75

// A piano key that is tapped is let go again: without this the full recorded
// ring of every note piles up into a wash. A note is held for PIANO_HOLD
// seconds (or the caller's `duration`, for runs) and then damped.
const PIANO_HOLD = 0.4
const PIANO_RELEASE = 0.18        // time constant of the damping, in seconds
const PIANO_RUN_RELEASE = 0.07    // quicker when the next note of a run follows

let context: AudioContext | null = null
let limiter: DynamicsCompressorNode | null = null

function getContext(): AudioContext {
  if (!context || context.state === 'closed') {
    context = new AudioContext()
    // Several notes (a full chord) can land on the output at the same instant,
    // summing past 0dB and clipping into an audible click. Everything goes
    // through one shared limiter instead of straight out.
    limiter = context.createDynamicsCompressor()
    limiter.threshold.value = -5
    limiter.knee.value      = 4
    limiter.ratio.value     = 16
    limiter.attack.value    = 0.003
    limiter.release.value   = 0.25
    limiter.connect(context.destination)
  }
  return context
}

// ── Sample loading ────────────────────────────────────────────────
const buffers: Record<Voice, Map<number, AudioBuffer>> = { piano: new Map(), guitar: new Map() }
const loading: Partial<Record<Voice, Promise<void>>> = {}

// Fetches and decodes a voice's samples. Safe to call repeatedly; individual
// failures are ignored (those notes fall back to a neighbour or the synth).
export function loadVoice(voice: Voice): Promise<void> {
  if (!loading[voice]) {
    const ctx = getContext()
    loading[voice] = Promise.all(SAMPLE_MIDIS[voice].map(async midi => {
      try {
        const res = await fetch(`${import.meta.env.BASE_URL}samples/${voice}/${midi}.mp3`)
        if (!res.ok) return
        buffers[voice].set(midi, await ctx.decodeAudioData(await res.arrayBuffer()))
      } catch {
        /* offline or undecodable — leave this sample out */
      }
    })).then(() => undefined)
  }
  return loading[voice]!
}

// ── Playing notes ─────────────────────────────────────────────────
// Everything currently sounding or scheduled, so it can be silenced.
interface ActiveNote { gain: GainNode; sources: AudioScheduledSourceNode[] }
const active = new Set<ActiveNote>()

function track(note: ActiveNote) {
  active.add(note)
  note.sources[0].addEventListener('ended', () => active.delete(note))
}

function playSample(ctx: AudioContext, buffer: AudioBuffer, semitones: number, when: number, voice: Voice, duration?: number) {
  const source = ctx.createBufferSource()
  source.buffer = buffer
  source.playbackRate.value = Math.pow(2, semitones / 12)
  const gain = ctx.createGain()
  gain.gain.value = SAMPLE_GAIN
  source.connect(gain)
  gain.connect(limiter!)
  source.start(when)
  if (voice === 'piano') {
    const release = duration === undefined ? PIANO_RELEASE : PIANO_RUN_RELEASE
    const releaseAt = when + (duration ?? PIANO_HOLD)
    gain.gain.setValueAtTime(SAMPLE_GAIN, releaseAt)
    gain.gain.setTargetAtTime(0, releaseAt, release)
    source.stop(releaseAt + release * 8)
  }
  track({ gain, sources: [source] })
}

function playSynth(ctx: AudioContext, midi: number, when: number) {
  const freq = 440 * Math.pow(2, (midi - 69) / 12)
  const dur  = 1.6 + (108 - midi) / 87 * 1.4

  // "Missing fundamental" technique: for low notes, the fundamental sits below
  // what small speakers can reproduce, so we shift energy into the 2nd and 3rd
  // harmonics. The brain still hears the correct pitch (harmonic pattern is enough)
  // but the note cuts through clearly instead of sounding muddy and bass-heavy.
  // low = 0 at F4 and above (no change), 1 at E2 and below (full boost).
  const low = Math.max(0, Math.min(1, (65 - midi) / 25))

  const master = ctx.createGain()
  master.gain.setValueAtTime(0, when)
  master.gain.linearRampToValueAtTime(0.46, when + 0.006)
  master.gain.exponentialRampToValueAtTime(0.26, when + 0.10)
  master.gain.exponentialRampToValueAtTime(0.001, when + dur)
  master.connect(limiter!)

  // [partial, gain-high-notes, gain-low-notes]
  const harmonics: [number, number, number][] = [
    [1, 0.50, 0.12],  // fundamental — pulled back for low notes
    [2, 0.25, 0.52],  // octave — boosted, carries pitch on small speakers
    [3, 0.12, 0.26],  // P5 above octave — adds presence
    [4, 0.06, 0.12],  // 2nd octave
    [6, 0.03, 0.07],
    [8, 0.01, 0.03],
  ]

  const sources = harmonics.map(([p, gHigh, gLow]) => {
    const osc = ctx.createOscillator()
    osc.type = 'sine'
    osc.frequency.value = freq * p
    const g = ctx.createGain()
    g.gain.value = gHigh + (gLow - gHigh) * low
    osc.connect(g); g.connect(master)
    osc.start(when); osc.stop(when + dur + 0.05)
    return osc
  })
  track({ gain: master, sources })
}

function schedule(ctx: AudioContext, midi: number, voice: Voice, when: number, duration?: number) {
  let nearest: number | null = null
  for (const sampleMidi of buffers[voice].keys()) {
    if (nearest === null || Math.abs(sampleMidi - midi) < Math.abs(nearest - midi)) nearest = sampleMidi
  }
  if (nearest !== null && Math.abs(nearest - midi) <= MAX_SHIFT_SEMITONES) {
    playSample(ctx, buffers[voice].get(nearest)!, midi - nearest, when, voice, duration)
  } else {
    playSynth(ctx, midi, when)
  }
}

export interface PlayOptions {
  voice?: Voice    // which instrument's samples to use (default piano)
  delay?: number   // seconds from now, for runs of notes
  duration?: number // seconds the key is held (piano only); default is a short tap
}

// Plays one note. Must first be called from a user gesture (a tap), which is
// what lets the browser start audio; after that it can be called from anywhere.
export function playNote(midi: number, { voice = 'piano', delay = 0, duration }: PlayOptions = {}): void {
  const ctx = getContext()
  void loadVoice(voice)
  const start = () => schedule(ctx, midi, voice, ctx.currentTime + delay, duration)
  if (ctx.state === 'running') start()
  else ctx.resume().then(start, () => { /* audio blocked — nothing to play */ })
}

// Fades out everything sounding and cancels everything still scheduled, so a
// new chord or run does not pile on top of the previous one.
export function stopAllNotes(): void {
  if (!context) return
  const now = context.currentTime
  for (const note of active) {
    note.gain.gain.cancelScheduledValues(now)
    note.gain.gain.setTargetAtTime(0, now, 0.015)
    for (const source of note.sources) {
      try { source.stop(now + 0.08) } catch { /* already stopped */ }
    }
  }
  active.clear()
}
