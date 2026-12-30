import { ignitionAdvance, wrapDegrees } from './model'
import { VEHICLE_SPEC as S, type CylinderNumber, type Gear } from './vehicle-spec'
import type { ShiftPhase } from './transmission-model'

// Synthesis rate of the AudioBuffers. Web Audio resamples to the output device.
// Resonance, radiation and stereo perspective are illustrative, not measured SPL.
export const MOTOR_RATE = 24000
const TAU = 2 * Math.PI
const E = S.engine
const clamp = (x: number) => Math.max(0, Math.min(1, x))

export type MotorFrame = {
	angle: number
	rpm: number
	slowdown: number
	throttle: number
	view: 'body' | 'panel' | 'engine' | 'single' | 'gearbox' | 'shaft' | 'axle' | 'wheel' | 'brake' | 'bump' | 'overrun'
	/** The variable-speed replay reports actual angular travel through each cut. */
	overrunDegrees?: number
	distance: number
	explode: number
	parts: number
	gear: Gear
	shift: ShiftPhase
	clutch: number
	/** Unwrapped contact phases, in passing teeth or wheel turns, signed for reversals. */
	primary: number
	secondary: number
	speedKmh: number
	steerAngle: number
	pressureBar: number
	padContact: number
	frontRoad: number
	rearRoad: number
}
type PulseName = 'spark' | 'fire' | 'exhaust' | 'seat' | 'mesh' | 'notch' | 'clunk' | 'bump' | 'pad' | 'pedal' | 'latch' | 'clip'
type Pulse = { at: number; kind: PulseName; level: number; cylinder?: CylinderNumber }

/**
 * Intersect the WHOLE angular interval with each event, not just the visible
 * flash at the end of a frame. A single 60 ms frame can cross 13 ignitions.
 * Relative times are in (0, 1]. No elapsed wall time is replayed after a seek.
 */
export class CrankEvents {
	private angle?: number
	private sinceSpark = Infinity
	private advance?: number
	private overrunDegrees?: number

	between(f: MotorFrame, dt: number): Pulse[] {
		// On a resumed or freshly opened downhill replay there is no
		// previous angle. Never synthesize valve events from before the seek.
		const span = f.overrunDegrees !== undefined
			? f.overrunDegrees - (this.overrunDegrees ?? f.overrunDegrees)
			: (6 * f.rpm * dt) / f.slowdown
		this.overrunDegrees = f.overrunDegrees
		if (!Number.isFinite(span) || span <= 0 || span > E.redlineRpm * 0.6 || !Number.isFinite(f.angle)) return []
		// A replay can seek back to before ignition and resume in one render.
		// It starts a new passage; a mere change in advance does not.
		if (this.angle !== undefined && Math.abs(wrapDegrees(f.angle - span - this.angle + 360) - 360) > 0.001) {
			this.sinceSpark = Infinity
			this.advance = undefined
		}
		this.angle = f.angle
		const advance = ignitionAdvance(f.rpm)
		const change = advance - (this.advance ?? advance)
		this.advance = advance
		const events: Pulse[] = []
		const cross = (kind: PulseName, phase: number, level: number, cylinder: CylinderNumber) => {
			const sweep = span + (kind === 'spark' ? change : 0)
			if (sweep <= 0) return
			const end = f.angle - E.firingOffsets[cylinder] - phase
			for (let cycle = Math.floor((end + 1e-8) / 720); end - cycle * 720 < sweep - 1e-8; cycle--) {
				events.push({ kind, at: clamp(1 - (end - cycle * 720) / sweep), level, cylinder })
			}
		}
		for (const c of E.firingOrder) {
			// A close microphone in the section suppresses the other three cylinders.
			const level = (f.view === 'single' && c !== 1 ? 0.1 : 1) * [0, 1, 0.95, 0.98, 0.91][c]
			if (f.view !== 'overrun') {
				cross('spark', -advance, level, c)
				cross('fire', 4, level, c)
			}
			cross('exhaust', E.timing.exhaust.open, f.view === 'overrun' ? level * 0.15 : level, c)
			cross('seat', E.timing.intake.close, level * 0.51, c)
			cross('seat', E.timing.exhaust.close, level * 0.36, c)
		}
		events.sort((a, b) => a.at - b.at)
		// Rapid changes in ignition advance can move the same spark back across
		// the playhead. Its cylinder must not fire twice during a single passage.
		const pulses = events.filter((e) => {
			if (e.kind !== 'spark') return true
			const offset = e.at * span
			if (this.sinceSpark + offset < 90) return false
			this.sinceSpark = -offset
			return true
		})
		this.sinceSpark += span
		return pulses
	}
}

