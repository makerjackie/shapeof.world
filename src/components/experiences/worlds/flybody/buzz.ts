import { getSiteBgmController } from '~/lib/site-bgm'
import { isWorldPaused } from '~/lib/world-playback'
import kitchen from './art/kitchen.m4a?url&no-inline'
import flight from './art/flight.m4a?url&no-inline'
import palm from './art/palm.m4a?url&no-inline'
import touch from './art/touch.m4a?url&no-inline'
import { CRUISE_HZ, FIRST_HZ, LAUNCH_SECONDS, RETURN_SECONDS } from './model'

const files = { palm, flight, touch, kitchen }
type Clip = keyof typeof files
type Voice = { source: AudioBufferSourceNode; level: AudioParam }

/** Unlock on a gesture. Leave the room tone at its mastered level between actions. */
export class Buzz {
	private context?: AudioContext
	private output?: GainNode
	private enabled = false
	private closed = false
	private readonly site = getSiteBgmController()
	private readonly unwatch = this.site.subscribe(() => this.sync())
	private readonly cancel = new AbortController()
	private buffers: Partial<Record<Clip, AudioBuffer>> = {}
	private effects = new Set<Voice>()
	private drone?: Voice
	private speed = 0
	private generation = 0
	private initial?: Promise<void>
	private room?: Voice

	private audible() {
		return this.enabled && !this.closed && !this.site.isMuted() && !document.hidden && !isWorldPaused()
	}
	private async load(c: AudioContext) {
		const load = async (clip: Clip) => {
			try {
				const response = await fetch(files[clip], { signal: this.cancel.signal })
				if (!response.ok) return
				this.buffers[clip] = await c.decodeAudioData(await response.arrayBuffer())
				this.sync()
			} catch {
				/* The model remains usable if the device lacks an AAC decoder. */
			}
		}
		void load('kitchen')
		await Promise.all([load('touch'), load('flight'), load('palm')])
	}
	enable() {
		this.enabled = true
		this.sync()
	}
	private sync() {
		const on = this.audible()
		if (on && !this.context && window.AudioContext) {
			try {
				const c = (this.context = new AudioContext())
				this.output = c.createGain()
				this.output.gain.value = 0
				this.output.connect(c.destination)
				this.initial = this.load(c)
			} catch {
				return
			}
		}
		const c = this.context
		if (!c || !this.output || this.closed) return
		if (!on) this.stop()
		if (on && c.state !== 'running') void c.resume().catch(() => {})
		this.output.gain.setTargetAtTime(on ? 1 : 0, c.currentTime, 0.008)
		if (!on) return
		if (!this.room) this.room = this.start('kitchen', 1, 1, true)
		this.tune()
	}
	private start(clip: Clip, rate = 1, volume = 1, loop = false, pan = 0): Voice | undefined {
		const c = this.context,
			buffer = this.buffers[clip]
		if (!this.audible() || !c || !buffer || !this.output) return
		const source = c.createBufferSource(),
			gain = c.createGain()
		source.buffer = buffer
		source.loop = loop
		source.playbackRate.value = rate
		source.connect(gain)
		gain.gain.value = volume
		if (pan) {
			const stereo = c.createStereoPanner()
			stereo.pan.value = pan
			gain.connect(stereo).connect(this.output)
		} else gain.connect(this.output)
		const voice = { source, level: gain.gain }
		if (clip !== 'kitchen') this.effects.add(voice)
		source.onended = () => {
			this.effects.delete(voice)
			source.disconnect()
			gain.disconnect()
		}
		source.start()
		return voice
	}
	private fade(voice: Voice) {
		const t = this.context!.currentTime
		voice.level.cancelScheduledValues(t)
		voice.level.setTargetAtTime(0, t, 0.008)
		voice.source.stop(t + 0.046)
	}
	private tune() {
		if (!this.speed) {
			if (this.drone) this.fade(this.drone)
			this.drone = undefined
			return
		}
		// Even when the fundamental is subsonic, the partials slow at the
		// same rate. Do not add a fictional audible carrier at slow speed.
		if (!this.drone) this.drone = this.start('flight', this.speed, 0, true)
		const voice = this.drone
		if (!voice) return
		const t = this.context!.currentTime
		voice.source.playbackRate.setTargetAtTime(this.speed, t, 0.022)
		voice.level.setTargetAtTime(Math.min(0.85, Math.sqrt(this.speed) * 1.6), t, 0.028)
	}
	hover(rate: number) {
		if (rate === this.speed) return
		this.speed = rate
		this.tune()
	}
	tap() {
		this.start('touch')
	}
	wind(rate = 1) {
		this.start('palm', rate)
	}
	async swat(pan: number, short: boolean) {
		const key = this.generation
		const before = performance.now()
		await this.initial
		const lag = (performance.now() - before) * 0.001
		if (this.generation !== key || !this.audible() || lag > 0.35) return
		if (lag < 0.18) this.wind()
		const voice = this.start('flight', FIRST_HZ / CRUISE_HZ, 0, true, 0.63 * pan)
		if (!voice) return
		const t = this.context!.currentTime - lag,
			start = t + LAUNCH_SECONDS,
			end = t + (short ? 0.42 : RETURN_SECONDS)
		voice.source.playbackRate.setValueAtTime(1, start + 3 / FIRST_HZ)
		voice.level.setValueAtTime(0, start)
		voice.level.linearRampToValueAtTime(0.96, start + 0.009)
		voice.level.exponentialRampToValueAtTime(0.0002, start + 0.18)
		if (!short) {
			voice.level.setValueAtTime(0.0002, end - 0.42)
			voice.level.exponentialRampToValueAtTime(0.84, end - 0.12)
		}
		voice.level.linearRampToValueAtTime(0, end)
		voice.source.stop(end + 0.02)
	}
	stop() {
		this.generation++
		for (const v of this.effects) this.fade(v)
		this.effects.clear()
		this.drone = undefined
	}
	playbackChanged() {
		this.sync()
	}
	dispose() {
		this.closed = true
		this.cancel.abort()
		this.unwatch()
		this.stop()
		this.room?.source.stop()
		void this.context?.close().catch(() => {})
	}
}
