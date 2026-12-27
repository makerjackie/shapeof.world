import * as T from 'three'
import {
  CT_X, CT_Z, LAB_X, LAB_Z, PHARMACY_X, PHARMACY_Z, FLOOR as H, LIFT_X, clamp, smooth,
  caseClock, isExperiment, isVolume, wide, simulate, inCarrier, reportReceipt, replayReceipt, type Demand, type Story, type Stop, type Exhibit,
} from './model'
import { caseFrame } from './case-clock'
import { labBacklog } from './backlog'
import { operatingLights, visibleLightCount } from './operating'
import { createRoom } from './rooms'
import { city, frontage, rooftop, surroundings } from './campus'
import { clearDrafts, place, type V } from './geometry'
import { createJourney, createLift, movement, overviewRoute, display, sampleStart } from './routes'
import { createRig } from './framing'
import { createDisplay, setLights, freeScene } from './light'
import { createPeople } from './people'
import { createLab } from './lab'
import { createTransfer, landed, pickup } from './lab/transfer'
import { createPharmacy } from './pharmacy'
import { sliceY } from './imaging/layers'
import { createScanner } from './imaging/scanner'
import type { createVolume } from './imaging/volume'
import type { createDial } from './projectionScene'
import type { HospitalSound, HospitalCue } from './sound'

export type Hotspot = { item: Exhibit | Stop; x: number; y: number; depth: number }
const roomDestinations: [Stop, V][] = [
  ['identity', [-9.5, 1.42, 1]], ['report', [1.356, 1.42, 1]], ['pharmacy', [8.079, 1.652, .506]],
  ['lab', [LAB_X, H + 1.34, .43]], ['load', [-.865, H + 1.33, .186]], ['ct', [CT_X, H + 1.27, -.69]],
  ['theatre', [-9.438, H * 2 + 1.64, -.384]], ['supply', [LIFT_X, H + 2.1, 2]],
  ['ward', [6.827, H * 2 + 1.179, 0]],
]
const floorFor = (step: Stop) => step === 'lab' || step === 'ct' ? 1
  : step === 'theatre' || step === 'ward' ? 2 : 0
const temp = new T.Vector3()

function cues(audio: HospitalSound, s: Story, previous: number, car: boolean) {
  function cross(p: number, cue: HospitalCue, stereo = 0) {
    if (previous < p && s.p >= p && s.p - previous < .118) audio.cue(cue, stereo)
  }
  if (s.step === 'fork') { cross(.227, 'door', -.2); cross(.321, 'switch', -.46); cross(pickup, 'click', -.47); cross(landed, 'arrival', -.48) }
  if (s.step === 'pharmacy') { cross(.22, 'click'); cross(.53, 'arrival'); cross(.88, 'barcode'); cross(.959, 'click') }
  if (s.step === 'report') cross(reportReceipt, 'report', .074)
  if (s.step === 'network') cross(replayReceipt, 'report', .074)
  if (s.step === 'supply') { cross(.303, 'door'); cross(.677, 'lift'); cross(.955, 'arrival') }
  if (s.step === 'theatre' && visibleLightCount(s.p) !== visibleLightCount(previous)) audio.cue('slice')
  if (car && wide(s.step)) audio.cue('vehicle', .23)
}

