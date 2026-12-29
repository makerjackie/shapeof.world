import { MAX_DEPTH, waterPressureAtm } from './model'
import { sequence } from './organic'

/** Audible changes in load, spaced by both pressure and elapsed time.
 * Stopping, gliding upwards or crossing many thresholds in one frame cannot
 * queue up a string of impacts. The spacing is sound design, not a sensor. */
export class LoadChanges {
  private readonly random: () => number
  private anchor = 0
  private interval = 1
  private earliest = 0

  constructor(depth: number, seed = Math.floor(Math.random() * 4294967296)) {
    this.random = sequence(seed)
    this.reset(depth, 0)
  }

  reset(depth: number, time: number) {
    this.anchor = waterPressureAtm(depth)
    this.interval = .65 + .85*this.random()
    this.earliest = time + (.78 + 1.84*(depth/MAX_DEPTH)**.72)*(.84 + .76*this.random())
  }

  advance(depth: number, previous: number, time: number) {
    const pressure = waterPressureAtm(depth)
    this.anchor = Math.min(this.anchor, pressure)
    if (depth <= previous || depth > MAX_DEPTH-280 || time < this.earliest) return
    if (pressure-this.anchor < (3.5+.167*this.anchor)*this.interval) return
    this.reset(depth, time)
    return Math.floor(this.random()*4294967296)
  }
}

export const STRAIN_RATE = 22050
export const CABIN_SECONDS = .47

// Frequency, decay in seconds, relative amplitude. Nearby shell modes beat
// against each other. The high modes lose energy much faster than the low ones.
const SHELL = [
  [59,.107,.39], [81,.152,.89], [88,.156,.49], [113,.094,.46],
  [154,.1,.33], [212,.081,.28], [352,.054,.18], [466,.067,.14],
  [727,.043,.18], [1128,.022,.155], [1879,.012,.105],
]
const JOINT = [
  [244,.024,.41], [492,.038,.37], [668,.027,.3], [1047,.039,.36],
  [1430,.027,.24], [1720,.011,.15], [2210,.013,.11], [3110,.01,.07],
]

/** Render a short dry take. Both the knock and the creak are mechanical
 * impulses driving damped resonators. There is no looping sample. */
export function strain(seed: number) {
  const rand = sequence(seed)
  const sr = STRAIN_RATE
  const sound = new Float32Array(Math.round(.84*sr))
  const force = new Float32Array(sound.length)
  const response = new Float32Array(sound.length)
  function body(modes: number[][], volume: number, pitch: number) {
    response.fill(0)
    for (const [hz, seconds, amp] of modes) {
      const r = Math.exp(-1/(sr*seconds*(.75+rand()*.5)))
      const a = Math.PI*2*hz*pitch*(.94+.12*rand())/sr
      const feedback = 2*r*Math.cos(a)
      const gain = amp*(.35+1.15*rand())*Math.sin(a)
      let older=0, last=0
      for (let i=0; i<sound.length; i++) {
        const next = feedback*last - r*r*older + gain*force[i]
        response[i] += next
        older=last
        last=next
      }
    }
    let peak=1e-6
    for (const x of response) peak = Math.max(peak, Math.abs(x))
    for (let i=0; i<sound.length; i++) sound[i] += volume/peak*response[i]
    force.fill(0)
  }
  const weight = rand()
  const knock = weight < .72
  if (knock) {
    // A short contact sets the plate ringing. A handful of progressively
    // softer rebounds should excite the same plate at different strengths.
    let offset = 0
    for (let k=0; k<9; k++) {
      const length = Math.round(sr*(k===0 ? .0011+.0038*rand() : .00034+rand()*.0015))
      const strength = k===0 ? 1 : (rand()-.47)*1.22/Math.sqrt(k)
      for (let i=0; i<length; i++) {
        force[offset+i] += strength*Math.sin(Math.PI*i/length)*(.35+rand()*1.3)
      }
      offset+=Math.round(sr*(.002+rand()*.028))
    }
    body(SHELL, .066+.045*rand(), .86+.32*rand())
  }
  if (weight > .33) {
    // The joint sticks and slips in uneven bursts. The force alternates
    // between rough scraping and brief squeaks as individual contacts break.
    let t = knock ? .006+rand()*.14 : 0
    const slips = 3 + Math.floor(4*rand())
    for (let k=0; k<slips; k++) {
      const speed = 473 + 1130*rand()
      const strength = .24+.76*rand()
      const grains = 6+Math.floor(27*rand())
      for (let i=0; i<grains; i++) {
        const start = Math.round(t*sr)
        if (start+3>=force.length) break
        const f = strength*(rand()-.19)*Math.sin(Math.PI*(i+.5)/grains)
        force[start] = f
        force[start+1] = .29*f
        force[start+3] = -.63*f
        t += (.86+.33*rand())*(1-.37*i/grains)/speed
      }
      t+=.003+.046*rand()**2
    }
    body(JOINT, (.007+.014*rand())*(knock ? .73 : 1), .67+.71*rand())
  }
  for (let i=0; i<sound.length; i++) sound[i] *= Math.min(1, (sound.length-1-i)/1024)
  return sound
}

/** One direct path, close reflections and a short diffuse stereo tail.
 * ConvolverNode expects an impulse response at the device sample rate. */
export function cabinResponse(channel: number, rate: number) {
  const rand = sequence(31409+channel)
  const ir = new Float32Array(Math.round(rate*CABIN_SECONDS))
  ir[0] = .81
  for (const delay of [.0028,.0056,.0081,.0127,.017,.0213,.0289]) {
    ir[Math.round(rate*delay*(.9+.19*rand()))] += (rand()<.5 ? -1 : 1)*.224*Math.exp(-delay*64)
  }
  let low = 0
  const gain = .039*Math.sqrt(44100/rate)
  for (let i=Math.round(rate*.009); i<ir.length; i++) {
    low += .31*(rand()-.5-low)
    ir[i] += low*gain*Math.exp(-i/(rate*.071))
  }
  return ir
}
