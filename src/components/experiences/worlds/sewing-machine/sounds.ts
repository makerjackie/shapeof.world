import { haptic } from '~/lib/app-bridge'
import { SoundBank } from '~/lib/sound-bank'
import { recordings } from './recordings'
import { isWorldAudioMuted, isWorldPaused } from '~/lib/world-playback'
import { CATCH, CLOTH, DEG, LOW_EYE, POINT, TURN, clamp, needleRise } from './model'

function penetration() {
	let a = Math.PI,
		b = TURN
	for (let i = 0; i < 32; i++) {
		const mid = (a + b) / 2
		if (needleRise(mid) + LOW_EYE - POINT > CLOTH) a = mid
		else b = mid
	}
	return (a + b) * 0.5
}

// Each is a separate, short impulse. Only the cloth impact is placed at
// first penetration. The other contacts suggest play in an old mechanism.
const events = [
	[0, 'crank', 0.83],
	[CATCH, 'shuttle', 0.43],
	[139 * DEG, 'pawl', 0.47],
	[198 * DEG, 'shuttle', 0.65],
	[251 * DEG, 'crank', 0.51],
	[penetration(), 'cloth', 0.62],
	[323 * DEG, 'pawl', 0.34],
] as const
type Voice = (typeof events)[number][1]
type Impact = { voice: Voice; volume: number; when: number }
export function impacts(from: number, to: number) {
	if (!Number.isFinite(to) || !Number.isFinite(from) || from === to) return []
	if (Math.abs(to) > 1e10 || Math.abs(from) > 1e10) return []
	const ahead = to > from
	// A jump spanning many turns should not sound like a queued burst.
	from = to - clamp(to - from, -2 * TURN, 2 * TURN)
	const hits: Impact[] = []
	const first = Math.floor(Math.min(from, to) / TURN),
		last = Math.floor(Math.max(from, to) / TURN)
	for (let i = first; i <= last; i++) {
		for (const [phase, voice, volume] of events) {
			const angle = i * TURN + phase
			if (ahead ? angle > from && angle <= to : angle < from && angle >= to) {
				hits.push({ voice, volume, when: (angle - from) / (to - from) })
			}
		}
	}
	return ahead ? hits : hits.reverse()
}

export class MachineSound {
	private bank = new SoundBank(recordings)
	private muted = true
	private awake = false
	private previous = -1

	unlock = () => {
		this.awake = true
		if (!this.muted) this.bank.open()
	}
	setMuted(next: boolean) {
		this.muted = next
		if (next) this.sleep()
		else this.resume()
	}
	hush() {
		this.previous = -1
		this.bank.stop()
	}
	sleep() { this.hush() }
	resume() { if (this.awake && !this.muted) this.bank.open() }
	turn(from: number, to: number, dt: number) {
		if (from === to) return
		const contacts = impacts(from, to)
		if (contacts.some(({ voice }) => voice === 'cloth')) haptic('tick', 0.7)
		const rate = Math.abs(to - from) / (Math.max(dt, .009) * TURN)
		// Even the fast run uses individual downstrokes. A tape of twelve
		// stitches would drift when the visitor reverses the handwheel.
		for (const { voice, volume, when } of contacts) {
			const needle = voice === 'cloth'
			if (!needle && (voice !== 'shuttle' || volume < .6)) continue
			const delay = Math.min(.018, dt) * when
			const t = performance.now() / 1000 + delay
			if (t - this.previous < .022) continue
			this.previous = t
			if (this.muted || document.hidden || isWorldPaused() || isWorldAudioMuted()) continue
			const power = (needle ? .98 : .81) / Math.sqrt(Math.max(1, .29 * rate))
			this.bank.play(needle ? 'needle' : 'shuttle', power, .97 + .05 * Math.min(1, rate / 5), delay)
		}
	}
	dispose() {
		this.awake = false
		this.bank.close()
	}
}