function populate(people: ReturnType<typeof createPeople>, s: Story, motion: ReturnType<typeof movement>,
  t: number, demand: Demand, pharmacyProgress: number, all: boolean, busy: boolean) {
  const { person, corridor } = people
  const { step } = s
  const main = all || step === 'fork' || step === 'report'
  people.start(all)
  if (main || step === 'identity' || step === 'pharmacy') {
    if (step !== 'pharmacy') {
      person(12, 'patient', motion.person.toArray(), motion.angle, motion.walking ? 'walk' : 'stand', t, motion.gait, 1, motion.stride, motion.sit)
      person(13, 'nurse', [-11.067, 0, -.799], .09, 'reach', t)
      person(24, 'nurse', [-7.045, 0, -.865], -.19, 'reach', t)
      person(17, 'visitor', [-7.064, 0, 1.035], Math.PI, 'sit', t)
      person(35, 'doctor', [2.839, 0, -1.154], .017, 'type', t)
      person(42, 'nurse', [-1.994, 0, -3.071], -.16, 'reach', t)
      for (let j = 0; j < 5; j++) if (j !== 3 && (j !== 1 || busy)) {
        person(21 + j, 'visitor', [-1.747 + (j - 2) * .648, 0, .378], .077 * (j - 2), 'sit', t)
      }
    }
  }
  if (all || step === 'pharmacy') {
    person(57, 'pharmacist', [PHARMACY_X + 2.08, 0, PHARMACY_Z + .37], -.544, 'reach', t, undefined, 1, smooth(.667, .755, pharmacyProgress))
    person(32, 'visitor', [PHARMACY_X + 1.72, 0, PHARMACY_Z + 2.112], 3.207,
      'reach', t, undefined, 1, smooth(.858, .956, pharmacyProgress))
  }
  if (all) {
    if (!busy) corridor(74, 'visitor', -13.419, 11.521, 3.647, 0, t, 1.146)
    if (!busy) corridor(13, 'nurse', -13.399, 11.26, 2.962, 0, t, 1.382)
    if (!busy) corridor(92, 'porter', -12.839, 11.769, 3.232, 1, t, 1.257)
    if (!busy) corridor(51, 'nurse', -12.211, 10.372, 3.428, 2, t, 1.199)
    if (!busy) corridor(17, 'doctor', -12.921, 10.98, 2.731, 2, t, 1.407)
    person(40, 'doctor', [LAB_X + 2.77, H, 1.395], Math.PI, 'type', t)
    person(43, 'visitor', [-2.804, H, .182], .039, 'sit', t)
    person(61, 'visitor', [-1.55, H, .18], .155, 'sit', t)
    person(68, 'visitor', [-.383, H, -.96], -.142, 'sit', t)
    person(21, 'nurse', [2.277, H, -.059], Math.PI, 'type', t)
    if (!busy) person(38, 'nurse', [-2.034, H * 2, -.577], .14, 'reach', t)
    if (!busy) person(49, 'doctor', [.855, H * 2, -.726], -.276, 'stand', t)
    if (!busy) corridor(38, 'visitor', -8.214, 7.982, 6.221, 0, t, .923)
    if (!busy) corridor(27, 'porter', -9.7, 7.96, 5.441, 0, t, 1.247)
  }
  if ((all && !busy) || step === 'theatre') {
    person(33, 'surgeon', [-10.397, 2 * H, -.925], 1.01, 'reach', t)
    person(15, 'surgeon', [-8.692, 2 * H, -.211], -1.691, 'reach', t)
  }
  if ((all && !busy) || step === 'ward' || step === 'supply') {
    person(48, 'nurse', [9.279, 2 * H, .239], 2.176, 'reach', t)
  }
  if (busy) {
    // Each visible extra is one waiting case at the lane's busiest instant. Short
    // rows keep doorways open. The numerical readout is the mean, not the peak.
    const { desk, scanner, dispense } = demand.rows
    for (let j = 0; j < desk.peak; j++)
      person(126 + j, 'visitor', [-2.647 + (j % 4) * .623, 0, -.958], Math.PI, 'stand', t)
    for (let j = 0; j < scanner.peak; j++)
      person(80 + j, 'visitor', [7.652 - (j % 9) * .794, H, 2.579 + Math.floor(j / 9) * .885], 1.655, 'stand', t)
    for (let j = 0; j < Math.min(dispense.peak, 6); j++)
      person(50 + j, 'visitor', [8.97 - j * .704, 0, 2.343], 1.685, 'stand', t)
  }
  people.end()
}

