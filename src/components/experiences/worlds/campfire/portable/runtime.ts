import { ANATOMY } from '../anatomy'
import { BUCKET, effects, freshBed, gas, HANDS, logPose, moodOf, SMOKES, tend, type Mood } from '../bed'
import type { Vec3 } from '../fields'
import { createView, type Positions } from '../interaction'
import { MeasurementHistory, type Instruments } from '../measurements'
import type { CampfireOptions, CampfireRuntime } from '../runtime.js'
import { GUST_SECONDS, gustEnvelope } from '../wind'
import { FireSound } from '../sound'
import { clamp, Grid, ramp } from './grid'
import { probe } from './measurement'
import { DT, type Snapshot } from './stepper'
import { presentOn } from './surface'
import { Transport } from './transport'
import { Water } from './water'

export async function createPortable(canvas: HTMLCanvasElement, options: CampfireOptions): Promise<CampfireRuntime> {
  const { signal, onProgress, onReading, onInteract, onError, initial } = options
  const check = () => { if (signal.aborted) throw new DOMException('Aborted','AbortError') }
  check()
  onProgress(0)
  await new Promise(resolve => requestAnimationFrame(resolve))
  check()
  const fine = options.quality === 'med'
  const small = Math.min(canvas.clientWidth,canvas.clientHeight) < 625
  const grid = new Grid(fine ? 32 : small ? 26 : 28)
  const history = new MeasurementHistory()
  const transport = new Transport(grid)
  let frame: Snapshot | undefined, metrics: Instruments | null = null
  let spare: ArrayBuffer | undefined, queued: Snapshot | null = null
  let dirty = true, disposed = false, busy = false
  let nextPop = 1.7, pop = 0, blue = false
  let slowFrames = 0, accumulator = 0, previous = 0, frames = 0, raf = 0, lastStats = 0
  let embers = initial?.fuel === 0 ? .1 : 1, light = 1, previousPower = 1
  let bed = freshBed(), mood: Mood = 'burning', caught = false, night = 1
  let hands = { ...HANDS }
  const water = new Water()
  let falling = new Float32Array(0)
  const drift: Vec3 = [0,0,0]
  const sound = new FireSound(strength => { pop = Math.max(pop,strength) })
  const report = (e: Error) => { if (!disposed && !signal.aborted) onError(e) }
  const redraw = () => { dirty = true }
  const view = createView(canvas, {
    signal, onReading, onInteract, onPose: options.onPose, onTap: options.onTap, change: redraw, onError: report,
    sample: async p => frame ? probe({ grid, field: frame.field, time: frame.time }, p) : null,
    time: () => frame?.time ?? 0,
    positions() {
      const m = metrics
      const ps = Object.fromEntries(ANATOMY.map(a => [a.id,a.position])) as Positions
      if (m) {
        ps.root = m.root
        ps.yellow = m.yellow
        ps.tip = m.tipPosition
        ps.spark = m.spark.count ? m.spark.position : null
        ps.smoke = m.smoke
      }
      return ps
    },
  })
  const { state } = view
  Object.assign(state,initial)
  let surface: ReturnType<typeof presentOn> | undefined
  const observer = new ResizeObserver(redraw)
  const dispose = () => {
    if (disposed) return
    disposed = true
    cancelAnimationFrame(raf)
    observer.disconnect()
    transport.dispose()
    sound.dispose()
    surface?.dispose()
    signal.removeEventListener('abort',dispose)
    queued = null
    frame = spare = undefined
  }
  signal.addEventListener('abort',dispose,{ once: true })
  const hidden = () => state.occluded || document.hidden
  const resetClock = () => {
    accumulator = 0
    previous = performance.now()
    frames = 0
    lastStats = previous
    sound.suspend(state.paused || hidden())
    redraw()
  }
  const publish = (next: Snapshot) => {
    if (disposed) return
    spare = frame?.field.buffer
    const elapsed = next.time - (frame?.time ?? 0)
    frame = next
    const wind = gustEnvelope(state.gustUntil-next.time)
    drift[0] -= elapsed * wind * 1.18
    drift[1] += elapsed * (.14+.86*Math.sqrt(state.gravity))
    drift[2] += elapsed * wind * .45
    const before = bed
    bed = tend(bed,hands,elapsed)
    falling = water.advance(elapsed,bed.pour > 0)
    if (before.log !== null && before.log < 0 && (bed.log ?? -1) >= 0) { pop = .9; sound.cue('log-shift',.95) }
    if (bed.log === null) caught = false
    else if (!caught && bed.log > SMOKES) { caught = true; pop = .5; sound.cue('ignite',.5) }
    const feeling = moodOf(bed)
    if (feeling !== mood) { mood = feeling; options.onMood?.(mood) }
    const power = clamp(next.power/76,0,2)
    light += (power-light)*(1-Math.exp(-elapsed*12))
    // The coals follow their own heat. The flames above and a wind only make them brighter.
    const glow = bed.heat**1.35*(.46+.54*Math.min(1.25,power))*(1-.35*bed.lid)
    embers += (glow-embers)*(1-Math.exp(-elapsed*(glow>embers ? 1.8 : bed.pour > 0 ? 3.2 : .55)))
    const lit = clamp(light*bed.soot*1.5+embers*.12)
    night += (1+1.9*(1-lit)-night)*(1-Math.exp(-elapsed*1.1))
    if (wind > .45 && next.time >= nextPop) { pop = Math.max(pop,.55*wind); nextPop = next.time+.42 }
    sound.update({ intensity: state.fuel*Math.max(gas(bed),bed.heat*.35)*(1-.8*bed.lid), hrr: power, dhrr: (power-previousPower)/Math.max(.001,elapsed),
      wind, camAz: state.yaw, camDist: state.dist })
    previousPower = power
    if (next.time >= nextPop && state.fuel > 0 && bed.heat > .8 && bed.lid < .1 && !sound.audible) {
      pop = .24 + .12*Math.sin(17*next.time)
      nextPop = next.time + 1.48 + .8*Math.cos(next.time*6.9)
    }
    for (const row of next.fast) history.addFast(row)
    if (next.metrics) {
      metrics = history.add(next.metrics)
      options.onMetrics?.(metrics)
    }
    view.measure(performance.now(),!!next.metrics)
    redraw()
  }
  const request = (steps: number, sample = false) => {
    const pending = transport.advance({ type: 'advance', steps, sample,
      fuel: state.fuel*gas(bed), gravity: state.gravity, pop: bed.lid > .6 ? 0 : pop, gustUntil: state.gustUntil,
      effects: effects(bed), buffer: spare })
    spare = undefined
    pop = 0
    return pending
  }
  const draw = () => {
    if (!frame || !surface) return
    const dpr = Math.min(devicePixelRatio,small ? 1.55 : 1.25)*state.pixelScale
    const width = Math.max(16,Math.round(canvas.clientWidth*dpr))
    const height = Math.max(16,Math.round(canvas.clientHeight*dpr))
    if (canvas.width !== width) canvas.width = width
    if (canvas.height !== height) canvas.height = height
    const camera = view.camera()
    const vapour = effects(bed).vapour
    surface.draw(frame, { camera, slice: state.slice, blue, light: light*(.035+.965*bed.soot), embers, drift, look: {
      log: logPose(bed.log), charred: bed.log === null ? 0 : ramp(.3,SMOKES+7,bed.log),
      lid: bed.lid > 0 ? 2.5*(1-bed.lid)**2 : 60, wet: bed.wet, soot: bed.soot,
      steam: Math.max(bed.steam,vapour*.75), gust: gustEnvelope(state.gustUntil-frame.time), night, water: falling,
    } })
    view.overlay(camera)
    dirty = false
    frames++
  }
  const loop = (now: number) => {
    if (disposed) return
    try {
      const delta = Math.max(0,now-previous)*.001
      previous = now
      if (!hidden()) {
        view.glide(now)
        if (!state.paused) {
          if (queued) { publish(queued); queued = null }
          accumulator = Math.min(.10, accumulator+Math.min(.1,delta)*state.speed)
          if (!busy && accumulator >= DT) {
            const steps = Math.min(3, Math.floor(accumulator/DT))
            accumulator -= steps*DT
            busy = true
            request(steps).then(next => {
              busy = false
              if (disposed) return
              if (state.paused || hidden()) queued = next
              else publish(next)
            }).catch(report)
          }
        }
        if (dirty) draw()
        if (now-lastStats >= 1000 && !state.paused) {
          const fps = frames*1000/(now-lastStats)
          options.onStats({ fps, time: frame?.time ?? 0,
            grid: [grid.n,grid.h,grid.n].join('×'), pixelScale: state.pixelScale })
          // Intentional slow motion lowers the expected frame rate too.
          slowFrames = fps < Math.min(20, state.speed*24) ? slowFrames+1 : 0
          if (slowFrames >= 3 && state.pixelScale > .65) {
            state.pixelScale = Math.max(.65, state.pixelScale-.14)
            slowFrames = 0
          }
          lastStats = now
          frames = 0
        }
      }
      raf = requestAnimationFrame(loop)
    } catch (e) {
      report(e instanceof Error ? e : new Error(String(e)))
      dispose()
    }
  }

  try {
    onProgress(1)
    observer.observe(canvas)
    document.addEventListener('visibilitychange', resetClock,{ signal })
    // Run an actual warm-up in parallel with surface setup.
    const start = request(31, true)
    try { surface = presentOn(canvas,grid,!!options.forceCanvas,signal,redraw) }
    catch (error) { void start.catch(() => {}); throw error }
    onProgress(2)
    const ready = await start
    check()
    publish(ready)
    draw()
    onProgress(3)
    resetClock()
    raf = requestAnimationFrame(loop)
  } catch (e) { dispose(); throw e }

  const api: CampfireRuntime & Record<string, unknown> = {
    state, camera: view.camera, history, grid,
    setPose: view.setPose,
    capture() {
      if (disposed || !frame) return null
      draw()
      const picture = canvas.parentElement?.querySelector<HTMLCanvasElement>('.cf-software-surface') ?? canvas
      return picture.toDataURL('image/jpeg', .95)
    },
    get time() { return frame?.time ?? 0 },
    get instruments() { return metrics },
    setSlice: view.setSlice, setAnnotations: view.setAnnotations,
    resetCamera: view.resetCamera, selectAnnotation: view.selectAnnotation,
    focusRoot: view.focusRoot, probeAt: view.probeAt, look: view.look,
    get bed() { return bed },
    hold(next) {
      if (next.lid !== undefined && next.lid !== hands.lid) sound.clang(next.lid)
      hands = { ...hands, ...next }
      redraw()
    },
    /** Puts the props where a shared link or a new step expects them, with nothing played. */
    settle(next, seconds = 0) {
      hands = { ...HANDS, ...next }
      bed = { ...bed, soot: +hands.soot, pour: 0, log: hands.log ? Math.max(bed.log ?? 0,seconds) : null }
      if (bed.heat < 1) bed = { ...bed, heat: Math.max(bed.heat,.7) }
      caught = hands.log
      if (seconds) { bed = { ...bed, lid: +hands.lid }; light = hands.lid ? 0 : light }
      if (mood === 'out') { sound.cue('ignite',.8); mood = 'burning'; options.onMood?.(mood) }
      redraw()
    },
    pour(buckets = 1) {
      if (bed.pour <= 0 && bed.heat > 0) sound.hiss()
      bed = { ...bed, pour: Math.min(BUCKET*2,bed.pour+BUCKET*buckets) }
    },
    poke() { pop = Math.max(pop,.85); sound.cue('log-shift',.4) },
    relight() {
      bed = { ...freshBed(), log: null }
      hands = { ...HANDS }
      sound.cue('ignite',.9)
      pop = .8
      if (mood !== 'burning') { mood = 'burning'; options.onMood?.(mood) }
      redraw()
    },
    setPlayback(paused: boolean, speed: number) {
      if (state.paused === paused && state.speed === speed) return
      state.paused = paused
      state.speed = clamp(speed,.1,1)
      resetClock()
    },
    setOccluded(on: boolean) { state.occluded = on; resetClock() },
    setSound: (on: boolean) => sound.setSound(on),
    setFuel(factor: number) {
      const next = clamp(factor,0,2)
      if (next === state.fuel) return
      if (next > state.fuel) {
        sound.cue(state.fuel ? 'log-shift' : 'ignite',.72)
        pop = .58
      }
      if (!next) pop = 0
      state.fuel = next
      history.resetFrequency()
    },
    stopWind() {
      if (state.gustUntil > (frame?.time ?? 0)) history.resetFrequency()
      state.gustUntil = 0
    },
    setGravity(g: number) {
      if (state.gravity === g) return
      state.gravity = clamp(g)
      history.resetFrequency()
    },
    gust() {
      if (disposed) return 0
      // Start a little way up the envelope, so the flames lean at once.
      state.gustUntil = (frame?.time ?? 0) + GUST_SECONDS - 1.3
      history.resetFrequency()
      return state.gustUntil
    },
    setBlue(on: boolean) { blue = on; redraw() },
    dispose,
  }
  return api
}
