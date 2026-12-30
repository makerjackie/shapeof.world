import { haptic } from '~/lib/app-bridge'
import { SoundBank } from '~/lib/sound-bank'
import { recordings } from './recordings'
import { noiseBuffer } from '~/lib/ambient-audio'
import { useEffect, useState } from 'react'
import { getSiteBgmController } from '~/lib/site-bgm'
import { isWorldAudioMuted, isWorldPaused, subscribeWorldPlayback } from '~/lib/world-playback'
import { CAR, type CarState } from './model'
import { FIRST, FINAL, recoveryLevel } from './edrive-kinematics'

type Impact = 'latch' | 'plug' | 'bag' | 'panel' | 'release' | 'tick'
type Perspective = {inside?: number; focus?: number; servo?: number; paused?: boolean; downhill?: boolean; disc?: number}
const unit = (x: number) => Math.max(0, Math.min(1, x))

/** The two sounds correspond to two separate paths. A pedal request is not
 * enough to make a friction sound if the generator can handle all of it. */
export function brakeLayers(s:Pick<CarState,'regenKW'|'frictionKW'>) {
	return {
		pads:Math.sqrt(unit(s.frictionKW / 135)),
		generator:recoveryLevel(s.regenKW),
	}
}

// Speed-dependent bands for the drive unit, brakes and cooling fan.
// The recording carries the tyre and road bed.
function graph(c: AudioContext) {
	function filter(type: BiquadFilterType, hz: number, q: number) {
		const b = c.createBiquadFilter()
		b.type = type
		b.frequency.value = hz
		b.Q.value = q
		return b
	}
	const continuous:AudioParam[] = []
	function gain() {
		const g = c.createGain()
		g.gain.value = 0
		continuous.push(g.gain)
		return g
	}

	const master = gain(), cabin = filter('lowpass', 7500, .64)
	cabin.connect(filter('highpass', 40, .64)).connect(master).connect(c.destination)
	const buffer = noiseBuffer(c, 6019)
	const field = c.createBufferSource()
	field.buffer = buffer
	field.loop = true
	field.start()

	function band(q: number, lag = .09) {
		const resonance = filter('bandpass', 220, q), level = gain()
		field.connect(resonance).connect(level).connect(cabin)
		return (hz: number, volume: number, t: number) => {
			resonance.frequency.setTargetAtTime(Math.max(20, Math.min(4800, hz)), t, lag)
			level.gain.setTargetAtTime(.43 * volume, t, lag)
		}
	}
	return {
		master, cabin,
		silence() {
			const now=c.currentTime
			for(const gain of continuous) {
				gain.cancelScheduledValues(now)
				gain.setValueAtTime(0,now)
			}
		},
		fan: band(.62, .27), pad: band(1.3),
		rotor: band(1.2), stator: band(1.4), second: band(1.4), mesh1: band(1.6), mesh2: band(1.6),
	}
}

function blocked() {
	return document.hidden || isWorldPaused() || isWorldAudioMuted() || getSiteBgmController().isMuted()
}

class CarSound {
	private bank = new SoundBank(recordings, {}, 4)
	private context?: AudioContext
	private bus?: ReturnType<typeof graph>
	private paused = false
	private lastUpdate = -1
	private lastHit = -1
	private previousBrake = 0
	private previousCurrent = 0
	private previousTime = 0
	private previousSpeed = 0
	private sliding = false
	private descent = false
	private restarting = true

	silence() {
		this.bank.stop()
		this.bus?.silence()
		this.lastUpdate = this.lastHit = -1
		this.sliding = false
		this.restarting = true
	}

	/** No work on mount besides listeners. Only a real gesture can create a context. */
	connect() {
		const sync = () => {
			const c = this.context
			if (!c) return
			if (blocked()) this.silence()
			// The shell owns its own pause/mute lock. Preserve the listener's
			// request to play if the site and shell are unmuted in either order.
			if (document.hidden || getSiteBgmController().isMuted()) void c.suspend().catch(() => {})
			else if (!isWorldPaused()) void c.resume().catch(() => {})
		}
		const unlock = (e: Event) => {
			if (!e.isTrusted || blocked() || !window.AudioContext || this.context?.state === 'running') return
			try {
				if (!this.context) {
					this.context = new window.AudioContext({latencyHint: 'interactive'})
					this.bus = graph(this.context)
					this.bank.open(this.context)
				}
				void this.context.resume().catch(() => {})
			} catch { this.close() }
		}
		// iOS unlocks at touch end. A bubbling click also handles an unmute
		// gesture whose pointerdown reached the page while it was still muted.
		window.addEventListener('pointerdown', unlock, true)
		window.addEventListener('pointerup', unlock, true)
		window.addEventListener('keydown', unlock, true)
		window.addEventListener('click', unlock)
		document.addEventListener('visibilitychange', sync)
		const unmute = getSiteBgmController().subscribe(sync)
		const unpause = subscribeWorldPlayback({onPause: sync, onResume: sync})
		return () => {
			window.removeEventListener('pointerdown', unlock, true)
			window.removeEventListener('pointerup', unlock, true)
			window.removeEventListener('keydown', unlock, true)
			window.removeEventListener('click', unlock)
			document.removeEventListener('visibilitychange', sync)
			unmute()
			unpause()
			this.close()
		}
	}

