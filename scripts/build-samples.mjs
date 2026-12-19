// Builds the compact instrument samples the app plays (public/samples/) from
// the FreePats sound banks that ship with the TrebleMaker DAW:
//
//   piano   "Upright Piano KW"          CC0, one sample every minor third
//   guitar  "Spanish classical guitar"  CC0, one sample every 2-3 semitones
//
// Each sample becomes a short mono MP3 named after its MIDI note number; the
// app pitch-shifts the nearest one to reach the notes in between.
// Requires ffmpeg on PATH.
//
//   node scripts/build-samples.mjs <path to TrebleMaker/data/Instruments>
import { readFileSync, mkdirSync, rmSync, writeFileSync, statSync, readdirSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const srcRoot = process.argv[2]
if (!srcRoot) {
  console.error('usage: node scripts/build-samples.mjs <TrebleMaker/data/Instruments>')
  process.exit(1)
}
const outRoot = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'samples')

const PITCH = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }
function noteToMidi(name) {
  const m = /^([A-G])(#?)(-?\d+)$/.exec(name)
  if (!m) throw new Error(`bad note name ${name}`)
  return PITCH[m[1]] + (m[2] ? 1 : 0) + (Number(m[3]) + 1) * 12
}

const TARGET_PEAK_DB = -4   // headroom for MP3 overshoot and pitch-shifting
const TARGET_RMS_DB  = -22  // same average loudness for every note

const VOICES = {
  // The soft layer is the one complete, evenly spaced set in this bank.
  piano:  { layer: 0, pick: () => true, seconds: midi => (midi < 48 ? 4 : midi < 84 ? 3 : 2) },
  guitar: {
    layer: 0,
    pick: name => ['E2', 'G2', 'B2', 'D3', 'F3', 'G#3', 'B3', 'D4', 'F4', 'G4', 'A#4', 'C#5', 'E5', 'G5'].includes(name),
    seconds: () => 3,
  },
}

for (const [voice, cfg] of Object.entries(VOICES)) {
  const bank = JSON.parse(readFileSync(join(srcRoot, voice, `${voice}.json`), 'utf8'))
  const outDir = join(outRoot, voice)
  rmSync(outDir, { recursive: true, force: true })
  mkdirSync(outDir, { recursive: true })

  const midis = []
  for (const [name, file] of Object.entries(bank.layers[cfg.layer].urls)) {
    if (!cfg.pick(name)) continue
    const midi = noteToMidi(name)
    const secs = cfg.seconds(midi)
    const src = join(srcRoot, voice, 'samples', file)
    const chain = [
      // mix to mono first so the levels measured below are the ones we encode
      'pan=mono|c0=0.5*c0+0.5*c1',
      // drop any silence before the attack so notes start on time
      'silenceremove=start_periods=1:start_threshold=-55dB',
      `atrim=0:${secs}`,
      `afade=t=out:st=${secs - 0.5}:d=0.5`,
    ]
    // Level every sample the same way: the banks are normalised to full scale
    // per file, which leaves some notes much louder than their neighbours and
    // lets MP3 encoding overshoot into clipping. Aim for an even loudness and
    // keep the peak well clear of full scale.
    const probe = spawnSync('ffmpeg', [
      '-v', 'info', '-i', src,
      '-af', [...chain, 'astats=measure_overall=Peak_level+RMS_level:measure_perchannel=none'].join(','),
      '-f', 'null', '-',
    ], { encoding: 'utf8' })
    const stat = label => Number(new RegExp(`${label} dB: (-?[\\d.]+)`).exec(probe.stderr)?.[1])
    const peak = stat('Peak level'), rms = stat('RMS level')
    if (!Number.isFinite(peak) || !Number.isFinite(rms)) throw new Error(`could not measure ${file}:\n${probe.stderr}`)
    const gainDb = Math.min(TARGET_PEAK_DB - peak, TARGET_RMS_DB - rms)
    const res = spawnSync('ffmpeg', [
      '-y', '-v', 'error', '-i', src,
      '-af', [...chain, `volume=${gainDb.toFixed(2)}dB`].join(','),
      '-ar', '44100', '-c:a', 'libmp3lame', '-q:a', '4',
      join(outDir, `${midi}.mp3`),
    ], { encoding: 'utf8' })
    if (res.status !== 0) throw new Error(`ffmpeg failed for ${file}:\n${res.stderr}`)
    midis.push(midi)
  }
  midis.sort((a, b) => a - b)
  const bytes = readdirSync(outDir).reduce((sum, f) => sum + statSync(join(outDir, f)).size, 0)
  console.log(`${voice}: ${midis.length} samples, ${(bytes / 1024).toFixed(0)} KB  [${midis.join(', ')}]`)
}

writeFileSync(join(outRoot, 'README.txt'), `Instrument samples from the FreePats project (http://freepats.zenvoid.org),
both published under the Creative Commons CC0 public domain dedication:

  piano/   Upright Piano KW - recorded by Gonzalo and Roberto, 2017
  guitar/  Spanish classical guitar - recorded by Roberto, 2008

Files are named by MIDI note number. Regenerate with scripts/build-samples.mjs.
`)
