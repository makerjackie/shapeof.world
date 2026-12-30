import { useEffect, useState } from 'react'
import { haptic } from '~/lib/app-bridge'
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

// One bed of uncorrelated, looped stereo noise, filtered independently for
// tyres, bodywork, wind, refrigerant fan, pad contact and movement of panels.
function graph(c: AudioContext) {
	function filter(type: BiquadFilterType, hz: number, q: number) {
		const b = c.createBiquadFilter()
		b.type = type
		b.frequency.value = hz
		b.Q.value = q
		return b
	}
	const continuous:AudioParam[] = []
	const contacts=new Set<AudioBufferSourceNode>()
	function gain(loop=true) {
		const g = c.createGain()
		g.gain.value = 0
		if(loop) continuous.push(g.gain)
		return g
	}

	const master = gain(), cabin = filter('lowpass', 7500, .64)
	cabin.connect(filter('highpass', 40, .64)).connect(master).connect(c.destination)
	const buffer = c.createBuffer(2, 3 * c.sampleRate, c.sampleRate)
	const seam = Math.floor(.03 * c.sampleRate)
	for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
		const x = buffer.getChannelData(ch)
		for (let i = 0; i < x.length; i++) x[i] = 2 * Math.random() - 1
		for (let i = 0; i < seam; i++) x[i] += (x[x.length - seam + i] - x[i]) * (1 - i / seam)
	}
	const field = c.createBufferSource()
	field.buffer = buffer
	field.loop = true
	field.loopEnd = (buffer.length - seam) / c.sampleRate
	field.start()

	function band(q: number, lag = .09) {
		const resonance = filter('bandpass', 220, q), level = gain()
		field.connect(resonance).connect(level).connect(cabin)
		return (hz: number, volume: number, t: number) => {
			resonance.frequency.setTargetAtTime(hz, t, lag)
			level.gain.setTargetAtTime(volume, t, lag)
		}
	}
	function tone(lag = .044) {
		const voice = c.createOscillator(), level = gain()
		voice.type = 'sine'
		voice.connect(level).connect(cabin)
		voice.start()
		return (hz: number, volume: number, t: number) => {
			// Fade high gear whine before clipping the pitch, especially on phones.
			voice.frequency.setTargetAtTime(Math.max(20, Math.min(5100, hz)), t, lag)
			const envelope = unit((hz - 15) / 32) * unit((5000 - hz) / 2900)
			level.gain.setTargetAtTime(volume * envelope, t, lag)
		}
	}

	// A short, damped contact transient. Each second impact has its own
	// resonant path, as when a latch first hits metal and seats in rubber.
	function tap(hz: number, strength: number, duration: number, delay: number, q: number) {
		const src = c.createBufferSource(), f = filter('bandpass', hz, q), env = gain(false)
		src.buffer = buffer
		const t = c.currentTime + delay
		f.frequency.setValueAtTime(hz, t)
		f.frequency.exponentialRampToValueAtTime(hz * .54, t + duration)
		env.gain.setValueAtTime(.0001, t)
		env.gain.linearRampToValueAtTime(strength, t + .003)
		env.gain.exponentialRampToValueAtTime(.0001, t + duration)
		src.connect(f).connect(env).connect(cabin)
		contacts.add(src)
		src.onended = () => { contacts.delete(src); src.disconnect(); f.disconnect(); env.disconnect() }
		src.start(t, Math.random() * 2.4)
		src.stop(t + duration + .01)
	}

	return {
		master, cabin, tap,
		silence() {
			// An audio suspension freezes the context clock, including future
			// impacts. Clear them here so they cannot ring after a seek or mute.
			const now=c.currentTime
			for(const gain of continuous) {
				gain.cancelScheduledValues(now)
				gain.setValueAtTime(0,now)
			}
			for(const contact of contacts)contact.stop(now)
			contacts.clear()
		},
		road: band(.56), tyre: band(1.2), wind: band(.53, .17), fan: band(.62, .27), pad: band(1.3),
		servo: band(2.8, .055), actuator: tone(.055), pump: tone(.18),
		rotor: tone(), stator: tone(), second: tone(), mesh1: tone(), mesh2: tone(),
	}
}

function blocked() {
	return document.hidden || isWorldPaused() || isWorldAudioMuted() || getSiteBgmController().isMuted()
}

class CarSound {
	private context?: AudioContext
	private bus?: ReturnType<typeof graph>
	private paused = false
	private lastUpdate = -1
	private lastHit = -1
	private previousBrake = 0
	private previousCurrent = 0
	private previousTime = 0
	private previousSpeed = 0
	private descent = false
	private restarting = true

	silence() {
		this.bus?.silence()
		this.lastUpdate = this.lastHit = -1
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
		switch (kind) {
			case 'tick':
				b.tap(1940, .28, .034, 0, 2.6)
				b.tap(462, .29, .051, .014, 1.6)
				break
			case 'latch':
				b.tap(1490, .34, .075, 0, 2.1)
				b.tap(355, .76, .16, .036, 1.1)
				break
			case 'plug':
				b.tap(295, .84, .18, 0, 1.1)
				b.tap(1670, .5, .085, .064, 2.3)
				b.tap(670, .48, .13, .176, 2.1)
				break
			case 'bag':
				b.tap(1150, .22, .22, 0, .72)
				b.tap(142, 1.32, .29, .063, .83)
				break
			case 'panel':
				b.tap(560, .51, .16, 0, 1.5)
				b.tap(197, .7, .23, .027, 1.2)
				break
			case 'release':
				b.tap(721, .4, .105, 0, 1.6)
				b.tap(2410, .22, .07, .042, 2.1)
		}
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
		const time=downhill?s.elapsed:t
		const gust = .92 + .06 * Math.sin(.88 * time) + .04 * Math.sin(2.9 * time)
		const ripple = 1 + .04 * Math.sin(s.wheelAngle)
		b.master.gain.setTargetAtTime(.57, t, .055)
		b.cabin.frequency.setTargetAtTime(7400 - 6060 * cabin, t, .13)
		b.road(122 + rolling * 95, .49 * rolling * outside * ripple, t)
		b.tyre(710 + rolling * 368, .16 * rolling * outside, t)
		b.wind((415 + airflow * 680) * gust, .19 * airflow ** 1.55 * outside * gust, t)
		b.pad(1320 + rolling * 585, (downhill ? .35 : .18) * (1 + .56 * disc) * layers.pads * ripple, t)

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
		b.pump(83 + 66 * fan, .019 * fan, t)
		b.servo(475 + 910 * moving, .24 * Math.sqrt(moving), t)
		b.actuator(146 + 263 * moving, .022 * Math.sqrt(moving), t)

		// The final low-speed contact is a friction transient. It only
		// fires on a forward crossing, never on a paused inspection frame.
		if (downhill && this.previousSpeed > .96 && s.speed <= .96 && s.frictionKW > 0) {
			b.tap(235, .49 * Math.sqrt(unit(s.friction)), .092, 0, 2.1)
		} else if (s.friction > .12 && this.previousBrake <= .12 && s.speed > 1) {
			// Pad take-up is shorter and softer than opening a body panel.
			// Current accepted by the pack contributes no friction sound.
			if (downhill) b.tap(740 + 380 * rolling, .27 * layers.pads, .067, 0, .86)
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
