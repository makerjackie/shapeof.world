import { describe, expect, it } from 'vitest'
import { advanceCrankAngle, ignitionAdvance, sparkIntensity, wrapDegrees } from './model'
import { createMotorAir, HOLD, MOTOR_LEVEL, motorLevel, MotorBuffer, motorWindow } from './motor-audio-buffer'
import { CrankEvents, MOTOR_RATE, meshPulsePhase, panelContacts, MotorVoice, type MotorFrame } from './motor-audio-voice'
import { VEHICLE_SPEC as S } from './vehicle-spec'

const state = (patch: Partial<MotorFrame> = {}): MotorFrame => ({
	angle: 0,
	rpm: 2400,
	slowdown: 40,
	throttle: 0.3,
	distance: 1,
	view: 'engine',
	explode: 0,
	parts: 0,
	gear: 'N',
	shift: 'steady',
	clutch: 1,
	primary: 0,
	secondary: 0,
	speedKmh: 0,
	steerAngle: 0,
	pressureBar: 0,
	padContact: 0,
	frontRoad: 0,
	rearRoad: 0,
	...patch,
})

describe('crank-synchronous mechanical sound', () => {
	it('does not pump air on alternating intake and exhaust strokes in slow motion', () => {
		const window = (angle: number, rpm: number) => {
			const samples = new Float32Array(800)
			const voice = new MotorVoice()
			voice.render(state({ view: 'single', rpm, angle, slowdown: 400 }), 1 / 30, samples, new Float32Array(800))
			return samples.reduce((power, x) => power + x * x, 0)
		}
		expect(window(90, 0)).toBe(0)
		expect(window(450, 2400)).toBeCloseTo(window(90, 2400), 7)
	})

	it('keeps the ×40 firing sequence without a low rubber thump on every spark', () => {
		const f = state(), voice = new MotorVoice()
		const block = new Float32Array(MOTOR_RATE / 60), other = new Float32Array(block.length)
		const a = 1 - Math.exp(-2 * Math.PI * 120 / MOTOR_RATE)
		let low = 0, power = 0, bass = 0
		for (let i = 0; i < 180; i++) {
			f.angle = advanceCrankAngle(f.angle, 1 / 60, f.rpm, f.slowdown)
			voice.render({ ...f }, 1 / 60, block, other)
			for (const x of block) {
				low += a * (x - low)
				bass += low * low
				power += x * x
			}
		}
		expect(power).toBeGreaterThan(1)
		expect(bass / power).toBeLessThan(.35)
	})

	it('does not turn overlapping exhausts into a single continuous 80 Hz pipe tone', () => {
		const f = state({ slowdown: 1 }), voice = new MotorVoice()
		const block = new Float32Array(MOTOR_RATE / 60), other = new Float32Array(block.length)
		let sin = 0, cos = 0, total = 0
		for (let i = 0; i < 72; i++) {
			f.angle = advanceCrankAngle(f.angle, 1 / 60, f.rpm, 1)
			voice.render({ ...f }, 1 / 60, block, other)
			if (i < 12) continue
			for (let j = 0; j < block.length; j++) {
				const phase = (2 * Math.PI * 80 * (i * block.length + j)) / MOTOR_RATE
				sin += block[j] * Math.sin(phase)
				cos += block[j] * Math.cos(phase)
				total += block[j] ** 2
			}
		}
		const share = (2 * (sin ** 2 + cos ** 2)) / (MOTOR_RATE * total)
		expect(share).toBeGreaterThan(.1)
		expect(share).toBeLessThan(.83)
	})

	it('motors the engine without replaying a spark, combustion or a delayed valve event on the descent', () => {
		const clock = new CrankEvents()
		const f = state({ view: 'overrun', rpm: 1800, slowdown: 1, angle: 0, overrunDegrees: 0, throttle: 0 })
		expect(clock.between(f, 1 / 30)).toEqual([])
		const pulses = clock.between({ ...f, angle: 540, overrunDegrees: 540 }, .05)
		expect(pulses.some(e => e.kind === 'seat')).toBe(true)
		expect(pulses.every(e => e.kind !== 'fire' && e.kind !== 'spark')).toBe(true)
		expect(clock.between({ ...f, angle: 540, overrunDegrees: 540 }, .05)).toEqual([])
		expect(clock.between({ ...f, rpm: 0 }, .05)).toEqual([])
		const resumed = new CrankEvents()
		expect(resumed.between({ ...f, angle: 540, overrunDegrees: 1980 }, .05)).toEqual([])
		const buffer = new MotorBuffer()
		expect(buffer.prepare(f, 1200).repeat).toBe(false)
		expect(buffer.prepare({ ...f, rpm: 0 }, 1200).repeat).toBe(false)
	})
	it('fires 1, 3, 4, 2 every 0.5 s at 2400 rpm slowed ×40, even through wraps', () => {
		const clock = new CrankEvents(),
			f = state(),
			dt = 1 / 24
		const advance = ignitionAdvance(f.rpm)
		const start = 720 - advance - 32
		const sparks = []
		f.angle = start
		for (let i = 0; i < 96; i++) {
			f.angle = advanceCrankAngle(f.angle, dt, f.rpm, f.slowdown)
			for (const e of clock.between(f, dt)) {
				if (e.kind === 'spark') sparks.push({ n: e.cylinder, t: (i + e.at) * dt })
			}
		}
		expect(sparks.map((s) => s.n)).toEqual([1, 3, 4, 2, 1, 3, 4, 2])
		sparks.forEach((s, i) => expect(s.t).toBeCloseTo(32 / 360 + i * 0.5, 9))
	})

	it('catches sub-frame sparks at 30 fps and >3 entire cycles per frame', () => {
		const clock = new CrankEvents(),
			f = state({ rpm: 3000, slowdown: 10 })
		let count = 0
		for (let i = 0; i < 30; i++) {
			f.angle = advanceCrankAngle(f.angle, 1 / 30, f.rpm, f.slowdown)
			expect(sparkIntensity(f.angle, f.rpm)).toBe(0)
			count += clock.between(f, 1 / 30).filter((e) => e.kind === 'spark').length
		}
		expect(count).toBe(10)
		const pass = state({ angle: wrapDegrees(6500 * 0.06 * 6), rpm: 6500, slowdown: 1 })
		const sparks = new CrankEvents().between(pass, 0.06).filter((e) => e.kind === 'spark')
		expect(sparks).toHaveLength(13)
		expect(sparks.every((s, i) => i === 0 || s.at > sparks[i - 1].at)).toBe(true)
	})

	it('cannot refire one cylinder by moving ignition advance across its TDC', () => {
		const c = new CrankEvents()
		const f = state({ angle: 689, rpm: 4000, slowdown: 400 })
		const sparkCount = () => c.between(f, 1 / 30).filter((e) => e.kind === 'spark').length
		expect(sparkCount()).toBe(1)
		f.rpm = 800
		f.angle += 0.4
		expect(sparkCount()).toBe(0)
		f.rpm = 4000
		f.angle += 2
		expect(sparkCount()).toBe(0)
		expect(c.between(f, 0)).toEqual([])
	})

	it('allows an immediate replay of the same pre-ignition passage after a seek', () => {
		const c = new CrankEvents()
		const f = state({ angle: 708, rpm: 1200, slowdown: 80 })
		for (let i = 0; i < 2; i++) {
			const sparks = c.between(f, 1 / 30).filter((e) => e.kind === 'spark')
			expect(sparks.map((e) => e.cylinder)).toEqual([1])
		}
	})

	it('keeps the same signed number of tooth contacts on each side of the primary mesh', () => {
		const { driver, driven } = S.transmission.constantMesh
		const a = 9.8 * Math.PI
		expect(meshPulsePhase(a, driver)).toBeCloseTo(-meshPulsePhase((-a * driver) / driven, driven), 10)
	})

	it('fires each recorded clip once at panel travel with no contact on a change of view', () => {
		const a = state({ view: 'body', explode: .3 })
		const b = { ...a, explode: .43 }
		expect(panelContacts(b, a).map(x => x.kind)).toEqual(['clip', 'latch'])
		expect(panelContacts(b, b)).toEqual([])
		expect(panelContacts(b, { ...a, view: 'brake' })).toEqual([])
	})

	it('distinguishes shift, caliper, suspension and shell contacts from steady motion', () => {
		const after = (p: MotorFrame, changes: Partial<MotorFrame>) => {
			const v = new MotorVoice()
			const l = new Float32Array(MOTOR_RATE / 30),
				r = new Float32Array(l.length)
			v.render({ ...p, angle: 90 }, 1 / 30, l, r)
			v.render({ ...p, ...changes, angle: 102 }, 1 / 30, l, r)
			return l.reduce((sum, x) => sum + x * x, 0)
		}
		const cases: [MotorFrame, Partial<MotorFrame>][] = [
			[state({ view: 'overrun', speedKmh: 72 }), { pressureBar: 60, padContact: 1 }],
			[state({ view: 'gearbox' }), { shift: 'engage-clutch', gear: 1 }],
			[state({ view: 'brake', pressureBar: 68 }), { padContact: 1 }],
			[state({ view: 'bump' }), { frontRoad: 0.02 }],
			[state({ view: 'body', explode: 0.38 }), { explode: 0.42 }],
		]
		for (const [p, change] of cases) {
			expect(after(p, change)).toBeGreaterThan(after(p, {}) + 0.1)
		}
	})

	it.each([
		[800, 1],
		[6500, 1],
		[2400, 40],
	])('renders finite, bounded stereo at %i rpm / %i', (rpm, slowdown) => {
		const f = state({ rpm, slowdown, angle: 650 }),
			v = new MotorVoice()
		const l = new Float32Array(MOTOR_RATE / 30),
			r = new Float32Array(l.length)
		let peak = 0,
			energy = 0,
			side = 0
		for (let i = 0; i < 30; i++) {
			f.angle = advanceCrankAngle(f.angle, 1 / 30, f.rpm, f.slowdown)
			v.render({ ...f }, 1 / 30, l, r)
			for (let j = 0; j < l.length; j++) {
				peak = Math.max(peak, Math.abs(l[j]), Math.abs(r[j]))
				energy += l[j] ** 2
				side += (r[j] - l[j]) ** 2
			}
		}
		expect(peak).toBeLessThan(0.87)
		expect(Math.sqrt(energy / MOTOR_RATE)).toBeGreaterThan(0.008)
		expect(side).toBeGreaterThan(0.001)
	})
})

