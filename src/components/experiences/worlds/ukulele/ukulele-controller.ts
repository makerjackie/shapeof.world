// The imperative half of the world: the scene, the sound, the frame loop and what a touch on the strings means.
// The React component is the view; it gets UI state through `onUi` and calls the methods below.
//
// The lesson runs through six steps (see STEPS). The song player opens on top of the last one from the menu, and
// going to any step closes it.
import { getSiteBgmController } from '~/lib/site-bgm'
import { worldPrefersReducedMotion } from '~/lib/world-motion'

import { arrange, type Arrangement, type Song } from './ukulele-arranger'
import { UkulelePlayer } from './ukulele-audio'
import { FRET_COUNT, SCALE_LENGTH, fretZ, stringX } from './ukulele-geometry'
import { LESSON_STRING, LINE, OCTAVE, PLACES, fingerZ, fretAt, lineArrangement, openHz, stringHz } from './ukulele-lesson'
import { MAX_MIDI_BYTES, parseMidi, songFromMidi } from './ukulele-midi'
import { UkuleleScene, type Shot } from './ukulele-scene'
import { SONGS } from './ukulele-songs'
import { drawChordBox, drawTab, TAB_PROGRESS_BAND, tabScale } from './ukulele-tab'
import { THEMES, type ThemeId } from './ukulele-theme'
import { drawTrace } from './ukulele-trace'

export const STEPS = ['open', 'one', 'press', 'half', 'four', 'song'] as const
export type StepId = (typeof STEPS)[number]

export type Toast = { text: string; bad: boolean }

export type UiState = {
  step: StepId
  /** What the visitor (or the button on their behalf) has done, per step. */
  done: Partial<Record<StepId, boolean>>
  /** The finger on the lesson string, and the note heard last. */
  fret: number
  hz: number
  /** Which of PLACES have been touched. */
  tried: ReadonlyArray<number>
  /** The first line: how many notes have sounded, whether the visitor is playing it, whether they finished it. */
  notes: number
  turn: boolean
  finished: boolean
  /** The song player, when it is open. */
  song: number
  playing: boolean
  time: number
  songs: ReadonlyArray<Song>
  /** Song length in seconds, parallel to `songs`. */
  durations: ReadonlyArray<number>
  tab: boolean
  muted: boolean
  look: ThemeId
  toast: Toast | null
  /** The browser could not start WebGL. */
  failure: 'webgl' | null
}

export const INITIAL_UI: UiState = {
  step: 'open', done: {}, fret: 0, hz: 0, tried: [], notes: 0, turn: false, finished: false,
  song: -1, playing: false, time: 0, songs: SONGS, durations: SONGS.map(() => 0),
  tab: false, muted: false, look: 'amber', toast: null, failure: null,
}

/** The parts of the page that follow the picture from frame to frame. */
export type Marks = {
  root: HTMLElement
  trace: HTMLCanvasElement | null
  handle: HTMLElement | null
  ruler: SVGSVGElement | null
  left: HTMLElement | null
  rest: HTMLElement | null
  places: ReadonlyArray<HTMLElement | null>
  thread: SVGSVGElement | null
  tab: HTMLCanvasElement | null
  diagram: HTMLCanvasElement | null
}

export type ControllerDeps = {
  canvas: HTMLCanvasElement
  marks: () => Marks | null
  /** Always returns the current translator (it changes with the language). */
  tx: () => (text: string) => string
  onUi: (patch: Partial<UiState>) => void
  registerInteraction: () => void
  finish: () => void
  look: ThemeId
}

const STORE_LOOK = 'oneworld:ukulele:look'
const STORE_IMPORTS = 'oneworld:ukulele:imports'
const ALL = [0, 1, 2, 3]
const A = LESSON_STRING

const SHOTS: Record<StepId, Shot> = { open: 'whole', one: 'string', press: 'string', half: 'string', four: 'neck', song: 'neck' }

const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x))

function readStore(key: string): string | null {
  try {
    return window.localStorage.getItem(key)
  } catch {
    return null
  }
}
function writeStore(key: string, value: string): boolean {
  try {
    window.localStorage.setItem(key, value)
    return true
  } catch {
    return false
  }
}

