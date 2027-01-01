import { useEffect, useState } from 'react'
import { haptic } from '~/lib/app-bridge'
import { SoundBank } from '~/lib/sound-bank'
import { recordings } from './recordings'
import { getSiteBgmController } from '~/lib/site-bgm'
import { isWorldAudioMuted, isWorldPaused, subscribeWorldPlayback } from '~/lib/world-playback'
import { caliperTravel } from './brake-model'
import { createMotorAir, DECAY, HOLD, motorLevel, MotorBuffer, motorWindow, RELEASE } from './motor-audio-buffer'
import { MOTOR_RATE, MotorVoice, meshPulsePhase, panelContacts, type MotorFrame } from './motor-audio-voice'
import type { SceneProps } from './Scene'
import { VEHICLE_SPEC as S } from './vehicle-spec'

type Source = Pick<
	SceneProps,
	| 'place'
	| 'descent'
	| 'selected'
	| 'cutaway'
	| 'engineView'
	| 'captureMode'
	| 'pausedRef'
	| 'rpm'
	| 'slowdown'
	| 'angleRef'
	| 'mechanisms'
	| 'transmissionRef'
	| 'explode'
	| 'partsExplode'
> & {
	throttle?: number
}

/** Snapshot refs only after Scene has stepped the mechanisms for this frame. */
export function motorFrame(p: Source, distance?: number): MotorFrame {
	const t = p.transmissionRef.current
	const m = p.mechanisms
	const steer = m.steeringRef.current
	const brake = m.brakeRef.current
	const suspension = m.suspensionRef.current
	const gearbox = S.transmission
	const pair = t.gear === 4 || t.gear === 'N' ? undefined : gearbox.gears[t.gear]
	const engine = p.selected === 'powertrain'
	const single = engine && p.engineView === 'section' && p.cutaway !== 'bank'
	const shaft = p.place === 'shaft' || !!p.descent
	const axle = p.selected === 'steering'
	const tyre = axle && p.place !== 'diff'
	const stopping = p.selected === 'brakes'
	const bump = p.selected === 'chassis'
	const rpmRange = (p.rpm - S.engine.idleRpm) / (S.engine.redlineRpm - S.engine.idleRpm)
	return {
		view: p.descent ? 'overrun' : engine
			? single
				? 'single'
				: 'engine'
			: tyre
				? 'wheel'
				: axle
					? 'axle'
					: shaft
						? 'shaft'
						: stopping
							? 'brake'
							: bump
								? 'bump'
								: p.selected === 'drivetrain'
									? 'gearbox'
									: p.selected
										? 'panel'
										: 'body',
		angle: p.angleRef.current,
		rpm: p.descent?.frame.ice.rpm ?? p.rpm,
		overrunDegrees: p.descent?.pose.angle,
		slowdown: p.slowdown,
		distance: distance ?? (single ? 0.45 : engine ? 1.5 : p.selected ? 2.4 : 6),
		throttle: p.descent ? 0 : Math.min(1, Math.max(0, p.throttle ?? rpmRange)),
		explode: p.explode,
		parts: p.partsExplode,
		gear: t.gear,
		shift: t.shiftPhase,
		clutch: t.clutchEngagement,
		primary: tyre
			? steer.wheelAngles.rearRight / (2 * Math.PI)
			: shaft || axle
				? meshPulsePhase(steer.drivePinionAngle, gearbox.finalDrive.driver)
				: meshPulsePhase(t.inputAngle, gearbox.constantMesh.driver),
		secondary: tyre
			? steer.wheelAngles.rearLeft / (2 * Math.PI)
			: axle
				? meshPulsePhase(steer.planetSpinAngle, gearbox.differential.planetTeeth)
				: shaft
					? 0
					: meshPulsePhase(t.layshaftAngle, pair?.driver ?? 0),
		speedKmh: axle
			? steer.speedKmh
			: stopping
				? brake.speedKmh
				: bump
					? suspension.active
						? suspension.parameters.speedKmh
						: 0
					: t.speedKmh,
		steerAngle: steer.wheelAngle,
		pressureBar: brake.pressureBar,
		padContact: caliperTravel(brake).engagement,
		frontRoad: suspension.front.road,
		rearRoad: suspension.rear.road,
	}
}

function blocked() {
	return document.hidden || isWorldPaused() || isWorldAudioMuted() || getSiteBgmController().isMuted()
}

