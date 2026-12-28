/** Each original component remains a real, pickable mesh. Exploded views move
 * that same mesh around its own centre. Distances are in centimetres. */
import * as T from 'three'
import { battery, cameraOptics, chargingCoils, disposeDiagram, joints, lensTravel, OPTICS_GAP, screws, speaker, strengthen, tremor, visibleOptic, type Diagram, type V3 } from './circuits'
import type { Room } from './frame'
import { ease, mix, type Live, type OpticPart } from './model'
import { PARTS, type PartName, type Phone } from './phone'
import type { Screen } from './screen'
import { Specimens } from './specimen'
import type { Facing } from './studio'
import type { PartId } from './words'

type Layer = { id: PartId; offset: number; start: number; finish: number; front?: true }
const layers: Record<PartName, Layer> = {
  glass: { id: 'glass', offset: 12.8, start: 0, finish: .66, front: true },
  border: { id: 'glass', offset: 12.8, start: 0, finish: .66, front: true },
  touch: { id: 'touch', offset: 10.6, start: .04, finish: .69, front: true },
  screen: { id: 'screen', offset: 8.2, start: .09, finish: .7, front: true },
  oled: { id: 'screen', offset: 8.2, start: .09, finish: .7, front: true },
  frame: { id: 'frame', offset: 4.8, start: .15, finish: .74, front: true },
  screws: { id: 'frame', offset: 2.6, start: .12, finish: .62 },
  cable: { id: 'board', offset: 1.4, start: .26, finish: .81 },
  shield: { id: 'board', offset: 2.5, start: .28, finish: .88 },
  board: { id: 'board', offset: 0, start: 0, finish: 1 },
  chips: { id: 'chip', offset: 0, start: 0, finish: 1 },
  bits: { id: 'chip', offset: 0, start: 0, finish: 1 },
  port: { id: 'board', offset: 0, start: 0, finish: 1 },
  battery: { id: 'battery', offset: -1.6, start: .35, finish: .84 },
  speaker: { id: 'speaker', offset: 0, start: 0, finish: 1 },
  speakercone: { id: 'speaker', offset: 1.3, start: .48, finish: .95 },
  motor: { id: 'motor', offset: 0, start: 0, finish: 1 },
  mass: { id: 'motor', offset: .79, start: .43, finish: .94 },
  motorlid: { id: 'motor', offset: 1.7, start: .37, finish: .91 },
  camera: { id: 'camera', offset: 1.75, start: .35, finish: .95 },
  lens: { id: 'camera', offset: 2.38, start: .41, finish: 1 },
  coil: { id: 'coil', offset: -4.7, start: .17, finish: .88 },
  back: { id: 'back', offset: -8.3, start: .05, finish: .89 },
}

// In a narrow viewport we look down the stack. Space out the two
// faces so the frame clears the camera and the motor clears the cell.
// Offset changes use the same easing as the corresponding physical part.
const vertical: Partial<Record<PartName, number>> = {
  glass: 4.3, border: 4.3, touch: 4.3, screen: 4.3, oled: 4.3, frame: 4.3,
  screws: 2.8, battery: .17, coil: -2, back: -2.23,
  motor: -1.73, motorlid: -1.73, mass: -1.73, speaker: -1.73, speakercone: -1.73,
}

export const partOf = (name: PartName) => layers[name].id
export const about = (part: PartId, name: PartName) => partOf(name) === part

type Shot = { keep: PartName[]; pivot: V3; yaw: number; pitch: number; roll?: number; diagram?: () => Diagram }
const shots: Record<PartId, Shot> = {
  glass: { keep: ['glass', 'border', 'touch', 'screen', 'oled'], pivot: [0, 0, 3.1], yaw: .76, pitch: .14, diagram: strengthen },
  touch: { keep: ['touch', 'screen', 'oled'], pivot: [0, 0, .4], yaw: .16, pitch: .04 },
  screen: { keep: ['screen', 'oled'], pivot: [0, 0, .22], yaw: -.32, pitch: .14 },
  frame: { keep: ['frame', 'screws'], pivot: [0, 0, .5], yaw: -.73, pitch: -.38, roll: -.17, diagram: screws },
  board: { keep: ['board', 'chips', 'bits', 'shield'], pivot: [0, 4.78, .4], yaw: -.31, pitch: -.61, roll: -.14 },
  chip: { keep: ['board', 'chips', 'bits'], pivot: [-.55, 4.05, .64], yaw: .38, pitch: -.85, roll: -.21, diagram: joints },
  camera: { keep: ['camera', 'lens'], pivot: [0, 5.54, -1.05], yaw: Math.PI - .78, pitch: -.31, roll: -.052, diagram: cameraOptics },
  battery: { keep: ['battery'], pivot: [0, -.72, .67], yaw: -.22, pitch: -.19, roll: .035, diagram: battery },
  coil: { keep: ['coil'], pivot: [.71, -.7, -1.4], yaw: Math.PI - .93, pitch: .12, roll: .18, diagram: chargingCoils },
  motor: { keep: ['motor', 'mass', 'motorlid'], pivot: [2.22, -5.75, .38], yaw: -.46, pitch: -.79, roll: -.14, diagram: tremor },
  speaker: { keep: ['speaker', 'speakercone'], pivot: [-2.05, -5.72, .36], yaw: .53, pitch: -.77, roll: -.18, diagram: speaker },
  back: { keep: ['back', 'camera', 'lens'], pivot: [0, 0, -.4], yaw: Math.PI + .58, pitch: .14, roll: .08 },
}