export function savedLook(): ThemeId | null {
  const v = readStore(STORE_LOOK)
  return v === 'amber' || v === 'neon' ? v : null
}

function toBase64(bytes: Uint8Array): string {
  let s = ''
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(s)
}
const fromBase64 = (text: string) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0))

type Grip =
  | { kind: 'finger' }
  | { kind: 'pull'; s: number; up: number; x0: number }
  | { kind: 'strum'; x: number }

export class UkuleleController {
  private d: ControllerDeps
  private scene: UkuleleScene
  private player = new UkulelePlayer()
  private unsubscribe?: () => void
  private songs: Array<Song> = SONGS.slice()
  private arrangements = new Map<string, Arrangement>()
  private line = lineArrangement()
  private ui: UiState

  /** What the player is sounding, and the last event of it each string has shown. */
  private score: Arrangement | null = null
  private seen = [-1, -1, -1, -1]
  private heard = { s: A, f: 0, at: -99, vel: 0 }
  private grip: Grip | null = null
  private timers = new Set<ReturnType<typeof setTimeout>>()
  private toastTimer: ReturnType<typeof setTimeout> | null = null
  private nextIdle = 0
  private touched = false
  private posed = false
  private chord = ''

  private raf = 0
  private last = 0
  private now = 0
  private disposed = false
  private frameEma = 1 / 60
  private nextAdapt = 0
  private pr: number
  private readonly prMax: number
  private width = 0
  private height = 0

  constructor(deps: ControllerDeps) {
    this.d = deps
    this.ui = { ...INITIAL_UI, look: deps.look }
    const small = window.matchMedia('(pointer: coarse)').matches
    this.prMax = Math.min(window.devicePixelRatio || 1, 2)
    this.pr = this.prMax
    this.scene = new UkuleleScene(deps.canvas, THEMES[deps.look], { small })
    try {
      this.loadImports()
      this.player.onEnd = () => this.handleEnd()
      this.set({ look: deps.look, songs: this.songs.slice(), durations: this.songs.map((s) => this.arrangementFor(s).duration) })
      const settings = getSiteBgmController()
      const sync = () => {
        const muted = settings.isMuted()
        if (muted === this.ui.muted) return
        this.set({ muted })
      }
      this.unsubscribe = settings.subscribe(sync)
      sync()
      document.addEventListener('visibilitychange', this.onVisibility)
      this.last = performance.now()
      this.now = this.last / 1000
    } catch (error) {
      this.scene.dispose() // never leave a WebGL context behind
      throw error
    }
    // the open strings are worked out ahead, so the very first pluck sounds at once
    ;[A, 0, 1, 2].forEach((s, i) => this.later(500 + i * 260, () => this.player.prepare(s, 0), true))
    this.raf = requestAnimationFrame(this.frame)
  }

  // ---- lifecycle --------------------------------------------------------------------------------
  dispose() {
    this.disposed = true
    cancelAnimationFrame(this.raf)
    document.removeEventListener('visibilitychange', this.onVisibility)
    this.cancel()
    this.keep.forEach(clearTimeout)
    if (this.toastTimer) clearTimeout(this.toastTimer)
    this.unsubscribe?.()
    this.player.dispose()
    this.scene.dispose()
  }

  private onVisibility = () => {
    if (document.visibilityState === 'hidden') this.player.suspendForSystem()
    else this.player.resumeFromSystem()
  }

  /** In CSS pixels. */
  resize(w: number, h: number) {
    if (w < 2 || h < 2) return
    this.width = w
    this.height = h
    this.scene.resize(w, h, this.pr)
  }

  private set(patch: Partial<UiState>) {
    this.ui = { ...this.ui, ...patch }
    this.d.onUi(patch)
  }

  private keep = new Set<ReturnType<typeof setTimeout>>()
  /** Something to do in a moment. Leaving the step forgets it, unless `always`. */
  private later(ms: number, act: () => void, always = false) {
    const set = always ? this.keep : this.timers
    const id = setTimeout(() => {
      set.delete(id)
      if (!this.disposed) act()
    }, ms)
    set.add(id)
  }
  private cancel() {
    this.timers.forEach(clearTimeout)
    this.timers.clear()
  }

