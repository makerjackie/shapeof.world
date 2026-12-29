/**
 * The lesson in numbers: how much string is left at each fret, how often it swings, and the first line of
 * Songbie laid out on the four strings. No DOM, no audio, no drawing, so the tests can hold all of it.
 */
import { FRET_COUNT, OPEN_STRING_MIDI, SCALE_LENGTH, fretZ } from './ukulele-geometry'
import { noteToMidi, type Arrangement, type NoteEvent } from './ukulele-arranger'
import { SONGS } from './ukulele-songs'

/** The strings are drawn this many times slower than they really move. */
export const SLOWER = 100
/** The little trace covers this much real time, so it takes one second to draw at that speed. */
export const TRACE_SECONDS = 0.01

/** The A string: the lesson starts on it because its open note is the 440 everyone tunes to. */
export const LESSON_STRING = 3
export const OCTAVE = 12

export const openHz = (s: number) => 440 * 2 ** ((OPEN_STRING_MIDI[s] - 69) / 12)
/** Swings per second of string `s` held at fret `f`. */
export const stringHz = (s: number, f: number) => openHz(s) * 2 ** (f / 12)
/** Share of the string that can still move, 1 with no finger on it. */
export const stringLeft = (f: number) => 2 ** (-f / 12)

/** Which fret a finger at `z` presses: anywhere behind fret n and in front of fret n - 1 is fret n. 0 is off the board. */
export function fretAt(z: number): number {
  if (z < -SCALE_LENGTH) return 0
  for (let n = 1; n <= FRET_COUNT; n++) if (z <= fretZ(n)) return n
  return FRET_COUNT
}

/** Where a fingertip sits for fret `f`: just behind the wire. The open string is touched beyond the nut. */
export const fingerZ = (f: number) => (f > 0 ? fretZ(f) - 0.36 * (fretZ(f) - fretZ(f - 1)) : -SCALE_LENGTH - 0.0075)

export type Place = { s: number; f: number }

/** The easiest place for a note: the lowest fret that has it. */
export function easiestPlace(midi: number): Place | null {
  let best: Place | null = null
  OPEN_STRING_MIDI.forEach((open, s) => {
    const f = midi - open
    if (f >= 0 && f <= FRET_COUNT && (!best || f < best.f)) best = { s, f }
  })
  return best
}

export type LineNote = { place: number; beat: number; beats: number; midi: number }

const LINE_NOTES = 14
/** The song book has Songbie in G. In C its first line falls on the open strings. */
const G_TO_C = -7

function firstLine() {
  const song = SONGS.find((s) => s.id === 'songbie')!
  const melody = song.melody.slice(0, LINE_NOTES)
  const from = melody[0][0]
  const at = melody.map(([, name]) => easiestPlace(noteToMidi(name) + G_TO_C)!)
  // open strings first, from G to A, then the places that need a finger
  const places = at
    .filter((p, i) => at.findIndex((q) => q.s === p.s && q.f === p.f) === i)
    .sort((a, b) => Math.sign(a.f) - Math.sign(b.f) || a.s - b.s)
  const notes: Array<LineNote> = melody.map(([beat, name, beats], i) => ({
    place: places.findIndex((q) => q.s === at[i].s && q.f === at[i].f),
    beat: beat - from,
    beats,
    midi: noteToMidi(name) + G_TO_C,
  }))
  return { places, notes }
}

/** `PLACES`: every spot the line needs. `LINE`: its fourteen notes, each pointing at one of them. */
export const { places: PLACES, notes: LINE } = firstLine()
export const OPEN_PLACES = PLACES.filter((p) => p.f === 0).length

/** The words of the line, and how many notes each syllable is sung on. By Li Shutong (1880-1942). */
export const LINE_WORDS: ReadonlyArray<readonly [string, number]> = [
  ['长', 1], ['亭', 2], ['外', 1], ['，', 0], ['古', 1], ['道', 1], ['边', 1], ['，', 0],
  ['芳', 1], ['草', 2], ['碧', 1], ['连', 2], ['天', 1],
]

/** The line as something the song player can play: the tune alone, no accompaniment. */
export function lineArrangement(bpm = 76): Arrangement {
  const song = SONGS.find((s) => s.id === 'songbie')!
  const spb = 60 / bpm
  const events: Array<NoteEvent> = LINE.map((n, id) => ({
    id, beat: n.beat, t: n.beat * spb, s: PLACES[n.place].s, f: PLACES[n.place].f,
    vel: n.beat % 4 === 0 ? 0.8 : 0.7, durBeats: n.beats, kind: 'melody', midi: n.midi,
  }))
  const last = LINE[LINE.length - 1]
  return {
    song, spb, events,
    perString: [0, 1, 2, 3].map((s) => events.filter((e) => e.s === s)),
    duration: (last.beat + last.beats) * spb,
    totalBars: 4, finaleBeat: last.beat,
    chordAt: () => 'C', chordList: [], sectionIndexAt: () => 0,
  }
}

/** Amplitude of overtone `n` for a string pulled into a triangle at `up` (0..1) and let go; the peak is 1. */
export const pluckMode = (n: number, up: number) =>
  (2 * Math.sin(n * Math.PI * up)) / (n * n * Math.PI * Math.PI * up * (1 - up))