describe('audio scheduling while the graphics thread stalls', () => {
	it('covers 140 ms stalls and drains excess lead without replaying wall time', () => {
		let now = 1,
			cursor = 0,
			overlap = 0
		for (const step of [0.016, 0.018, 0.04, 0.018, 0.14, 0.016, 0.04, 0.054, 0.141, 0.02, 0.018, 0.02, 0.01]) {
			now += step
			const { start, prefix, seconds } = motorWindow(now, cursor, Math.min(0.06, step), overlap)
			expect(start - prefix / MOTOR_RATE).toBeGreaterThanOrEqual(now + 0.006)
			if (cursor) expect(start - cursor).toBeLessThan(HOLD)
			expect(seconds).toBeGreaterThan(0)
			expect(seconds).toBeLessThanOrEqual(0.06)
			cursor = start + seconds
			expect(cursor).toBeLessThanOrEqual(now + 0.0761)
			overlap = 72
		}
	})

	it('preserves the displayed firing rate while recovering from a stalled frame', () => {
		const initial = motorWindow(1, 0.91, 0.06, 72)
		const dt = 1 / 60,
			hz = 3200 / 30
		let cursor = initial.start + initial.seconds
		for (let i = 1; i <= 120; i++) {
			const packet = motorWindow(1 + dt * i, cursor, dt, 72)
			expect(Math.abs((hz * dt) / packet.seconds - hz)).toBeLessThan(0.4)
			cursor = packet.start + packet.seconds
		}
		expect(cursor - 3).toBeLessThan(initial.start + initial.seconds - 1)
	})

	it('fills overdue idle frames from complete firing intervals and preserves the PCM overlap', () => {
		const b = new MotorBuffer(),
			f = state({ rpm: 800, slowdown: 1 })
		let prefix = 0,
			prev = new Float32Array(0)
		const count = 400
		for (let i = 0; i < 10; i++) {
			const { loop, repeat, bridge } = b.prepare(f, count)
			const l = new Float32Array(prefix + count + bridge + loop),
				r = new Float32Array(l.length)
			for (let j = 0; j < count; j++) l[prefix + j] = 0.2 * Math.sin(((i * count + j) * Math.PI) / 450)
			const overlap = b.finish(l, r, prefix, count, repeat, 0)
			expect(l.slice(0, prefix)).toEqual(prev)
			if (i === 9) {
				expect(repeat).toBe(true)
				expect(loop).toBe(3600)
				expect(l[prefix + count]).toBeCloseTo(l[l.length - 1], 6)
				expect(l[prefix + count + 120]).toBeCloseTo(0.2 * Math.sin((520 * Math.PI) / 450), 6)
			}
			prev = l.slice(prefix + count - overlap, prefix + count)
			prefix = overlap
		}
	})

	it('keeps full-speed reassembly latches out of the idle loop', () => {
		const b = new MotorBuffer(),
			f = state({ view: 'body', rpm: 800, slowdown: 1, explode: 0.44 })
		expect(b.prepare(f, 1200).repeat).toBe(true)
		expect(b.prepare({ ...f, explode: 0.39 }, 1200).repeat).toBe(false)
		expect(b.prepare({ ...f, explode: 0.39 }, 400).repeat).toBe(false)
	})

	it('bridges 900 ms with quiet air, cancels it on recovery and stops it on pause', () => {
		const noise = [new Float32Array(MOTOR_RATE), new Float32Array(MOTOR_RATE)]
		const events: { value: number; time: number; tau: number }[] = []
		let starts = 0,
			stop = 0
		const gain = {
			value: 0,
			cancelScheduledValues(time: number) {
				while (events.length && events[events.length - 1].time >= time) events.pop()
			},
			setTargetAtTime(value: number, time: number, tau: number) {
				events.push({ value, time, tau })
			},
			setValueAtTime(value: number, time: number) {
				events.push({ value, time, tau: 0 })
			},
		}
		const level = (at: number) => {
			let v = 0
			for (let i = 0; i < events.length && events[i].time <= at; i++) {
				const { value, time, tau } = events[i]
				const dt = Math.min(at, events[i + 1]?.time ?? at) - time
				v = tau ? value + (v - value) * Math.exp(-dt / tau) : value
			}
			return v
		}
		const ctx = {
			createBuffer: () => ({ getChannelData: (ch: number) => noise[ch] }),
			createGain: () => ({ gain, connect() {} }),
			createBufferSource: () => ({ connect() {}, start: () => starts++, stop: (t: number) => (stop = t) }),
		} as unknown as AudioContext
		const bed = createMotorAir(ctx, {} as AudioNode)
		bed.cue(1, 1.016, 0.4)
		bed.cue(1.013, 1.032, 0)
		expect(level(1.18)).toBe(0)
		for (const age of [0.26, 0.65, 0.9]) {
			const volume = MOTOR_LEVEL * level(1.032 + age)
			const signal = noise[0].subarray(MOTOR_RATE * age, MOTOR_RATE * (age + 0.05))
			const rms = volume * Math.sqrt(signal.reduce((sum, x) => sum + x * x, 0) / signal.length)
			expect(rms).toBeGreaterThan(0.0002)
			expect(rms).toBeLessThan(0.0015)
		}
		expect(level(2.3)).toBeLessThan(0.000001)
		bed.cue(1.932, 1.96, 0.4)
		expect(level(1.96)).toBeLessThan(0.00001)
		expect(starts).toBe(1)
		expect(level(2.3)).toBeGreaterThan(0)
		bed.stop(2.3)
		expect(stop).toBe(2.3)
		expect(level(2.3)).toBe(0)
	})

	it('keeps running cylinders below isolated contacts without pushing slow motion to full gain', () => {
		const trim = (rpm: number, slowdown = 1) => motorLevel(state({ view: 'engine', rpm, slowdown }))
		expect(trim(0)).toBe(MOTOR_LEVEL)
		expect(trim(2400)).toBeLessThan(trim(0) / 4)
		expect(trim(6500)).toBeLessThanOrEqual(trim(2400))
		expect(trim(2400, 40)).toBeLessThan(.6)
		expect(trim(2400, 40)).toBeGreaterThan(trim(2400))
	})

	it('leaves resampling headroom without reducing quiet events by a full decibel', () => {
		expect(0.954895 * MOTOR_LEVEL).toBeLessThan(0.91)
		expect(MOTOR_LEVEL).toBeGreaterThan(0.9)
	})

	it('discards a stale selector rebound but preserves the next live gear contact', () => {
		const v = new MotorVoice()
		const l = new Float32Array(MOTOR_RATE / 50),
			r = new Float32Array(l.length)
		const f = state({ view: 'gearbox', angle: 100, rpm: 1200, slowdown: 80 })
		const engaged = { ...f, gear: 1, shift: 'engage-clutch', angle: 101.8 } as const
		v.render(f, 0.02, l, r)
		v.render(engaged, 0.02, l, r)
		const fresh = v.afterGap()
		fresh.render({ ...engaged, angle: 103.6 }, 0.02, l, r)
		expect(l.reduce((peak, x) => Math.max(peak, Math.abs(x)), 0)).toBeLessThan(0.02)
		fresh.render({ ...engaged, shift: 'return-neutral', angle: 105.4 }, 0.02, l, r)
		expect(l.reduce((peak, x) => Math.max(peak, Math.abs(x)), 0)).toBeGreaterThan(0.1)
	})

	it('never repeats an isolated spark, latch, shift or brake contact in a held slow frame', () => {
		for (const view of ['single', 'body', 'gearbox', 'brake'] as const) {
			const b = new MotorBuffer(),
				f = state({ view, rpm: 6500, slowdown: 10 })
			const { loop, repeat, bridge } = b.prepare(f, 1200)
			const l = new Float32Array(1200 + bridge + loop),
				r = new Float32Array(l.length)
			l[1199] = 0.83
			b.finish(l, r, 0, 1200, repeat, 0)
			expect(repeat).toBe(false)
			expect(l.subarray(1200 + bridge).every((sample) => sample === 0)).toBe(true)
		}
	})
})