  // ---- the lesson -------------------------------------------------------------------------------
  /** Go to a step from anywhere: stop what is playing, take the fingers off, frame the picture. */
  setStep(step: StepId, opts: { fret?: number; quiet?: boolean } = {}) {
    this.cancel()
    this.stopScore()
    this.grip = null
    this.scene.setHold(null)
    const same = SHOTS[step] === SHOTS[this.ui.step] && this.ui.song < 0
    const fret = step === 'press' ? (opts.fret ?? 0) : step === 'half' ? (opts.fret ?? 0) : 0
    ALL.forEach((s) => this.scene.setFret(s, 0))
    this.scene.setFret(A, fret)
    this.scene.setShot(SHOTS[step])
    this.scene.setFocus(step === 'one' || step === 'press' || step === 'half' ? [A] : ALL)
    this.set({ step, song: -1, playing: false, time: 0, fret, hz: stringHz(A, fret), notes: 0, turn: false, finished: false, tried: step === 'four' ? [] : this.ui.tried, done: { ...this.ui.done, [step]: false } })
    this.heard = { s: A, f: fret, at: -99, vel: 0 }
    const settle = same ? 260 : 900
    if (step === 'one' && !opts.quiet) this.later(settle, () => this.strike(A, 0, 0.9))
    if (step === 'press' && !opts.quiet) for (let f = 1; f <= OCTAVE; f++) this.later(900 + f * 130, () => this.player.prepare(A, f))
    if (step === 'song' && !opts.quiet) this.later(settle, () => this.playLine())
    this.nextIdle = this.now + (step === 'open' ? 0.4 : 4)
  }

  /** The button's way of doing the thing to try here. */
  show() {
    const { step } = this.ui
    this.cancel()
    if (step === 'press') {
      ;[2, 4, 5, 7].forEach((f, i) => this.later(i * 620, () => this.press(f, 0.85)))
      this.finishStep('press')
    } else if (step === 'half') {
      ;[3, 7, 10, 12].forEach((f, i) => this.later(i * 330, () => this.press(f, 0.8)))
      this.later(3 * 330 + 60, () => this.compare())
    } else if (step === 'four') {
      const todo = PLACES.map((_, i) => i).filter((i) => !this.ui.tried.includes(i))
      todo.forEach((i, k) => this.later(k * 520, () => this.touch(i)))
      if (todo.length === 0) this.finishStep('four')
    }
  }

  private finishStep(step: StepId) {
    if (!this.ui.done[step]) this.set({ done: { ...this.ui.done, [step]: true } })
  }

  /** Sound a string and let it swing, both at once. */
  private strike(s: number, f: number, vel: number, up?: number) {
    this.player.strike(s, f, vel)
    this.swing(s, f, vel, up)
  }
  private swing(s: number, f: number, vel: number, up?: number) {
    this.scene.setFret(s, f)
    this.scene.pluck(s, vel, this.now, up)
    this.heard = { s, f, at: this.now, vel }
    this.nextIdle = this.now + 5
    if (this.ui.song < 0) this.set({ hz: stringHz(s, f) })
  }

  /** The lesson finger goes to fret `f` and the string sounds there. */
  press(f: number, vel = 0.8) {
    const fret = clamp(Math.round(f), 0, FRET_COUNT)
    this.set({ fret })
    this.strike(A, fret, vel)
    if (this.ui.step === 'press' && fret > 0 && !this.ui.done.press) this.later(700, () => this.finishStep('press'))
  }

  /** At the halfway fret: this note, the open one, this note again. The ear hears why it is called the same. */
  private compare() {
    if (this.ui.done.half) return
    this.finishStep('half')
    this.scene.brighten()
    this.later(950, () => this.press(0, 0.85))
    this.later(1900, () => this.press(OCTAVE, 0.85))
  }