	private close() {
		this.silence()
		this.bank.close()
		this.bus?.master.disconnect()
		void this.context?.close().catch(() => {})
		this.bus = this.context = undefined
		this.lastUpdate = this.lastHit = -1
	}

	hit(kind: Impact) {
		haptic(kind === 'bag' || kind === 'plug' ? 'thud' : kind === 'tick' ? 'tick' : 'tap')
		const c = this.context, b = this.bus
		if (!b || !c || c.state !== 'running' || this.paused || blocked() || c.currentTime - this.lastHit < .065) return
		this.lastHit = c.currentTime
		const clip = { latch: 'hatch', plug: 'plug', bag: 'hatch', tick: 'switch', panel: 'panel', release: 'plug' } as const
		this.bank.play(clip[kind], 1, kind === 'bag' ? .71 : kind === 'release' ? 1.14 : 1)
	}

	update(s: CarState, {inside = 0, focus = 0, servo = 0, paused = false, downhill = false, disc = 0}: Perspective = {}) {
		if (downhill !== this.descent || downhill && !paused && s.elapsed < this.previousTime || paused && !this.paused) {
			this.silence()
		}
		this.previousTime = s.elapsed
		this.paused = paused
		this.descent = downhill
		const c = this.context, b = this.bus
		if (!b || !c) return
		if (paused || blocked() || c.state !== 'running') {
			// Per-world mute suspends the guarded context without a pause
			// event. Clear queued contacts while its clock is stopped too.
			if (!this.restarting || this.lastHit >= 0) this.silence()
			return
		}
		const t = c.currentTime
		if (t - this.lastUpdate < .018) return
		this.lastUpdate = t
		if (this.restarting) {
			this.previousSpeed = s.speed
			this.previousBrake = s.friction
			this.previousCurrent = s.chargeKW
			this.restarting = false
		}
		const cabin = unit(inside), close = unit(focus), moving = unit(servo)
		const rolling = unit(s.speed / 28), airflow = unit(s.speed / 45)
		const work = Math.sqrt(unit(Math.abs(s.torque) / CAR.peakNm))
		const generating = s.torque < 0
		const charging = unit(s.chargeKW / CAR.dcMaxKW)
		const layers=brakeLayers(s)
		const outside = (1 - .55 * cabin) * (1 - .72 * close) * (1 - .57 * disc)
		b.master.gain.setTargetAtTime(.57, t, .055)
		b.cabin.frequency.setTargetAtTime(7400 - 6060 * cabin, t, .13)
		this.bank.bed('road', (.88 * rolling + .17 * airflow) * outside, .79 + .32 * rolling, 5600 + 6200 * airflow - 4200 * cabin)
		b.pad(1320 + rolling * 585, (downhill ? .35 : .18) * (1 + .56 * disc) * layers.pads, t)

		// Mechanical and electrical orders follow the true shaft rpm even
		// when the cutaway slows the displayed rotation to avoid aliasing.
		const shaft = s.rpm / 60
		const level = work * (1 + 1.05 * close) * (1 - .3 * cabin)
		b.rotor(shaft, (.047 + .028 * close) * work, t)
		b.stator(s.frequency, (generating ? .049 : .038) * level, t)
		const returning = downhill ? layers.generator * .054 * (1 - .58 * disc) : 0
		b.second(s.frequency * 2, (generating ? .011 : .017) * level + returning, t)
		b.mesh1(shaft * FIRST.small, .005 * level, t)
		b.mesh2(shaft * FIRST.small / FIRST.large * FINAL.small, .009 * level, t)

		const fan = unit(.68 * s.cooling + .53 * charging)
		b.fan(276 + 362 * fan, .18 * fan, t)
		// Contact at the start of panel travel, never a swell of noise for
		// every animation. Use hysteresis around the end of a movement.
		if (moving > .16 && !this.sliding) {
			this.sliding = true
			if (t - this.lastHit > .28) this.hit('panel')
		} else if (moving < .02) this.sliding = false

		// The final low-speed contact is a friction transient. It only
		// fires on a forward crossing, never on a paused inspection frame.
		if (downhill && this.previousSpeed > .96 && s.speed <= .96 && s.frictionKW > 0) {
			this.bank.play('hatch', .86 * Math.sqrt(unit(s.friction)), .71)
		} else if (s.friction > .12 && this.previousBrake <= .12 && s.speed > 1) {
			// Pad take-up is shorter and softer than opening a body panel.
			// Current accepted by the pack contributes no friction sound.
			if (downhill) this.bank.play('panel', .8 * layers.pads, .71 + .2 * rolling)
			else this.hit('panel')
		} else if (s.charging !== (this.previousCurrent > 0)) this.hit(s.charging ? 'plug' : 'release')
		this.previousSpeed = s.speed
		this.previousBrake = s.friction
		this.previousCurrent = s.chargeKW
	}
}

export function useCarSound() {
	const [sound] = useState(() => new CarSound())
	useEffect(() => sound.connect(), [sound])
	return sound
}