type Packet = { node: AudioBufferSourceNode; fade: GainNode; end: number }

class MotorAudio {
	private bank = new SoundBank({ gear: recordings.gear, clip: recordings.clip, latch: recordings.latch }, {}, 2)
	private lastParts?: MotorFrame
	private context?: AudioContext
	private level?: GainNode
	private air?: ReturnType<typeof createMotorAir>
	private voice?: MotorVoice
	private cursor = 0
	private remainder = 0
	private overlap = 0
	private history?: MotorBuffer
	private previous?: Packet
	private release?: ReturnType<typeof setTimeout>
	private active = new Set<Packet>()
	private focused = true
	private inPage = true
	private touched = false
	private sleeping = false
	private overrun = false

	/** A shared link, script or readiness callback cannot unlock the audio. */
	gesture = (e: Event) => {
		if (!e.isTrusted) return
		this.touched = true
		// A click on the mute switch itself is handled by the site subscription.
		if (e.target instanceof Element && e.target.closest('[data-bgm-muted]')) return
		this.sync()
	}

	sync = () => {
		if (!this.touched || typeof AudioContext === 'undefined') return
		if (!this.inPage || !this.focused || blocked()) {
			this.sleep()
			return
		}
		clearTimeout(this.release)
		try {
			if (!this.context) {
				const c = (this.context = new AudioContext({ latencyHint: 'interactive' }))
				this.level = c.createGain()
				this.level.gain.value = 0
				this.level.connect(c.destination)
				this.air = createMotorAir(c, this.level)
			}
			this.bank.open(this.context)
			// Always forward explicit resumes, even while a suspend is in flight.
			if (this.sleeping || this.context.state !== 'running') {
				this.sleeping = false
				void this.context.resume().catch(() => {})
			}
		} catch {
			this.close()
		}
	}

	private reset(sleep: boolean, cut = false) {
		this.bank.stop()
		const c = this.context
		if (!c || !this.level) return
		const now = c.currentTime
		const gain = this.level.gain
		gain.cancelScheduledValues(now)
		const immediate = cut || document.hidden || isWorldPaused() || c.state !== 'running'
		if (immediate) gain.setValueAtTime(0, now)
		else gain.setTargetAtTime(0, now, 0.002)
		const stop = immediate ? now : now + 0.014
		this.air?.stop(stop)
		for (const { node } of this.active) node.stop(stop)
		this.active.clear()
		this.cursor = this.remainder = this.overlap = 0
		this.previous = undefined
		this.history = undefined
		this.voice = undefined
		if (sleep && !this.sleeping) {
			this.sleeping = true
			const suspend = () => {
				void c.suspend().catch(() => {})
			}
			if (immediate) suspend()
			else this.release = setTimeout(suspend, 18)
		}
	}
	sleep = () => {
		if (!this.sleeping) this.reset(true)
	}
	blur = () => {
		this.focused = false
		this.sleep()
	}
	focus = () => {
		this.focused = true
		this.sync()
	}
	hide = () => {
		this.inPage = false
		this.sleep()
	}
	show = () => {
		this.inPage = true
		this.sync()
	}

	close() {
		this.bank.close()
		clearTimeout(this.release)
		this.reset(false)
		this.touched = this.sleeping = false
		this.inPage = this.focused = true
		this.level?.disconnect()
		void this.context?.close().catch(() => {})
		this.context = this.level = this.air = undefined
	}