  /** One of the marked places on the first frets. */
  touch(index: number) {
    const place = PLACES[index]
    if (!place) return
    if (this.ui.step === 'song' && !this.ui.turn) {
      this.cancel()
      this.stopScore()
      this.set({ turn: true, notes: 0, finished: false })
    }
    this.strike(place.s, place.f, 0.85)
    this.flash(index)
    if (this.ui.step === 'four' && !this.ui.tried.includes(index)) {
      const tried = [...this.ui.tried, index]
      this.set({ tried })
      if (tried.length === PLACES.length) this.finishStep('four')
    }
    if (this.ui.step === 'song' && !this.ui.finished && LINE[this.ui.notes]?.place === index) {
      const notes = this.ui.notes + 1
      this.set({ notes, finished: notes === LINE.length })
      if (notes === LINE.length) this.d.finish()
    }
  }

  private flash(index: number) {
    const dot = this.d.marks()?.places[index]
    if (dot) {
      dot.classList.remove('is-hit')
      void dot.offsetWidth // restart the CSS animation
      dot.classList.add('is-hit')
    }
  }

  /** The first line of Songbie, on the places just learned. */
  playLine() {
    this.cancel()
    this.set({ turn: false, finished: false, notes: 0 })
    this.startScore(this.line)
  }

  // ---- playing from a score ---------------------------------------------------------------------
  private startScore(arr: Arrangement, from = 0) {
    this.stopScore()
    this.scene.setFocus(ALL)
    try {
      this.player.load(arr)
    } catch {
      this.showToast(this.d.tx()('这个浏览器没能启动声音。'), true)
      return
    }
    this.score = arr
    this.seen = [-1, -1, -1, -1]
    void this.player.start(from).catch(() => undefined)
  }

  private stopScore() {
    if (!this.score) return
    this.score = null
    this.player.stop()
    ALL.forEach((s) => this.scene.setFret(s, 0))
  }

  /** Show every note of the score as it is heard. */
  private follow() {
    const arr = this.score
    if (!arr || this.player.state !== 'playing') return
    const t = this.player.time
    for (const s of ALL) {
      const list = arr.perString[s]
      let i = this.seen[s]
      while (i + 1 < list.length && list[i + 1].t <= t) i++
      // the finger arrives a moment before the note does
      const next = list[i + 1]
      if (next && next.t - t < 0.09) this.scene.setFret(s, next.f)
      if (i === this.seen[s]) continue
      this.seen[s] = i
      const e = list[i]
      if (t - e.t > 0.2) continue // after a jump
      this.swing(s, e.f, e.vel)
      if (arr === this.line) {
        this.flash(LINE[e.id].place)
        this.set({ notes: e.id + 1 })
      }
    }
  }

  private handleEnd() {
    if (this.disposed) return
    if (this.score === this.line) {
      this.stopScore()
      this.later(1500, () => this.set({ turn: true, notes: 0 })) // long enough to look at the whole thread
      return
    }
    this.set({ playing: false, time: this.score?.duration ?? 0 })
    this.d.finish()
  }

  // ---- the song player ----------------------------------------------------------------------------
  openSong(index: number) {
    const song = this.songs[index]
    if (!song || this.disposed) return
    this.d.registerInteraction()
    this.cancel()
    const arr = this.arrangementFor(song)
    this.scene.setShot('string')
    this.chord = ''
    this.startScore(arr)
    this.set({ step: 'song', song: index, playing: true, time: 0, turn: false, notes: 0, finished: false })
  }

  async togglePlay() {
    if (this.ui.song < 0 || !this.score) return
    this.d.registerInteraction()
    if (this.player.state === 'playing') {
      await this.player.pause()
      this.set({ playing: false })
    } else if (this.player.state === 'paused') {
      await this.player.resume()
      this.set({ playing: true })
    } else {
      this.startScore(this.score)
      this.set({ playing: true })
    }
  }

  async seek(t: number) {
    const arr = this.score
    if (!arr || this.ui.song < 0) return
    this.seen = [-1, -1, -1, -1]
    this.set({ time: t })
    if (this.player.state === 'ended') {
      this.startScore(arr, t)
      this.set({ playing: true })
    } else await this.player.seek(clamp(t, 0, arr.duration))
  }