export const spot = (t: number): [number, number] => [.5 + .31 * Math.sin(t * Math.PI * 3.5), .27 + .48 * t]
export const buzz = (t: number) => Math.sin(t * Math.PI * 6)
export const tone = (t: number) => Math.sin(t * Math.PI * 4)

export class Assembly {
  readonly rear = new T.Vector3()
  readonly front = new T.Vector3()
  readonly extra = new T.Box3()
  private corner = new T.Vector3()
  readonly facing: Facing = { yaw: 0, pitch: 0, roll: 0, centre: new T.Vector3(), fill: .91 }
  readonly meshes: T.Mesh[]
  readonly specimens: Specimens
  private finger = { x: 0, y: 0, age: 9 }
  private diagrams = new Map<PartId, Diagram>()
  private lastTouch = -1
  private previous: PartId | null = null
  constructor(private phone: Phone, private screen: Screen, lit: boolean) {
    this.specimens = new Specimens(lit)
    phone.group.add(this.specimens.group)
    this.meshes = PARTS.map(id => phone.parts[id].mesh)
  }
  /** A visitor's own finger takes over from the demonstration. */
  touch(u: number, v: number) { this.finger = { x: u, y: v, age: 0 } }
  get opticAnchors() { return this.diagrams.get('camera')?.anchors }
  /** Only a visible, named surface is a target. A ray behind the camera
   * plate should not pick a hidden magnet on its far side. */
  probe(ray: T.Raycaster): OpticPart | null {
    const d = this.diagrams.get('camera')
    if (!d?.group.visible) return null
    const { camera, lens } = this.phone.parts
    return visibleOptic(ray, d.group, camera.mesh, lens.mesh)
  }
  private pose(pivot: V3, yaw: number, pitch: number, roll: number, fill: number) {
    const v = this.facing
    v.yaw = yaw; v.pitch = pitch; v.roll = roll; v.fill = fill; v.centre.set(...pivot)
  }
  /** Board, lens and motor use the original moving geometry plus just the
   * necessary internals. Build those internals only on first inspection. */
  private detail(id: PartId, l: Live, t: number, dt: number, tall: boolean) {
    const { drive, still } = l
    const p = this.phone.parts, shot = shots[id]
    this.pose(shot.pivot, shot.yaw, shot.pitch, shot.roll ?? 0, .9)
    if (shot.diagram) {
      let d = this.diagrams.get(id)
      if (!d) {
        d = shot.diagram()
        this.diagrams.set(id, d)
        this.phone.group.add(d.group)
      }
      d.group.visible = true
      this.extra.min.set(...d.min); this.extra.max.set(...d.max)
      d.update(drive, t, dt, still, l)
    }
    const u = this.screen.material.uniforms
    switch (id) {
      case 'glass':
        p.glass.mesh.position.z = p.border.mesh.position.z = 5.3
        p.touch.mesh.position.z = .68
        this.facing.yaw = mix(.76, .46, ease(0, .3, drive))
        break
      case 'screen':
        u.uLoupe.value = .18 + .82 * drive
        this.facing.yaw = -.32 + .26 * drive
        break
      case 'touch': {
        const film = p.touch.mesh.material as T.ShaderMaterial
        film.uniforms.uOn.value = 1.65
        film.uniforms.uTime.value = t
        u.uDim.value = .34
        this.finger.age += dt
        const own = this.finger.age < 1.6, [fu, fv] = own ? [this.finger.x, this.finger.y] : spot(drive)
        film.uniforms.uAt.value.set((fu - .5) * 6.7, (fv - .5) * 14.5)
        film.uniforms.uHit.value = own ? 1 : ease(.01, .08, drive)
        if (Math.abs(this.lastTouch - drive) > .004) {
          this.lastTouch = drive
          this.screen.touch(...spot(drive))
        }
        break
      }
      case 'frame':
        p.screws.mesh.position.z = .26 + 3.3 * drive
        this.phone.coats.get('frame')!.marks.uLit.value = .8 * Math.sin(Math.PI * drive)
        break
      case 'camera':
        p.lens.mesh.position.z = -.44 - lensTravel(drive, l.af === 'out', l.seat) - OPTICS_GAP
        this.facing.fill = l.af ? (tall ? 1.10 : 1.14) : 1.04
        break
      case 'board': {
        const m = p.shield.mesh, centre = p.shield.middle
        m.rotation.x = -.3 * drive
        m.position.set(-drive * .42, drive * 1.24 + centre.y * (1 - Math.cos(m.rotation.x)), drive * 2.57 - centre.y * Math.sin(m.rotation.x))
        break
      }
      case 'chip':
        for (const name of ['bits', 'chips'] as const) this.phone.coats.get(name)!.marks.uLift.value = 1.27 * drive
        this.phone.coats.get('board')!.marks.uFall.value = drive
        break
      case 'motor':
        p.motorlid.mesh.position.z = 1.13
        p.motorlid.mesh.position.y = .36
        p.mass.mesh.position.z = .37
        this.phone.coats.get('mass')!.marks.uSpring.value = (still ? 1 : buzz(t)) * .2 * drive
        break
      case 'speaker': {
        const wave = still ? 1 : tone(t)
        p.speakercone.mesh.position.z = .59 + wave * .113 * drive
        break
      }
      case 'coil':
        if (tall) this.facing.roll = 1.1
        break
    }
    if (l.af) this.specimens.hide()
    else this.specimens.update(id, drive, this.facing, tall, t, still, this.extra)
    // Beside the words, the whole board has to fit, or its corner runs under them.
    if (id === 'chip' && !tall) this.extra.expandByPoint(this.corner.set(-3.3, 2.7, .3)).expandByPoint(this.corner.set(3.3, 7, .3))
  }
  update(l: Live, apart: number, book: number, t: number, dt: number, room: Room, hot: PartId | null) {
    const { tall, low, full: clean } = room
    const compact = tall && room.height < 335
    const { phone, screen } = this, inspect = l.mode === 'open' ? l.part : null
    if (this.previous !== inspect) {
      const old = this.previous && this.diagrams.get(this.previous)
      if (old) old.group.visible = false
      this.lastTouch = -1
      this.finger.age = 9
      screen.clearTouches()
      this.specimens.hide()
      this.previous = inspect
    }
    this.extra.makeEmpty()
    this.front.set(-3.93 * book, 0, .28 * book); this.rear.set(3.93 * book, 0, 0)
    phone.group.rotation.set(0, 0, 0)
    phone.group.position.set(0, 0, 0)
    const detail = inspect && shots[inspect], u = screen.material.uniforms
    if (l.mode !== 'pull') {
      u.uFlat.value = u.uBlue.value = u.uLoupe.value = 0
      u.uOn.value = u.uDim.value = 1
    }
    for (const name of PARTS) {
      const layer = layers[name], marks = phone.coats.get(name)!.marks, m = phone.parts[name].mesh
      marks.uSpring.value = marks.uLift.value = 0
      if (l.mode !== 'pull') {
        marks.uLit.value = mix(marks.uLit.value, layer.id === hot ? .68 : 0, 1 - Math.exp(-dt * 14))
        marks.uFall.value = 0
      }
      m.visible = !detail || detail.keep.includes(name)
      m.rotation.set(0, 0, 0)
      m.position.set(0, 0, 0)
      if (detail || !m.visible) continue
      const k = ease(layer.start, layer.finish, apart)
      m.position.copy(layer.front ? this.front : this.rear)
      m.position.z += k * (layer.offset + (tall ? (vertical[name] ?? 0) * (compact ? .68 : 1) : 0))
      if (name === 'camera' || name === 'lens') {
        m.rotation.y = Math.PI * k
        m.position.x -= (tall ? 3.14 : .73) * k
        m.position.y += .86 * k
      }
      if (layer.id === 'motor' || layer.id === 'speaker') {
        const step = ease(.43, .91, apart)
        m.position.y -= 1.48 * step
        if (layer.id === 'motor') m.position.x -= .57 * step
      }
      if (name === 'coil') m.rotation.y = -Math.PI * k
      if (name === 'cable') m.position.x += (tall ? 2.17 : .61) * k
    }
    const film = phone.parts.touch.mesh.material as T.ShaderMaterial
    film.uniforms.uOn.value = .14 + .95 * apart
    film.uniforms.uHit.value = 0
    if (inspect) this.detail(inspect, l, t, dt, tall)
    else if (l.mode === 'pull') {
      this.pose([0, 0, 0], book ? -.078 : .22, -.04, 0, .91)
    } else {
      const [yaw, pitch, roll, z] = !tall ? [.86, -.24, -.05, 2.3]
        : clean ? [.47, -1.1, -.53, 3.34]
        : compact ? [.71, -.95, -.23, 3]
        : [.59, -1.04, -.35, 3.34]
      this.pose([0, 0, z * apart], mix(.42, yaw, apart), mix(-.12, pitch, apart), mix(.07, roll, apart),
        clean ? .94 : l.opening ? .928 : low ? .91 : .875)
    }
  }
  dispose() { this.specimens.dispose(); this.diagrams.forEach(d => disposeDiagram(d.group)); this.diagrams.clear() }
}