/** Gear whine and the slower individual contacts use the very same tooth count. */
export function meshPulsePhase(radians: number, teeth: number) {
	return (radians * teeth) / TAU
}

function isPanel(e: Pulse) {
	return e.kind === 'latch' || e.kind === 'clip' || e.kind === 'notch' || e.kind === 'clunk'
}

export function panelContacts(f: MotorFrame, p: MotorFrame) {
	const events: Pulse[] = []
	mechanismEvents(events, f, p, 0)
	return events.filter(isPanel)
}

function mechanismEvents(events: Pulse[], f: MotorFrame, p: MotorFrame, dt: number) {
	const hit = (kind: PulseName, level: number, at = 0.5) => events.push({ kind, level, at })
	if (p.view !== f.view) return
	if (f.view === 'gearbox' || f.view === 'shaft' || f.view === 'axle' || f.view === 'overrun') {
		if (f.shift !== p.shift && f.view === 'gearbox') {
			if (f.shift === 'return-neutral') hit('notch', 0.93)
			if (f.shift === 'neutral') hit('clunk', 0.69)
			if (f.shift === 'engage-clutch' && f.gear !== 'N') hit('clunk', 1.12)
		}
		const teeth = (from: number, to: number, level: number) => {
			const count = Math.abs(to - from)
			if (!count || count > 80 * dt) return
			const start = from * Math.sign(to - from)
			for (let n = Math.floor(start) + 1; n <= start + count; n++) {
				// A lone tooth moved by hand should remain audible. At speed the
				// continuous mesh takes over before discrete contacts disappear.
				hit('mesh', level * (f.rpm ? 1 : 2) * (1 - clamp((count / dt - 45) / 35)), (n - start) / count)
			}
		}
		teeth(p.primary, f.primary, 0.33)
		if (f.gear === p.gear) teeth(p.secondary, f.secondary, 0.48)
	}
	if (f.view === 'brake' || f.view === 'overrun') {
		if (p.pressureBar === 0 && f.pressureBar > 0) hit('pedal', 0.89)
		if (p.padContact < 0.9 && f.padContact >= 0.9) hit('pad', 0.48 + 0.4 * clamp(f.pressureBar / 100))
		if (p.pressureBar > 0 && f.pressureBar === 0) hit('pedal', 0.44)
	}
	if (f.view === 'bump') {
		if (p.frontRoad === 0 && f.frontRoad > 0) hit('bump', 0.88)
		if (p.rearRoad === 0 && f.rearRoad > 0) hit('bump', 0.74)
	}
	const a = f.view === 'body' ? p.explode : p.parts
	const b = f.view === 'body' ? f.explode : f.parts
	if (a === b) return
	if (b === 0 || b === 1) hit('latch', b === 0 ? 1.18 : 0.62, 1)
	else if (a === 0 || a === 1) hit('clip', 0.91, 0)
	// Match actual starts in Scene/ConceptCar rather than adding periodic
	// clicks. Jumping to another layout should never play a backlog of latches.
	if (Math.abs(b - a) > 0.25) return
	const edge = (threshold: number, kind: 'clip' | 'latch', volume: number) => {
		const when = (threshold - a) / (b - a)
		if (when > 0 && when <= 1) hit(kind, volume, when)
	}
	if (f.view === 'body') {
		edge((3 * S.explosion.stagger) / S.explosion.duration, 'clip', 0.53)
		edge(0.2, 'latch', 0.54)
		edge(0.35, 'clip', 0.48)
		edge(0.4, 'latch', 0.85)
		edge(0.65, 'latch', 0.73)
	} else if (f.view === 'panel') edge(0.2, 'latch', 0.59)
}