  /** The strip under the tablature also moves through the song. */
  tabPointer(clientX: number, clientY: number, tab: HTMLCanvasElement) {
    const r = tab.getBoundingClientRect()
    const k = tabScale(r.width, r.height)
    if (!this.score || clientY - r.top < r.height - TAB_PROGRESS_BAND * k) return
    void this.seek(clamp((clientX - r.left - 14 * k) / (r.width - 28 * k), 0, 1) * this.score.duration).catch(() => undefined)
  }

  toggleTab() {
    this.chord = ''
    this.set({ tab: !this.ui.tab })
  }

  toggleMute() {
    this.d.registerInteraction()
    getSiteBgmController().toggleMuted()
  }

  setLook(look: ThemeId) {
    if (look === this.ui.look) return
    writeStore(STORE_LOOK, look)
    this.scene.applyTheme(THEMES[look])
    this.chord = '' // redraw the chord box in the new colours
    this.set({ look })
  }

  nextLook() {
    this.d.registerInteraction()
    this.setLook(this.ui.look === 'amber' ? 'neon' : 'amber')
  }

  // ---- touching the strings -------------------------------------------------------------------------
  /** Any press or key: sound becomes possible from here on. */
  unlock() {
    this.touched = true
    this.player.unlock()
  }

  private stringNear(x: number, z: number, within: number): number {
    let best = -1
    let gap = within
    for (const s of ALL) {
      const d = Math.abs(x - stringX(s, z))
      if (d < gap) {
        gap = d
        best = s
      }
    }
    return best
  }

  pointerDown(px: number, py: number) {
    const p = this.scene.pick(px, py)
    if (!p) return
    const { step, song } = this.ui
    if (song >= 0) {
      void this.togglePlay().catch(() => undefined)
      return
    }
    const alone = step === 'one' || step === 'press' || step === 'half'
    const reach = 26 * this.scene.scale
    const overBoard = p.z < fretZ(FRET_COUNT) + 0.002
    if ((step === 'press' || step === 'half') && overBoard) {
      this.cancel()
      this.grip = { kind: 'finger' }
      this.press(fretAt(p.z), 0.85)
      return
    }
    if (p.z > 0.004 || p.z < -SCALE_LENGTH - 0.02) {
      if (step === 'one') this.strike(A, 0, 0.9)
      return
    }
    const s = alone ? A : this.stringNear(p.x, p.z, Math.max(reach, 0.0065))
    if (s < 0) {
      this.grip = { kind: 'strum', x: p.x }
      return
    }
    const f = alone ? this.ui.fret : (step === 'four' || step === 'song') && overBoard ? fretAt(p.z) : 0
    const zB = f > 0 ? fretZ(f) : -SCALE_LENGTH
    // on the board a tap presses and plucks; over the body the string can be drawn aside and let go
    if (!alone && overBoard) {
      this.strike(s, f, 0.8)
      return
    }
    if (alone && Math.abs(p.x - stringX(A, p.z)) > reach * 1.5) {
      this.strike(A, f, 0.9)
      return
    }
    this.scene.setFret(s, f)
    this.grip = { kind: 'pull', s, up: clamp((p.z - zB) / -zB, 0.1, 0.9), x0: p.x }
    this.scene.setHold({ s, up: this.grip.up, dx: 0.0006 })
  }

  pointerMove(px: number, py: number) {
    const grip = this.grip
    const p = grip && this.scene.pick(px, py)
    if (!grip || !p) return
    if (grip.kind === 'finger') {
      const f = fretAt(p.z)
      if (f !== this.ui.fret) this.press(f, 0.72)
    } else if (grip.kind === 'pull') {
      const dx = p.x - grip.x0
      if (Math.abs(dx) > 0.0095) {
        // pulled too far: it slips off the finger, and the finger goes on to the next string
        this.letGo(1)
        this.grip = { kind: 'strum', x: p.x }
      } else this.scene.setHold({ s: grip.s, up: grip.up, dx })
    } else {
      for (const s of ALL) {
        const at = stringX(s, clamp(p.z, -0.12, 0))
        if ((grip.x - at) * (p.x - at) < 0) this.strike(s, 0, 0.8)
      }
      grip.x = p.x
    }
  }