	frame(p: Source, dt: number, distance?: number) {
		// Haptics follow the actual fastener travel even with sound switched off.
		const f = motorFrame(p, distance)
		const prev = this.lastParts
		this.lastParts = p.captureMode || p.pausedRef.current || !this.inPage || !this.focused ? undefined : f
		if (prev && this.lastParts && dt > 0 && dt <= .1) {
			// A slow frame can cross several fasteners. Keep the strongest contact.
			const [hit] = panelContacts(f, prev).sort((a, b) => b.level - a.level)
			if (hit) {
				const { kind, level } = hit
				haptic(kind === 'clip' || kind === 'notch' ? 'tick' : 'tap', level)
				const key = kind === 'clip' || kind === 'latch' ? kind : 'gear'
				if (!this.sleeping && !blocked()) this.bank.play(key, .59 + .28 * level, kind === 'notch' ? 1.14 : 1)
			}
		}
		const c = this.context
		if (!c || c.state !== 'running' || this.sleeping) return
		if (!!p.descent !== this.overrun) {
			// A firing buffer or pressure pulse never crosses a change of rig.
			this.overrun = !!p.descent
			this.reset(false, true)
		}
		if (p.captureMode || p.pausedRef.current || !this.inPage || !this.focused || blocked()) {
			if (this.voice) this.reset(false)
			return
		}
		if (!(dt > 0 && dt <= 0.1)) return

		const now = c.currentTime
		const { start, prefix, seconds } = motorWindow(now, this.cursor, dt, this.overlap)
		const samples = seconds * MOTOR_RATE + this.remainder
		const count = Math.floor(samples)
		this.remainder = samples - count
		if (!count) return
		if (!this.voice || !this.history) {
			this.voice = new MotorVoice()
			this.history = new MotorBuffer()
			this.level!.gain.setTargetAtTime(motorLevel(f), now, 0.003)
		} else if (start >= this.cursor + RELEASE) {
			this.voice = this.voice.afterGap()
			this.history = new MotorBuffer()
		}

		this.level!.gain.setTargetAtTime(motorLevel(f), start, .035)
		const { loop, repeat, bridge } = this.history.prepare(f, count)
		const buffer = c.createBuffer(2, prefix + count + bridge + loop, MOTOR_RATE)
		const l = buffer.getChannelData(0),
			r = buffer.getChannelData(1)
		this.voice.render(f, dt, l.subarray(prefix, prefix + count), r.subarray(prefix, prefix + count), true)
		this.overlap = this.history.finish(l, r, prefix, count, repeat, this.voice.ambient)
		const at = start - prefix / MOTOR_RATE
		const cross = prefix ? prefix / MOTOR_RATE : Math.min(0.007, count / (2 * MOTOR_RATE))
		const end = (this.cursor = start + count / MOTOR_RATE)
		this.air!.cue(at, end, this.voice.ambient)

		// Audio-thread envelopes cover GPU stalls without replaying missed wall
		// time. On a normal frame both packets contain the same 3 ms of PCM.
		const prior = this.previous
		if (prior && at < prior.end + RELEASE) {
			const gain = prior.fade.gain
			const late = Math.max(0, at - prior.end - HOLD)
			gain.cancelScheduledValues(at)
			gain.setValueAtTime(Math.exp(-late / DECAY), at)
			gain.linearRampToValueAtTime(0, at + cross)
			prior.node.stop(at + cross + 0.001)
		}

		const node = c.createBufferSource(),
			fade = c.createGain()
		node.buffer = buffer
		node.loop = true
		node.loopStart = (prefix + count + bridge) / MOTOR_RATE
		node.loopEnd = buffer.duration
		fade.gain.setValueAtTime(0, at)
		fade.gain.linearRampToValueAtTime(1, at + cross)
		fade.gain.setTargetAtTime(0, end + HOLD, DECAY)
		node.connect(fade).connect(this.level!)
		const packet = { node, fade, end }
		this.previous = packet
		this.active.add(packet)
		node.onended = () => {
			node.disconnect()
			fade.disconnect()
			this.active.delete(packet)
			if (this.previous === packet) this.previous = undefined
		}
		node.start(at)
		node.stop(end + RELEASE)
	}
}

export function useMotorAudio() {
	const [audio] = useState(() => new MotorAudio())
	useEffect(() => {
		const offMute = getSiteBgmController().subscribe(audio.sync)
		const offPause = subscribeWorldPlayback({ onPause: audio.sleep, onResume: audio.sync })
		const gestures = ['pointerdown', 'pointerup', 'keydown', 'click'] as const
		for (const e of gestures) window.addEventListener(e, audio.gesture, true)
		document.addEventListener('visibilitychange', audio.sync)
		window.addEventListener('pagehide', audio.hide)
		window.addEventListener('pageshow', audio.show)
		window.addEventListener('blur', audio.blur)
		window.addEventListener('focus', audio.focus)
		return () => {
			offMute()
			offPause()
			for (const e of gestures) window.removeEventListener(e, audio.gesture, true)
			document.removeEventListener('visibilitychange', audio.sync)
			window.removeEventListener('pagehide', audio.hide)
			window.removeEventListener('pageshow', audio.show)
			window.removeEventListener('blur', audio.blur)
			window.removeEventListener('focus', audio.focus)
			audio.close()
		}
	}, [audio])
	return audio
}
