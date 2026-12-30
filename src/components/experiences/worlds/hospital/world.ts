import * as T from 'three'
import { CT_X, CT_Z, LAB_X, LAB_Z, PHARMACY_X, PHARMACY_Z, FLOOR as H, TAU, isVolume, type Exhibit, type Story } from './model'
import type { RoomStop } from './stops'
import { operatingLights, visibleLightCount } from './operating'
import { createRoom } from './rooms'
import { clearDrafts, place, type V } from './geometry'
import { createRig } from './framing'
import { createDisplay, setLights, freeScene } from './light'
import { createLab } from './lab'
import { createPharmacy } from './pharmacy'
import { sliceY } from './imaging/layers'
import { createScanner } from './imaging/scanner'
import type { createVolume } from './imaging/volume'
import type { createDial } from './projectionScene'
import type { HospitalSound, HospitalCue } from './sound'
import { cast } from './staff'

export type Hotspot = { item: Exhibit; x: number; y: number; depth: number }
const floorFor = (step: RoomStop) => step === 'lab' || step === 'ct' ? 1 : step === 'theatre' || step === 'ward' ? 2 : 0
const temp = new T.Vector3()

function cues(audio: HospitalSound, s: Story, previous: number) {
  const cross = (p: number, cue: HospitalCue) => { if (previous < p && s.p >= p && s.p - previous < .118) audio.cue(cue) }
  if (s.step === 'pharmacy') { cross(.22, 'click'); cross(.53, 'arrival'); cross(.88, 'barcode'); cross(.959, 'click') }
  if (s.step === 'theatre' && visibleLightCount(s.p) !== visibleLightCount(previous)) audio.cue('slice')
}