export function createHospital(canvas: HTMLCanvasElement, chinese: boolean, audio: HospitalSound) {
  const screen = createDisplay(canvas)
  const scene = new T.Scene()
  const light = setLights(scene)
  const sky = new T.Color('#172e43'), voidColor = new T.Color('#071523')
  const { camera, update: frame } = createRig()
  const town = place(scene, new T.Group())
  const site = surroundings(chinese)
  const skyline = city(), top = rooftop(chinese), walls = frontage(chinese)
  const levels = [0, 1, 2].map(index => createRoom(index, chinese))
  const backlog = labBacklog()
  town.add(backlog.root)
  const lamps = operatingLights()
  levels[2].root.add(lamps.root)
  const lift = createLift(chinese)
  const people = createPeople()
  const journey = createJourney()
  const lab = createLab(), pharmacy = createPharmacy(), scanner = createScanner()
  const transfer = createTransfer()
  town.add(transfer.root)

  town.add(site.root, skyline.root, top, walls.shell, ...levels.map(floor => floor.root), lift.root, people.root, journey.root)
  place(levels[0].root, pharmacy.root, PHARMACY_X, 0, PHARMACY_Z)
  place(levels[1].root, lab.root, LAB_X, 0, LAB_Z)
  place(levels[1].root, scanner.root, CT_X, 0, CT_Z)
  for (const group of [people.root, lab.root, pharmacy.root, scanner.root, lift.cart, top]) {
    group.traverse(object => {
      if (!(object instanceof T.Mesh)) return
      const mat = object.material
      if (Array.isArray(mat) || mat.transparent || mat instanceof T.MeshBasicMaterial || !object.geometry.attributes.normal) return
      object.castShadow = true
      object.receiveShadow = true
    })
  }
  clearDrafts()
  // The CT reconstruction is never fetched on the opening view.
  let volume: ReturnType<typeof createVolume> | undefined, dial: ReturnType<typeof createDial> | undefined
  let volumeRequested = false, dialRequested = false, gone = false
  const parcel = new T.Vector3()
  let elapsed = 0, lastProgress = 0, previous = '', manual = false, cut = .43
  let lastRate = 48, lastBooked = 0, demand = simulate(lastRate, lastBooked)
  let lastCar = 0, lastLayer = .51, soundPosition = 0, lastItem = '', opening = 0
  let targets: [Stop | Exhibit, V][] = []
  function prep(step: Stop) {
    if (step === 'projections' && !dialRequested) {
      dialRequested = true
      void import('./projectionScene').then(({ createDial }) => {
        if (gone) return
        dial = createDial(); scene.add(dial.root)
      })
    }
    if ((step === 'stack' || step === 'projections') && !volumeRequested) {
      volumeRequested = true
      void import('./imaging/volume').then(({ createVolume }) => {
        if (gone) return
        volume = createVolume(); scene.add(volume.root)
      })
    }
  }

  function render(input: Story, dt: number, reduced: boolean, hidden: boolean, still = false) {
    const w = canvas.clientWidth, h = canvas.clientHeight
    if (!w || !h || gone) return
    const trace = input.step === 'timeline' ? caseFrame(caseClock(input.arrivals), input.p, reportReceipt) : null
    const s = trace ? { ...input, step: trace.step, p: trace.p } : input
    const { step, p } = s
    const gallery = isVolume(step)
    const overview = wide(step)
    const busy = isExperiment(step)
    const stamp = step + s.revision
    if (stamp !== previous) {
      lastProgress = p; previous = stamp
      lastLayer = s.layer; soundPosition = p
      const { yaw, pitch, zoom, panX, panY } = s.camera
      manual = !!(yaw || pitch || zoom !== 1 || panX || panY)
      prep(step === 'ct' ? 'projections' : step)
    }
    if (s.exhibit !== lastItem) {
      lastItem = s.exhibit
      manual = false
    }
    const motionTime = reduced ? 0 : dt
    elapsed += motionTime
    const t = elapsed
    const visit = overview ? overviewRoute(t, step === 'network', p) : null
    const motion = visit?.motion ?? movement(step, p)
    const leg = visit?.step ?? step
    const phase = visit?.p ?? p
    const all = overview || busy
    const labP = leg === 'lab' ? phase : leg === 'fork' ? 0 : leg === 'report' ? 1 : (t / 21 + .271) % 1
    const rxP = step === 'pharmacy' ? p : (t / 22 + .074) % 1
    const cartP = step === 'supply' ? p : .5 - .5 * Math.cos(t * .138 + .62)
    const scan = step === 'ct' ? .883 + .116 * Math.sin(t * .431) : .56 + .426 * Math.sin(t * .497)
    if (s.arrivals !== lastRate || s.booked !== lastBooked) {
      demand = simulate(s.arrivals, s.booked); lastRate = s.arrivals; lastBooked = s.booked
    }
    town.visible = !gallery || (step === 'stack' ? !volume : !dial)
    if (volume) { volume.root.visible = step === 'stack'; if (volume.root.visible) volume.update(t, p, s.layer) }
    if (dial) { dial.root.visible = step === 'projections'; if (dial.root.visible) dial.update(t, p) }
    scene.background = gallery ? voidColor : sky
    const fog = scene.fog as T.Fog
    if (town.visible) {
      const pct = clamp(t / 1.637)
      const target = overview ? s.cut : 1
      cut = t < 1.637 && step === 'hospital' && s.revision === 0 && !reduced && !still && target === 1
        ? .43 + .57 * smooth(0, 1, pct)
        : mixCut(cut, target, dt, reduced || still)
      walls.update(cut, !overview)
      site.root.visible = skyline.root.visible = top.visible = overview
      const floor = floorFor(step)
      for (let i = 0; i < levels.length; i++) {
        const visible = (all && (i < 2 || !busy)) || step === 'supply'
          || ((step === 'fork' || step === 'report') && i <= 1) || i === floor
        const room = levels[i]
        room.root.visible = visible
        room.ceiling.visible = overview || busy
        if (visible) room.update(t, motion.sent, !all && i === floor && step !== 'supply')
      }
      backlog.update(busy, demand)
      lamps.root.visible = step === 'theatre'
      if (lamps.root.visible) lamps.update(p)
      lift.root.visible = overview || step === 'supply' || step === 'ward'
      if (lift.root.visible) lift.update(cartP)
      if (levels[0].root.visible) pharmacy.update(t, rxP)
      if (levels[1].root.visible) {
        const seeInside = s.exhibit === 'source' || s.exhibit === 'receiver'
        const target = step === 'ct' ? (seeInside ? 1 : p) : 0
        opening = seeInside || step === 'ct' && s.exhibit && opening > target
          ? mixCut(opening, target, dt, reduced || still)
          : target
        lab.update(t, labP, trace?.ahead); scanner.update(t, opening, scan)
      }
      lab.root.visible = step !== 'ct'
      lab.sample.visible = leg !== 'fork'
      transfer.root.visible = levels[1].root.visible && lab.root.visible
      if (transfer.root.visible) transfer.update(leg === 'fork' ? phase : leg === 'lab' ? 1 + phase * 1.4 : 0)
      scanner.root.visible = step !== 'lab'
      pharmacy.root.visible = !['fork', 'identity', 'report'].includes(step)
      pharmacy.parcel.getWorldPosition(parcel)
      journey.update(t, leg, phase, motion, step === 'network')
      if (s.exhibit === 'tube' || s.exhibit === 'carrier') journey.dim()
      if (overview && (!visit?.tracing || cut < .73)) journey.root.visible = false
      populate(people, s, motion, t, demand, rxP, all, busy)
    }
    const distance = frame(s, t, dt, [w, h, 0], hidden, reduced || still, motion, parcel, manual, !!trace)
    const aperture = step === 'fork' ? smooth(.265, .408, p) * (1 - smooth(.846, .964, p)) : 0
    levels[1].track?.(camera, motion.pod, aperture * .474)
    fog.near = gallery ? 220 : distance + 3
    fog.far = gallery ? 360 : distance + 111
    if (overview) skyline.update(camera)
    light.key.castShadow = !gallery
    if (!gallery) light.frame(camera, distance, overview || busy)
    const vehicle = site.update(t)
    if (!still) {
      const zone = step === 'ward' && s.exhibit !== 'pump' ? 'ward' : step === 'lab' ? 'lab' : step === 'ct' ? 'ct' : gallery ? 'volume' : 'hospital'
      if (step === 'stack' && lastLayer !== s.layer) soundPosition = s.layer
      else if (step !== 'stack' || lastProgress !== p) soundPosition = p
      audio.update(t, { zone, progress: soundPosition,
        pan: zone === 'ward' && !s.exhibit ? -.24 : 0,
        moving: !reduced && (zone === 'ward' || zone === 'ct' || zone === 'hospital' || s.running || lastProgress !== p || lastLayer !== s.layer) })
      cues(audio, s, lastProgress, lastCar < .332 && vehicle >= .332)
    }
    lastProgress = p; lastCar = vehicle; lastLayer = s.layer
    screen.draw(scene, camera, distance, gallery, dt, still || hidden)
    if (trace) { targets = []; return }
    const a = t * Math.PI / 2
    switch (step) {
      case 'identity': targets = [['tube', sampleStart], ['order', [-10.522, .99, 1.55]]]; break
      case 'fork': targets = [[inCarrier(p) ? 'carrier' : 'tube', motion.pod.toArray()], ['order', motion.person.clone().setY(1.902 - .36 * motion.sit).toArray()]]; break
      case 'lab': targets = [
        ['read', [LAB_X - 1.87, H + 1.39, .68]], ['test', [LAB_X + .36, H + 1.516, .115]],
        ['release', [LAB_X + 2.783, H + 1.459, .101]],
      ]; break
      case 'report': targets = [['data', display]]; break
      case 'ct': targets = p < .75 ? [['bed', [CT_X, H + .7, CT_Z + 1.894]]]
        : [['source', [CT_X - .654 * Math.sin(a), H + 1 + .654 * Math.cos(a), CT_Z + .125]],
          ['receiver', [CT_X + .57 * Math.sin(a), H + 1 - .57 * Math.cos(a), CT_Z + .106]],
          ['bed', [CT_X, H + .667, CT_Z + 1.899]]]; break
      case 'projections': targets = [['beam', dial?.pin ?? [0, .072, -2.047]]]; break
      case 'stack': targets = [['anatomy', [w < h ? -1.16 : 1.26, sliceY(s.layer), .46]]]; break
      case 'pharmacy': targets = [['dispenser', parcel.toArray()], ['check', [PHARMACY_X + 2.22, 1.268, .751]]]; break
      case 'supply': targets = [['robot', lift.cart.position.clone().add(temp.set(0, 1.229, 0)).toArray()], ['lift', [LIFT_X + 1.021, lift.cart.position.y + 2.243, 2.311]]]; break
      case 'ward': targets = [['vitals', [5.159, 2 * H + 1.622, -1.49]], ['pump', [7.346, 2 * H + 1.479, -.176]]]; break
      case 'theatre': targets = [['light', [-9.099, 2 * H + 2.602, -.24]], ['air', [-11.63, 2 * H + 1.624, -.704]]]; break
      case 'load': case 'capacity': targets = [['limits', [-.21, H + 1.194, 1.612]]]; break
      default: targets = roomDestinations
    }
  }

  function hotspots(): Hotspot[] {
    const w = canvas.clientWidth, h = canvas.clientHeight
    return targets.map(([item, pos]) => {
      temp.set(...pos).project(camera)
      return { item, x: (temp.x + 1) * .5 * w, y: (1 - temp.y) * .5 * h, depth: temp.z }
    }).filter(({ x, y, depth }) => depth > -1 && depth < 1 && x > 14 && x < w - 14 && y > 24 && y < h - 24)
  }
  function dispose() {
    if (gone) return
    gone = true
    light.key.shadow.dispose()
    volume?.dispose()
    freeScene(scene); light.env.dispose()
    screen.dispose()
  }
  return {
    render, prep, hotspots, dispose,
    steer: (on: boolean) => { manual = on },
    stats: () => ({ ...screen.renderer.info.render, ...screen.renderer.info.memory }),
  }
}

function mixCut(current: number, target: number, dt: number, instant: boolean) {
  return instant || Math.abs(current - target) < .001 ? target : target + (current - target) * Math.exp(-dt * 4.721)
}
