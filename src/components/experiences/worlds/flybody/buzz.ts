import { getSiteBgmController } from '~/lib/site-bgm'
import { isWorldPaused } from '~/lib/world-playback'
import { generator } from './hairs'
import { CRUISE_HZ, FIRST_HZ, LAUNCH_SECONDS, RETURN_SECONDS, SLOW } from './model'

/** A short fly-by. The room has a stationary spectrum and fixed gain.
 * No sound is requested from the browser before an interaction. */
export class Buzz {
	private context?: AudioContext
	private level?: GainNode
	private wings?: OscillatorNode
	private enabled = false
	private site = getSiteBgmController()
	private unwatch = this.site.subscribe(() => this.sync())

	private open() {
		if (!window.AudioContext) return
		const c = (this.context = new AudioContext())
		const level = (this.level = c.createGain())
		level.gain.value = 0
		level.connect(c.destination)

		const room = c.createBufferSource(),
			random = generator(914)
		const air = c.createBuffer(1, c.sampleRate * 4, c.sampleRate)
		const noise = air.getChannelData(0)
		for (let i = 0; i < noise.length; i++) noise[i] = (2 * random() - 1) * 0.009
		const low = c.createBiquadFilter(),
			high = c.createBiquadFilter()
		low.type = 'lowpass'
		low.frequency.value = 730
		high.type = 'highpass'
		high.frequency.value = 105
		room.buffer = air
		room.loop = true
		room.connect(high).connect(low).connect(level)
		room.start()
	}

	private sync() {
		const on = this.enabled && !this.site.isMuted() && !document.hidden && !isWorldPaused()
		if (!on) this.stop()
		if (on && !this.context) {
			try {
				this.open()
			} catch {
				return
			}
		}
		const c = this.context
		if (!c || !this.level) return
		if (on && c.state !== 'running') void c.resume().catch(() => {})
		this.level.gain.setTargetAtTime(on ? 1 : 0, c.currentTime, 0.018)
	}

	play(slow: boolean, pan: number, short: boolean) {
		this.enabled = true
		this.sync()
		const c = this.context,
			level = this.level
		// At 300× even the 277 Hz wing beat falls below 1 Hz.
		const rate = slow ? FIRST_HZ / SLOW : FIRST_HZ
		if (!c || !level || this.site.isMuted() || rate < 20 || isWorldPaused() || document.hidden) return
		this.stop()
		const wing = (this.wings = c.createOscillator()),
			gain = c.createGain(),
			travel = c.createStereoPanner()
		const t = c.currentTime + LAUNCH_SECONDS
		const wave = c.createPeriodicWave(new Float32Array(7), new Float32Array([0, 1, 0.56, 0.29, 0.157, 0.066, 0.033]))
		wing.setPeriodicWave(wave)
		wing.frequency.setValueAtTime(rate, t)
		wing.frequency.setValueAtTime(CRUISE_HZ, t + 3 / rate)
		gain.gain.setValueAtTime(0, t)
		gain.gain.linearRampToValueAtTime(0.057, t + 0.009)
		gain.gain.exponentialRampToValueAtTime(0.0002, t + 0.19)
		travel.pan.setValueAtTime(0.12, t)
		travel.pan.linearRampToValueAtTime(0.74 * pan, t + 0.13)
		const end = c.currentTime + (short ? 0.42 : RETURN_SECONDS)
		if (!short) {
			gain.gain.setValueAtTime(0.0002, end - 0.42)
			gain.gain.exponentialRampToValueAtTime(0.034, end - 0.108)
			travel.pan.linearRampToValueAtTime(0.12, end - 0.1)
		}
		gain.gain.linearRampToValueAtTime(0, end)
		wing.connect(gain).connect(travel).connect(level)
		wing.start(t)
		wing.stop(end + 0.012)
		wing.onended = () => {
			if (this.wings === wing) this.wings = undefined
		}
	}
	private stop() {
		this.wings?.stop()
		this.wings = undefined
	}
	hush = () => {
		this.enabled = false
		this.sync()
	}
	dispose() {
		this.unwatch()
		this.stop()
		void this.context?.close().catch(() => {})
	}
}