  pointerUp() {
    const grip = this.grip
    if (!grip) return
    if (grip.kind === 'pull') this.letGo(0.85)
    this.grip = null
    if (grip.kind === 'finger') this.settle()
  }

  /** The finger has come to rest. */
  settle() {
    if (this.ui.step === 'half' && this.ui.fret === OCTAVE) this.compare()
  }

  private letGo(vel: number) {
    if (this.grip?.kind !== 'pull') return
    const { s, up } = this.grip
    this.scene.setHold(null)
    const alone = this.ui.step === 'press' || this.ui.step === 'half'
    this.strike(s, alone ? this.ui.fret : 0, vel, up)
  }

  /** 1 to 4 pluck a string, up and down move the finger, M is the sound. Returns true when the key was used. */
  handleKey(event: KeyboardEvent): boolean {
    const digit = /^(?:Digit|Numpad)([1-4])$/.exec(event.code)
    const { step, song, fret } = this.ui
    if (digit && song < 0) {
      const s = +digit[1] - 1
      this.strike(s, s === A && (step === 'press' || step === 'half') ? fret : 0, 0.85)
      return true
    }
    if ((event.code === 'ArrowUp' || event.code === 'ArrowDown') && (step === 'press' || step === 'half')) {
      this.nudge(event.code === 'ArrowUp' ? 1 : -1)
      return true
    }
    if (event.code === 'KeyM') {
      this.toggleMute()
      return true
    }
    return false
  }

  /** Move the finger by some frets from the keyboard. */
  nudge(by: number) {
    this.cancel()
    this.press(this.ui.fret + by)
    if (this.ui.step === 'half') this.later(500, () => this.settle())
  }

  // ---- songs ------------------------------------------------------------------------------------
  private arrangementFor(song: Song): Arrangement {
    let a = this.arrangements.get(song.id)
    if (!a) {
      a = arrange(song, 7)
      this.arrangements.set(song.id, a)
    }
    return a
  }

  private publishSongs() {
    this.set({ songs: this.songs.slice(), durations: this.songs.map((s) => this.arrangementFor(s).duration) })
  }

  private loadImports() {
    const raw = readStore(STORE_IMPORTS)
    if (!raw) return
    try {
      const list = JSON.parse(raw) as Array<{ title: string; data: string }>
      list.forEach((item) => {
        try {
          this.addSong(songFromMidi(parseMidi(fromBase64(item.data)), item.title))
        } catch {
          /* a stored file that no longer parses is skipped */
        }
      })
    } catch {
      /* corrupt store */
    }
  }

  private addSong(song: Song): number {
    const existing = this.songs.findIndex((s) => s.id === song.id)
    this.arrangements.set(song.id, arrange(song, 7))
    if (existing >= 0) {
      this.songs[existing] = song
      return existing
    }
    this.songs.push(song)
    return this.songs.length - 1
  }

  /**
   * Add a visitor's MIDI file to the list. It is not started automatically: the file picker and the drop are not
   * a reliable "user gesture" for audio (Safari in particular), so the visitor presses the song to hear it.
   */
  async importFile(file: File) {
    const tx = this.d.tx()
    try {
      if (file.size > MAX_MIDI_BYTES) throw new Error('文件太大')
      const bytes = new Uint8Array(await file.arrayBuffer())
      if (this.disposed) return
      const title = file.name.replace(/\.(mid|midi|kar)$/i, '').trim() || 'MIDI'
      const song = songFromMidi(parseMidi(bytes), title)
      this.addSong(song)
      const kept = this.persistImport(title, bytes)
      this.publishSongs()
      this.showToast(kept ? `${tx('已导入')} ${title}` : `${tx('已导入')} ${title} · ${tx('文件较大，刷新后不会保留')}`, false)
    } catch (error) {
      this.showToast(tx(error instanceof Error ? error.message : '导入失败'), true)
    }
  }

  /** Returns false when the browser would not store it (private mode, quota). */
  private persistImport(title: string, bytes: Uint8Array): boolean {
    let list: Array<{ title: string; data: string }> = []
    try {
      list = JSON.parse(readStore(STORE_IMPORTS) ?? '[]')
    } catch {
      list = []
    }
    list = list.filter((item) => item.title !== title)
    list.push({ title, data: toBase64(bytes) })
    return writeStore(STORE_IMPORTS, JSON.stringify(list))
  }