// Unit impulse -> sin(2πft) exp(-t/decay). The moving excitation is separate
// from the fixed resonances of the block, exhaust pipe and valve train.
class Mode {
	private x = 0
	private y = 0
	private readonly a: number
	private readonly b: number
	private readonly k: number
	constructor(hz: number, decay: number) {
		const omega = (TAU * hz) / MOTOR_RATE
		const r = Math.exp(-1 / (MOTOR_RATE * decay))
		this.a = 2 * r * Math.cos(omega)
		this.b = r * r
		this.k = r * Math.sin(omega)
	}
	ring(input: number) {
		const v = this.a * this.x - this.b * this.y + this.k * input
		this.y = this.x
		this.x = v
		return v
	}
}

/**
 * A short stream for each actual simulation frame. The same DSP runs in tests
 * and on plain HTTP LAN previews, including browsers with no AudioWorklet.
 * In slow motion events spread apart, but each impact retains its own timbre.
 */
export class MotorVoice {
	private clock = new CrankEvents()
	private previous?: MotorFrame
	private block = new Mode(107, 0.011)
	private head = new Mode(284, 0.01)
	private pipe = new Mode(79, 0.007)
	private manifold = new Mode(191, 0.012)
	private casing = new Mode(547, 0.008)
	private valve = new Mode(1670, 0.005)
	private steel = new Mode(3193, 0.004)
	private rubber = new Mode(63, 0.041)
	private collar = new Mode(838, 0.017)
	private fork = new Mode(2167, 0.012)
	private shudder = new Mode(1012, 0.006)
	private latch = new Float32Array(512)
	private duck = 0
	private crack = 0
	private pistonAir = 0
	private seed = 92369
	private burn = 0
	private vent = 0
	private snap = 0
	private motion = 0
	private intake = 0
	private brake = 0
	private rolling = 0
	private gain = 0
	private air = 0
	private rumble = 0
	private lowL = 0
	private lowR = 0
	private dcL = 0
	private dcR = 0
	private room = new Float32Array(512)
	private tap = 0

	/** Continuous air/road component for overdue renderer frames, without impact transients. */
	get ambient() {
		return this.gain * (0.002 + 0.28 * this.intake + 0.15 * this.motion + 0.11 * this.brake + 0.19 * this.rolling)
	}

	/** Discard expired resonances and delayed impacts while retaining the
	 * mechanism edge detectors, firing phase and continuous air levels. */
	afterGap() {
		const fresh = new MotorVoice()
		fresh.clock = this.clock
		fresh.previous = this.previous
		fresh.seed = this.seed
		fresh.gain = this.gain
		fresh.intake = this.intake
		fresh.brake = this.brake
		fresh.rolling = this.rolling
		return fresh
	}