/** One room at a time, each built the first time its door is opened. */
export function createRooms(canvas: HTMLCanvasElement, chinese: boolean, audio: HospitalSound) {
  const screen = createDisplay(canvas), scene = new T.Scene(), light = setLights(scene)
  const wall = new T.Color('#2b3136'), dark = new T.Color('#101417')
  const { camera, update: frame } = createRig()
  const town = place(scene, new T.Group())
  type Floor = { root: T.Group; update: (s: Story, t: number, dt: number, instant: boolean) => void }
  const floors: (Floor | undefined)[] = []
  const parcel = new T.Vector3(PHARMACY_X, 1.4, PHARMACY_Z)
  let opening = 0

  function build(index: number): Floor {
    const room = createRoom(index, chinese), root = place(town, new T.Group())
    root.add(room.root)
    let update: Floor['update'] = () => {}
    if (index === 0) {
      const pharmacy = createPharmacy()
      place(room.root, pharmacy.root, PHARMACY_X, 0, PHARMACY_Z)
      root.add(cast([
        { build: 'staff', x: PHARMACY_X + 2.08, y: 0, z: PHARMACY_Z + .37, yaw: -.544, coat: '#dcd9cf', work: 1 },
        { build: 'elder', x: PHARMACY_X + 1.72, y: 0, z: PHARMACY_Z + 2.15, yaw: 3.2, coat: '#a9a497' },
      ]))
      update = (s, t) => { pharmacy.update(t, s.p); pharmacy.parcel.getWorldPosition(parcel) }
    } else if (index === 1) {
      const lab = createLab(), scanner = createScanner()
      place(room.root, lab.root, LAB_X, 0, LAB_Z); place(room.root, scanner.root, CT_X, 0, CT_Z)
      root.add(cast([{ build: 'staff', x: LAB_X + 2.3, y: H, z: -1.55, yaw: .25, coat: '#dcd9cf', work: 1 }]))
      update = (s, t, dt, instant) => {
        const inside = s.exhibit === 'source' || s.exhibit === 'receiver', target = s.step === 'ct' ? inside ? 1 : s.p : 0
        opening = inside || s.step === 'ct' && s.exhibit && opening > target ? glide(opening, target, dt, instant) : target
        lab.root.visible = s.step === 'lab'; scanner.root.visible = s.step === 'ct'
        if (s.step === 'lab') lab.update(t, s.p)
        else scanner.update(t, opening, .883 + .116 * Math.sin(t * .431))
      }
    } else {
      const lamps = operatingLights()
      room.root.add(lamps.root)
      root.add(cast([
        { build: 'staff', x: -10.42, y: 2 * H, z: -.9, yaw: 1.01, coat: '#7f9c92', work: 1 },
        { build: 'staff', x: -8.62, y: 2 * H, z: -.24, yaw: -1.69, coat: '#7f9c92', work: 1 },
        { build: 'staff', x: 9.35, y: 2 * H, z: .24, yaw: 2.18, coat: '#a8b6b6', work: 1 },
      ]))
      update = s => { lamps.root.visible = s.step === 'theatre'; if (lamps.root.visible) lamps.update(s.p) }
    }
    root.traverse(object => {
      if (!(object instanceof T.Mesh)) return
      const mat = object.material
      if (Array.isArray(mat) || mat.transparent || mat instanceof T.MeshBasicMaterial || !object.geometry.attributes.normal) return
      object.castShadow = object.receiveShadow = true
    })
    clearDrafts()
    return { root, update: (s, t, dt, instant) => { room.update(t); update(s, t, dt, instant) } }
  }

  // The reconstruction is never fetched before the scanner has been opened.
  let volume: ReturnType<typeof createVolume> | undefined, dial: ReturnType<typeof createDial> | undefined
  let volumeRequested = false, dialRequested = false, gone = false
  let elapsed = 0, lastProgress = 0, previous = '', manual = false, lastLayer = .51, soundPosition = 0, lastItem = ''
  let targets: [Exhibit, V][] = []
  function prep(step: RoomStop) {
    if ((step === 'projections' || step === 'ct') && !dialRequested) {
      dialRequested = true
      void import('./projectionScene').then(({ createDial }) => { if (!gone) { dial = createDial(); scene.add(dial.root) } })
    }
    if (isVolume(step) && !volumeRequested) {
      volumeRequested = true
      void import('./imaging/volume').then(({ createVolume }) => { if (!gone) { volume = createVolume(); scene.add(volume.root) } })
    }
  }

  function render(s: Story, dt: number, reduced: boolean, hidden: boolean, still = false) {
    const w = canvas.clientWidth, h = canvas.clientHeight
    if (!w || !h || gone) return
    const { step, p } = s, gallery = isVolume(step), stamp = step + s.revision, instant = reduced || still
    if (stamp !== previous) {
      const { yaw, pitch, zoom, panX, panY } = s.camera
      lastProgress = soundPosition = p; previous = stamp; lastLayer = s.layer
      manual = !!(yaw || pitch || zoom !== 1 || panX || panY)
      prep(step)
    }
    if (s.exhibit !== lastItem) { lastItem = s.exhibit; manual = false }
    elapsed += reduced ? 0 : dt
    const t = elapsed
    if (volume) { volume.root.visible = step === 'stack'; if (volume.root.visible) volume.update(t, p, s.layer) }
    if (dial) { dial.root.visible = step === 'projections'; if (dial.root.visible) dial.update(t, p) }
    town.visible = !gallery
    scene.background = gallery ? dark : wall
    if (town.visible) {
      const index = floorFor(step), floor = floors[index] ??= build(index)
      floors.forEach(f => { if (f) f.root.visible = f === floor })
      floor.update(s, t, dt, instant)
    }
    const distance = frame(s, t, dt, [w, h, 0], hidden, instant, parcel, manual), fog = scene.fog as T.Fog
    fog.near = gallery ? 220 : distance + 3; fog.far = gallery ? 360 : distance + 40
    light.key.castShadow = !gallery
    if (!gallery) light.frame(camera, distance)
    if (!still) {
      const zone = step === 'ward' && s.exhibit !== 'pump' ? 'ward' : step === 'lab' ? 'lab' : step === 'ct' ? 'ct' : gallery ? 'volume' : 'hospital'
      if (step === 'stack' && lastLayer !== s.layer) soundPosition = s.layer
      else if (step !== 'stack' || lastProgress !== p) soundPosition = p
      audio.update(t, { zone, monitor: s.exhibit === 'vitals', progress: soundPosition, pan: zone === 'ward' && !s.exhibit ? -.24 : 0,
        moving: !reduced && (zone === 'ward' || zone === 'ct' || zone === 'hospital' || s.running || lastProgress !== p || lastLayer !== s.layer) })
      cues(audio, s, lastProgress)
    }
    lastProgress = p; lastLayer = s.layer
    screen.draw(scene, camera, distance, gallery, dt, still || hidden)
    const a = t * TAU / 4
    switch (step) {
      case 'lab': targets = [['read', [LAB_X - 1.87, H + 1.39, .68]], ['test', [LAB_X + .36, H + 1.516, .115]], ['release', [LAB_X + 2.783, H + 1.459, .101]]]; break
      case 'ct': targets = p < .75 ? [['bed', [CT_X, H + .7, CT_Z + 1.894]]] : [
        ['source', [CT_X - .654 * Math.sin(a), H + 1 + .654 * Math.cos(a), CT_Z + .125]],
        ['receiver', [CT_X + .57 * Math.sin(a), H + 1 - .57 * Math.cos(a), CT_Z + .106]], ['bed', [CT_X, H + .667, CT_Z + 1.899]]]; break
      case 'projections': targets = [['beam', dial?.pin ?? [0, .072, -2.047]]]; break
      case 'stack': targets = [['anatomy', [w < h ? -1.16 : 1.26, sliceY(s.layer), .46]]]; break
      case 'pharmacy': targets = [['dispenser', parcel.toArray()], ['check', [PHARMACY_X + 2.22, 1.268, .751]]]; break
      case 'ward': targets = [['vitals', [5.159, 2 * H + 1.622, -1.49]], ['pump', [7.346, 2 * H + 1.479, -.176]]]; break
      case 'theatre': targets = [['light', [-9.099, 2 * H + 2.602, -.24]], ['air', [-11.63, 2 * H + 1.624, -.704]]]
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
    light.key.shadow.dispose(); volume?.dispose(); freeScene(scene); light.env.dispose(); screen.dispose()
  }
  return { render, hotspots, dispose, steer: (on: boolean) => { manual = on } }
}

function glide(current: number, target: number, dt: number, instant: boolean) {
  return instant || Math.abs(current - target) < .001 ? target : target + (current - target) * Math.exp(-dt * 4.721)
}