  removeImported(id: string) {
    const i = this.songs.findIndex((s) => s.id === id && s.imported)
    if (i < 0) return
    const song = this.songs[i]
    if (this.ui.song === i) this.setStep('song', { quiet: true })
    else if (this.ui.song > i) this.set({ song: this.ui.song - 1 })
    this.songs.splice(i, 1)
    this.arrangements.delete(song.id)
    try {
      const list = (JSON.parse(readStore(STORE_IMPORTS) ?? '[]') as Array<{ title: string }>).filter((item) => `midi-${item.title}` !== id)
      writeStore(STORE_IMPORTS, JSON.stringify(list))
    } catch {
      /* ignore */
    }
    this.publishSongs()
  }

  // ---- pictures for posters ------------------------------------------------------------------------
  /** Hold one good moment still: the whole instrument with its strings swinging. `unpose()` lets it go on. */
  pose() {
    this.setStep('open')
    this.scene.snapCamera()
    ALL.forEach((s) => this.scene.pluck(s, 1, this.now - 0.12 - s * 0.05))
    this.posed = true
    return true
  }
  unpose() {
    this.posed = false
  }

  // ---- toast ------------------------------------------------------------------------------------
  private showToast(text: string, bad: boolean) {
    if (this.disposed) return
    if (this.toastTimer) clearTimeout(this.toastTimer)
    this.set({ toast: { text, bad } })
    this.toastTimer = setTimeout(() => this.set({ toast: null }), 3600)
  }

  // ---- frames -----------------------------------------------------------------------------------
  /** Render resolution adapts to the machine: step the ratio down when frames run long, back up when there is room. */
  private adapt(now: number, rawDt: number) {
    if (document.visibilityState !== 'visible' || !this.width) return
    if (rawDt < 0.25) this.frameEma += (rawDt - this.frameEma) * 0.04
    if (now < this.nextAdapt) return
    this.nextAdapt = now + 2500
    if (this.frameEma > 0.027 && this.pr > 1) {
      this.pr = Math.max(1, this.pr - 0.25)
      this.scene.resize(this.width, this.height, this.pr)
    } else if (this.frameEma < 0.0185 && this.pr < this.prMax) {
      this.pr = Math.min(this.prMax, this.pr + 0.25)
      this.scene.resize(this.width, this.height, this.pr)
    }
  }

  /** One animation frame. A render exception is reported once and ends the loop, instead of failing silently every frame. */
  private frame = (nowMs: number) => {
    if (this.disposed) return
    try {
      this.step(nowMs)
    } catch (error) {
      console.error('[ukulele] render failed', error)
      this.set({ failure: 'webgl' })
      return
    }
    this.raf = requestAnimationFrame(this.frame)
  }

  private step(nowMs: number) {
    const dt = (nowMs - this.last) / 1000
    this.last = nowMs
    if (nowMs > 4000) this.adapt(nowMs, dt)
    if (!this.posed) this.now += clamp(dt, 0, 0.1)
    const calm = worldPrefersReducedMotion()

    this.follow()
    this.idle(calm)
    this.scene.render(this.now, dt, calm)
    this.place(calm)
    if (this.ui.song >= 0 && this.player.state === 'playing') {
      const t = Math.max(0, this.player.time)
      if (Math.abs(t - this.ui.time) > 0.25) this.set({ time: t })
    }
  }

  /** Nobody has touched it for a while: a string moves by itself, without a sound, to say that it can. */
  private idle(calm: boolean) {
    const { step, song } = this.ui
    if (this.posed || calm || this.now < this.nextIdle || this.grip || this.score || song >= 0) return
    if (step === 'open') {
      ALL.forEach((s) => this.later(s * 170, () => { if (!this.touched && this.ui.step === 'open') this.scene.pluck(s, 0.75, this.now) }, true))
      this.nextIdle = this.now + (this.touched ? 60 : 3.6)
    } else if (step === 'one' || step === 'press' || step === 'half') {
      this.scene.pluck(A, 0.6, this.now)
      this.heard = { s: A, f: this.ui.fret, at: this.now, vel: 0.6 }
      this.nextIdle = this.now + 5
    }
  }

