import { haptic } from '~/lib/app-bridge'
import { SoundBank } from '~/lib/sound-bank'
import { recordings } from './recordings'
import { AIR_SECONDS, arrivals, smooth, weather, type PlaceId } from './model'
import type { ModeId } from './Scene'
import type { LayerId } from './timeline'
type Fields = { rumble: number; river: number; shore: number; stones: number; wind: number }
type ShotId = 'entry' | 'impact' | 'surge' | 'call' | 'stones'

export type Hearing = { mode: ModeId; opening: boolean; playing: boolean; layer: LayerId; place: PlaceId; clear: boolean; /** slider, 0 to 1 */ u: number; /** seconds, minutes or years */ value: number }
/** How loud each running sound is, 0 to 1. */
export function levels({ mode, opening, playing, place, clear, value: t }: Hearing): Fields {
  const out: Fields = { rumble: 0, river: 0, shore: 0, stones: 0, wind: 0 }
  if (opening || !playing || mode === 'globe') return out
  if (mode === 'fall' && t >= 0) out.rumble = .72 * (1 - smooth(6, 30, t))
  if (mode === 'hole') out.rumble = .87 * (1 - smooth(260, 520, t))
  if (mode === 'stand') {
    const w = weather(place, t), stonesAt = arrivals(place).find(a => a.id === 'stones')!.at, alive = 1 - smooth(stonesAt, stonesAt + 14, t)
    out.rumble = Math.min(1, w.shake * 1.15 + w.wind * .3)
    out.stones = w.stones * .8; out.wind = w.dark * .5
    if (place === 'tanis') out.river = .2 + .5 * alive
    if (place === 'gulf' || place === 'europe') out.shore = .4 + .25 * alive + .35 * Math.min(1, Math.abs(w.water) / 12)
  }
  if (mode === 'after') { const back = clear ? 1 : smooth(4.5, 22, t); out.wind = clear ? .08 : .75 - .5 * smooth(1.6, 12, t); out.river = .6 * back }
  return out
}
/** Moments that set off a single sound: when, which, how loud, and how much of the high end the distance has taken away. */
export type Cue = { at: number; shot: ShotId; loud: number; cut: number }
export function cues(mode: ModeId, place: PlaceId): Cue[] {
  if (mode === 'fall') return [{ at: -AIR_SECONDS, shot: 'entry', loud: .75, cut: 20000 }, { at: 0, shot: 'impact', loud: 1, cut: 20000 }]
  if (mode !== 'stand') return []
  const list: Cue[] = place === 'india' ? [] : [{ at: -.3, shot: 'call', loud: place === 'europe' ? .3 : .5, cut: 1800 }]
  for (const { id, at } of arrivals(place)) {
    // India is farther than any place the 2022 Tonga blast was heard, so nothing is played there.
    if (id === 'boom' && place !== 'india') list.push({ at, shot: 'impact', loud: { gulf: .9, tanis: .6, europe: .32 }[place], cut: { gulf: 900, tanis: 420, europe: 260 }[place] })
    if (id === 'stones') list.push({ at, shot: 'stones', loud: .92, cut: 14000 })
    if (id === 'surge' || id === 'tsunami') list.push({ at, shot: 'surge', loud: id === 'surge' ? .7 : place === 'gulf' ? 1 : .6, cut: 20000 })
  }
  return list
}

export class Sound {
  private bank = new SoundBank(recordings, {}, 5)
  private last = { key: '', value: 0, u: 0 }
  private muted = false
  private hidden = false
  private closed = false

  wake() {
    if (!this.closed && !this.muted && !this.hidden) this.bank.open()
  }

  mute(next: boolean) {
    const was = this.muted
    this.muted = next
    if (next) this.bank.stop()
    else if (was) this.wake()
  }

  rest(hidden: boolean) {
    this.hidden = hidden
    if (hidden) this.bank.stop()
  }

  /** No airborne sound before the rock reaches the atmosphere. The
   * surface pressure wave still arrives at each observer's own time. */
  update(now: Hearing) {
    if (this.closed) return
    const key = now.mode + now.place + now.layer + now.opening
    const before = this.last
    const jumped = key !== before.key || Math.abs(now.u - before.u) > .02 || now.u < before.u
    this.last = { key, value: now.value, u: now.u }
    if (!now.playing || now.opening || now.mode === 'globe' || this.hidden || document.hidden ||
        (now.mode === 'fall' && now.value < -AIR_SECONDS)) {
      this.bank.stop()
      return
    }
    if (key !== before.key) this.bank.stop()
    else if (jumped) this.bank.cancelShots()
    const level = levels(now)
    const water = level.river + level.shore
    const ground = Math.max(level.rumble, .32 * level.wind)
    if (!this.muted) this.bank.bed('field', [water, ground], 1, water ? 9800 : 1230)
    const from = jumped ? now.value - 1e-3 : before.value
    for (const cue of cues(now.mode, now.place)) {
      if (cue.at <= from || cue.at > now.value) continue
      if (cue.shot === 'impact') haptic('rumble', cue.loud)
      if (cue.shot === 'stones' || cue.shot === 'surge') haptic('tap', .52)
      if (this.muted) continue
      this.bank.play(cue.shot, cue.loud, 1, 0, cue.shot === 'impact' ? 'event' : 'action',
        { pan: 0, hz: cue.cut })
    }
  }

  close() {
    this.closed = true
    this.bank.close()
  }
}