	render(f: MotorFrame, dt: number, left: Float32Array, right: Float32Array, recorded = false) {
		const p = this.previous ?? f
		this.previous = f
		const events = this.clock.between(f, dt)
		mechanismEvents(events, f, p, dt)
		events.sort((a, b) => a.at - b.at)
		const slowRpm = f.rpm / f.slowdown
		const load = 0.68 + 0.48 * f.throttle
		const single = f.view === 'single'
		const engine = single || f.view === 'engine'
		const overrun = f.view === 'overrun'
		const gearbox = f.view === 'gearbox' || f.view === 'shaft' || overrun
		const axle = f.view === 'axle'
		const wheel = f.view === 'wheel'
		const road = axle || wheel || f.view === 'brake' || f.view === 'bump' || overrun
		const close = 1 / (1 + 0.23 * f.distance)
		const opened = f.view === 'body' ? f.explode : f.parts
		const amplitude =
			((engine ? 1 : gearbox ? 0.37 : road ? 0.09 : f.view === 'panel' ? 0.06 : 0.78) * load * (1 - 0.76 * opened)) /
			Math.sqrt(1 + slowRpm / 2500)
		const slow = engine ? 1 - clamp((slowRpm - 120) / 300) : 0
		// At ×40 and ×400 each spark is isolated. Keep its short metal
		// resonances but never retrigger a wash of air or a tyre thud.
		const normalSpeed = f.slowdown === 1
		const speed = clamp(Math.sqrt(Math.abs(f.speedKmh) / 90))
		const tyre = ((wheel ? 0.88 : axle ? 0.38 : road ? 0.61 : gearbox ? 0.16 : 0) * speed) / Math.pow(f.slowdown, 0.2)
		const rubbing = f.view === 'brake' || overrun ? clamp(f.pressureBar / 95) * speed * f.padContact : 0
		const travel = Math.abs(f.explode - p.explode) + Math.abs(f.parts - p.parts)
		const turn = axle || wheel ? Math.abs(f.steerAngle - p.steerAngle) / 36 : 0
		const movement = f.view === p.view ? clamp((travel + turn) / Math.max(0.001, dt)) : 0
		// Spreading the simulated stroke over several seconds used to turn
		// the intake into a loud inhale/exhale. Keep the real valve events
		// but drive the continuous hiss only by shaft speed, never by phase.
		const air = overrun ? .11 * f.clutch * clamp(slowRpm / 800)
			: amplitude * (.09 * clamp(slowRpm / 400) + .24 * clamp(slowRpm / 2700))
		const mesh = f.view === p.view && (gearbox || axle)
		const primary = mesh ? f.primary - p.primary : 0
		const secondary = mesh && p.gear === f.gear ? f.secondary - p.secondary : 0
		const whine = (turns: number) => {
			const hz = Math.abs(turns / Math.max(dt, 0.0001))
			return clamp((hz - 30) / 60) * clamp((4500 - hz) / 3000)
		}
		const main = whine(primary) * 0.025
		const side = whine(secondary) * 0.039 * (axle ? 1 : f.clutch)
		const n = left.length
		let next = 0
		for (let i = 0; i < n; i++) {
			const t = (i + 1) / n
			let burst = 0,
				exhaust = 0,
				tick = 0,
				tooth = 0,
				notch = 0,
				clunk = 0,
				bump = 0,
				arc = 0
			while (next < events.length && events[next].at <= t) {
				const event = events[next++]
				if (recorded && isPanel(event)) continue
				const { kind, level } = event
				const v = level * amplitude
				switch (kind) {
					case 'spark':
						arc += v * (0.26 + slow * (single ? 1 : 0.42))
						break
					case 'fire':
						burst += v * (1 + slow * 0.24)
						break
					case 'exhaust':
						exhaust += v * (single ? 0.56 : 1)
						break
					case 'seat':
						tick += v * (engine ? 0.7 : 0.2)
						break
					case 'mesh':
						tooth += level * (f.rpm ? 1 : 5)
						break
					case 'notch':
						notch += level
						break
					case 'clunk':
						clunk += level
						break
					case 'bump':
						bump += level
						break
					case 'pedal':
						this.pistonAir += 2.8 * level
						tick += .94 * level
						bump += .81 * level
						break
					case 'pad':
						bump += 0.66 * level
						tooth += 0.82 * level
						break
					case 'latch':
						bump += 0.68 * level
						clunk += 0.62 * level
						break
					case 'clip':
						tick += 0.65 * level
						notch += 0.53 * level
						break
				}
			}
			this.seed = (Math.imul(this.seed, 1664525) + 1013904223) | 0
			const noise = this.seed / 2147483648
			this.air += 0.33 * (noise - this.air)
			this.rumble += 0.064 * (noise - this.rumble)
			const grit = noise - this.air
			this.burn = this.burn * 0.993 + (normalSpeed ? burst : 0)
			this.vent = this.vent * 0.996 + (normalSpeed ? exhaust : 0)
			this.snap = this.snap * 0.982 + (normalSpeed ? tick + arc + 0.58 * tooth : 0)
			// A loaded sleeve or latch makes a dry strike, then its spring seats
			// ~16 ms later. Keep these distinct from ordinary tooth contacts.
			const rebound = this.latch[(this.tap - 385) & 511]
			const strike = clunk + 0.67 * notch
			this.latch[this.tap] = strike
			this.crack = this.crack * 0.993 + strike + 0.49 * rebound
			this.duck = Math.max(this.duck * 0.99939, strike)
			tick += arc
			this.motion += 0.0016 * (movement - this.motion)
			this.intake += 0.002 * (air - this.intake)
			this.brake += 0.002 * (rubbing - this.brake)
			this.pistonAir *= 0.99948
			this.rolling += 0.001 * (tyre - this.rolling)
			this.gain += 0.001 * (0.74 + 0.44 * close - this.gain)
			const knock = burst + strike * 0.87 + 0.041 * this.burn * noise
			const blast = exhaust + 0.046 * this.vent * noise
			const base = 0.24 * this.block.ring(normalSpeed ? knock : 0.34 * knock) + 0.15 * this.head.ring(knock + 0.24 * tooth)
			const tail = 0.13 * this.pipe.ring(normalSpeed ? blast : 0.25 * blast) + 0.14 * this.manifold.ring(blast)
			const metal =
				0.13 * this.casing.ring(0.32 * burst + 0.7 * tooth + clunk + 0.28 * tick) +
				0.112 * this.valve.ring(0.34 * clunk + tick + tooth + 0.019 * this.brake * grit) +
				0.071 * this.steel.ring(tick + 0.7 * tooth + 0.19 * clunk)
			const gears =
				(main * Math.sin(TAU * (p.primary + t * primary)) + side * Math.sin(TAU * (p.secondary + t * secondary))) * (0.85 + 0.31 * noise)
			const contact =
				0.22 * this.collar.ring(strike + 0.8 * rebound) + 0.13 * this.fork.ring(strike - 0.73 * rebound) + 0.29 * this.crack * grit
			const airNoise =
				(0.28 * this.intake + 0.15 * this.motion + 0.11 * this.brake) * (this.air - this.rumble) +
				0.062 * this.shudder.ring(0.095 * this.brake * grit) +
				0.28 * this.pistonAir * (this.rumble - 0.5 * this.air)
			const asphalt =
				this.rolling * (0.35 * this.rumble + 0.058 * this.air) + 0.49 * this.rubber.ring(bump + 0.72 * strike)
			const dry =
				base +
				(1 - 0.44 * this.duck) * gears +
				metal +
				contact +
				0.11 * this.burn * this.air +
				0.17 * this.snap * grit +
				0.065 * this.vent * this.air
			// Two early studio reflections, then distance-dependent treble loss and DC rejection.
			const a = this.room[(this.tap - 193) & 511]
			const b = this.room[(this.tap - 337) & 511]
			this.room[this.tap] = dry + asphalt + tail + airNoise + 0.15 * a - 0.12 * b
			this.tap = (this.tap + 1) & 511
			const hf = 0.18 + 0.61 * close
			const body = tail * (1 - 0.42 * this.duck)
			this.lowL += hf * (dry + asphalt + body * 0.88 + airNoise * 1.18 + 0.14 * a - this.lowL)
			this.lowR += hf * (dry + asphalt + body * 1.07 + airNoise * 0.86 + 0.13 * b - this.lowR)
			this.dcL += 0.006 * (this.lowL - this.dcL)
			this.dcR += 0.006 * (this.lowR - this.dcR)
			left[i] = 0.86 * Math.tanh(this.gain * (this.lowL - this.dcL))
			right[i] = 0.86 * Math.tanh(this.gain * (this.lowR - this.dcR))
		}
	}
}