  /** The way the tune goes from place to place. Each stretch bows to its own left, so there and back do not coincide. */
  private weave(thread: SVGSVGElement, spots: ReadonlyArray<readonly [number, number]>) {
    const key = spots.join()
    if (thread.dataset.at === key) return
    thread.dataset.at = key
    LINE.slice(1).forEach((n, i) => {
      const [ax, ay] = spots[LINE[i].place]
      const [bx, by] = spots[n.place]
      const long = Math.hypot(bx - ax, by - ay)
      const path = thread.children[i]
      if (long < 34) return path?.setAttribute('d', '')
      const ux = (bx - ax) / long
      const uy = (by - ay) / long
      const bow = Math.min(26, long * 0.2)
      const end = 14 // stops at the rim of the mark
      path?.setAttribute('d', `M${(ax + ux * end).toFixed(1)} ${(ay + uy * end).toFixed(1)}Q${((ax + bx) / 2 + uy * bow).toFixed(1)} ${((ay + by) / 2 - ux * bow).toFixed(1)} ${(bx - ux * end).toFixed(1)} ${(by - uy * end).toFixed(1)}`)
    })
  }

  /** Put the marks on the page where the instrument is on the screen. */
  private place(calm: boolean) {
    const m = this.d.marks()
    if (!m) return
    const { scene } = this
    const { step, song, fret } = this.ui
    const theme = THEMES[this.ui.look]
    const at = (el: HTMLElement | SVGElement | null, [x, y]: readonly [number, number]) => {
      if (el) el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`
    }

    // the free space beside the neck, for the words and the trace
    const edge = scene.upright ? scene.project(-0.021, 0.004, -0.3)[0] : scene.project(-0.0225, 0.004, -0.27)[1]
    m.root.style.setProperty('--uke-beside', `${edge.toFixed(1)}px`)

    at(m.handle, scene.fingerPoint(A))
    const spots = PLACES.map((p) => scene.project(stringX(p.s, fingerZ(p.f)), 0.0046, fingerZ(p.f)))
    spots.forEach((p, i) => at(m.places[i], p))
    if (m.thread) this.weave(m.thread, spots)

    if (m.ruler) {
      const x = 0.0405
      const a = scene.project(x, 0.002, -SCALE_LENGTH)
      const b = scene.project(x, 0.002, fretZ(fret))
      const c = scene.project(x, 0.002, 0)
      const set = (name: string, p: readonly [number, number], q: readonly [number, number]) => {
        const line = m.ruler!.querySelector(`[data-line="${name}"]`)
        line?.setAttribute('x1', p[0].toFixed(1))
        line?.setAttribute('y1', p[1].toFixed(1))
        line?.setAttribute('x2', q[0].toFixed(1))
        line?.setAttribute('y2', q[1].toFixed(1))
      }
      const tick = (name: string, p: readonly [number, number]) =>
        set(name, scene.upright ? [p[0] - 5, p[1]] : [p[0], p[1] - 5], scene.upright ? [p[0] + 5, p[1]] : [p[0], p[1] + 5])
      set('off', a, b)
      set('on', b, c)
      tick('a', a)
      tick('b', b)
      tick('c', c)
      at(m.left, [(b[0] + c[0]) / 2, (b[1] + c[1]) / 2])
      at(m.rest, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2])
    }

    if (m.trace) {
      const { s, f, at: t0, vel } = this.heard
      drawTrace(m.trace, {
        hz: stringHz(s, f),
        compare: step === 'press' || step === 'half' ? openHz(s) : 0,
        age: this.now - t0, vel, calm, accent: theme.hud.accent, ink: theme.hud.ink,
      })
    }
    if (song >= 0 && this.ui.tab && this.score) {
      const t = this.player.time
      if (m.tab) drawTab(m.tab, this.score, t, theme)
      const chord = this.score.chordAt(Math.max(0, t) / this.score.spb)
      if (m.diagram && chord !== this.chord) {
        this.chord = chord
        drawChordBox(m.diagram, chord, theme)
      }
    }
  }
}
