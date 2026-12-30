import { getSiteBgmController } from '~/lib/site-bgm'
import { markWorldContact } from '~/lib/app-bridge'
import { joinAmbience, loadRecording, tamePeaks } from '~/lib/sound-buffer'
import { isWorldAudioBlocked, subscribeWorldAudio } from '~/lib/world-playback'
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
	private room?: Voice
	private kitchenLoop?: ReturnType<typeof joinAmbience>
	private release = subscribeWorldAudio(() => this.sync())

	constructor() {
		const options = { capture: true, signal: this.cancel.signal }
		// Start decoding on press, before the button releases the hand.
		const unlock = (event: Event) => { if (event.isTrusted) this.enable() }
		window.addEventListener('pointerdown', unlock, options)
		window.addEventListener('keydown', unlock, options)
	}

	private audible() {
		return this.enabled && !this.closed && !this.site.isMuted() && !document.hidden && !isWorldAudioBlocked()
	}
	private async load(c: AudioContext, clip: Clip) {
		const buffer = await loadRecording(c, files[clip], this.cancel.signal)
		if (!buffer || this.closed) return
		if (clip === 'kitchen') this.kitchenLoop = joinAmbience(buffer)
		if (clip === 'touch') tamePeaks(buffer, .1)
		this.buffers[clip] = buffer
		this.sync()
	}
	enable() {
		if (this.closed || (navigator.userActivation && !navigator.userActivation.hasBeenActive)) return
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
				for (const clip of Object.keys(files) as Clip[]) void this.load(c, clip)
			} catch {
				return
			}
		}
		const c = this.context
		if (!c || !this.output || this.closed) return
		if (!on) {
			for (const voice of this.effects) {
				voice.source.stop()
				voice.source.disconnect()
			}
			this.effects.clear()
			this.drone = undefined
			this.room?.source.stop()
			this.room = undefined
		}
		if (on && c.state !== 'running') void c.resume().catch(() => {})
		this.output.gain.setTargetAtTime(on ? 1 : 0, c.currentTime, 0.008)
		if (!on) return
		if (!this.room) this.room = this.start('kitchen', 1, 1, true)
		this.tune()
	}
	private start(clip: Clip, rate = 1, volume = 1, loop = false, pan = 0): Voice | undefined {
		const c = this.context,
			buffer = this.buffers[clip]
		if (!this.audible() || !c || !buffer || !this.output || (!loop && c.state !== 'running')) return
		if (this.effects.size >= 6 && clip !== 'kitchen') return
		const source = c.createBufferSource(),
			gain = c.createGain()
		source.buffer = buffer
		source.loop = loop
		// The wing recording is a complete 109-cycle period. Never trim it.
		if (clip === 'flight') source.loopEnd = buffer.duration
		if (clip === 'kitchen' && this.kitchenLoop) Object.assign(source, this.kitchenLoop)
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
		// Remove the quiet lead-in before changing the speed of the hand.
		source.start(0, clip === 'palm' ? .098 : clip === 'touch' ? .01 : source.loopStart)
		if (!loop) markWorldContact()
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
		voice.level.setTargetAtTime(Math.min(0.58, Math.sqrt(this.speed) * 1.1), t, 0.028)
	}
	hover(rate: number) {
		if (rate === this.speed) return
		this.speed = rate
		this.tune()
	}
	tap() {
		this.start('touch', 1, 3.58)
	}
	wind(rate = 1) {
		this.start('palm', rate)
	}
	swat(pan: number, short: boolean) {
		// The fly's push and the hand's impact follow even on a silent device.
		markWorldContact()
		// A cold decoder must never send a late swipe or launch.
		if (!this.audible() || this.context?.state !== 'running') return
		this.wind()
		const voice = this.start('flight', FIRST_HZ / CRUISE_HZ, 0, true, 0.63 * pan)
		if (!voice) return
		const t = this.context.currentTime,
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
		this.release()
		this.stop()
		this.room?.source.stop()
		void this.context?.close().catch(() => {})
	}
}
