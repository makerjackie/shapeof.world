/** The whole battery as it lies under the seats: tray, four modules and 4,224 cells at their real size, in metres. The lid is left out. */
import * as T from 'three'
import { Car, RIDE } from './car'
import { box, Kit, rod } from './kit'
import { CELL, CELLS, PACK } from './model'
import { contact, ease, release, tiles, type Stuff } from './studio'

export const MODULES = 4, ROWS = 11, COLUMNS = CELLS / MODULES / ROWS
const DX = .0216, DZ = .0225, HIGH = CELL.heightMm / 1000, WIDE = .285, FLOOR = .021
/** The module that is lifted out, and the cell that is taken from it. */
const OUT = 3, PICK = { row: ROWS - 1, column: 61 }
const LONG = COLUMNS * DX, LENGTH = LONG + .15, WIDTH = MODULES * WIDE + .13
const cellX = (row: number, column: number) => (column - (COLUMNS - 1) / 2) * DX + (row % 2 ? DX / 4 : -DX / 4), cellZ = (row: number) => (row - (ROWS - 1) / 2) * DZ
const moduleZ = (k: number) => (k - (MODULES - 1) / 2) * WIDE
/** How far the module has come out of the tray, and the cell out of the module, `d` steps into the battery. */
const rise = (d: number) => ({ y: .5 * ease(1.05, 1.85, d), z: .28 * ease(1.05, 1.85, d) })
export const moduleAt = (d: number): [number, number, number] => { const { y, z } = rise(d); return [0, FLOOR + y + HIGH / 2, moduleZ(OUT) + z] }
export const cellAt = (d: number): [number, number, number] => { const { y, z } = rise(d), up = ease(2.08, 2.85, d); return [cellX(PICK.row, PICK.column), FLOOR + y + .118 * up, moduleZ(OUT) + z + cellZ(PICK.row) + .085 * up] }

/** One of the small cells that fill a module: a can, a ring, a button. The sides go dark towards the bottom, where no light gets in. */
function smallCell(sides: number) {
  const R = CELL.canMm / 2000, line: Array<[number, number, number]> = [[R, 0, .05], [R, HIGH * .55, .16], [R, HIGH * .9, .62], [R * .985, HIGH * .925, .5], [R, HIGH * .95, .95], [R * .985, HIGH * .994, 1], [R * .86, HIGH, 1], [R * .84, HIGH * .985, -1], [R * .6, HIGH * .985, -1], [R * .57, HIGH * 1.004, 1], [R * .52, HIGH * 1.012, 1], [0, HIGH * 1.012, 1]]
  const g = new T.LatheGeometry(line.map(([x, y]) => new T.Vector2(x, y)), sides), n = g.getAttribute('position').count, tint = new Float32Array(n * 3)
  for (let k = 0; k < n; k++) { const v = line[k % line.length][2]; tint.set(v < 0 ? [.045, .075, .11] : [v, v * 1.005, v * 1.01], k * 3) }
  g.setAttribute('color', new T.BufferAttribute(tint, 3)); return g
}

export class Pack {
  readonly scene = new T.Scene()
  private car: Car
  /** The road and the shadows on it. In the car the battery hangs above it; then it is let down. */
  private road = new T.Group()
  private leads = new T.Group()
  /** 1 while the car is round the battery: the cells are tinted with the red of the lithium in them, so that the eye finds them. */
  private here = { value: 1 }
  private shade: T.Mesh<T.BufferGeometry, T.ShaderMaterial>
  private modules: T.Group[] = []
  private sun: T.DirectionalLight
  private was = -1
  constructor(s: Stuff, light: boolean) {
    const tray = new Kit(), pack = new T.Group(); this.scene.add(pack)
    // Tray: floor, a frame of drawn aluminium, beams between the modules, ears that bolt to the car.
    tray.add(s.frame, box(LENGTH, .008, WIDTH), 0, .006, 0)
    for (const side of [-1, 1]) {
      tray.add(s.frame, box(LENGTH + .05, .098, .046, .007), 0, .051, side * (WIDTH / 2 + .02)); tray.add(s.frame, box(.046, .098, WIDTH, .007), side * (LENGTH / 2 + .003), .051, 0)
      tray.add(s.plastic, box(LENGTH + .052, .0035, .0475, .001), 0, .066, side * (WIDTH / 2 + .02)); tray.add(s.plastic, box(.0475, .0035, WIDTH + .002, .001), side * (LENGTH / 2 + .003), .066, 0); tray.add(s.plastic, box(LENGTH + .03, .006, .012, .002), 0, .102, side * (WIDTH / 2 + .02)); tray.add(s.plastic, box(.012, .006, WIDTH + .03, .002), side * (LENGTH / 2 + .003), .102, 0)
      for (let k = 0; k < 7; k++) { const x = (k - 3) * LENGTH / 6.6; tray.add(s.frame, box(.085, .02, .052, .008), x, .028, side * (WIDTH / 2 + .064)); tray.add(s.steel, rod(.0125, .012, 6), x, .043, side * (WIDTH / 2 + .07)); tray.add(s.plastic, rod(.0165, .003), x, .039, side * (WIDTH / 2 + .07)) }
    }
    for (let k = 1; k < MODULES; k++) tray.add(s.frame, box(LONG + .06, .062, .016, .003), 0, .04, moduleZ(k) - WIDE / 2)
    // Front end: the orange high-voltage plugs, two pipes for the coolant and the box that measures every group.
    const front = LENGTH / 2 + .03, leads = new Kit()
    for (const z of [-.17, -.09]) { tray.add(s.plastic, box(.05, .056, .058, .008), front + .02, .056, z); tray.add(s.cable, box(.036, .044, .046, .012), front + .058, .056, z); leads.add(s.cable, new T.TubeGeometry(new T.CatmullRomCurve3([[.07, .056], [.13, .056], [.2, .04], [.29, .016], [.4, .0125], [.7, .0125], [1.1, .0125], [1.7, .0125], [2.6, .0125]].map(([x, y]) => new T.Vector3(front + x, y, z + (z < -.1 ? -.2 : -.09) * (x - .07) ** 1.5 + .05 * Math.sin((x - .07) * 2.4)))), 120, .0125, 14), 0, 0, 0); tray.add(s.plastic, new T.TorusGeometry(.0135, .003, 8, 20), front + .09, .056, z, 0, Math.PI / 2) }
    for (const z of [.13, .2]) { tray.add(s.white, rod(.017, .05), front + .02, .05, z, 0, 0, Math.PI / 2); tray.add(s.plastic, new T.TorusGeometry(.0185, .0045, 10, 24), front + .036, .05, z, 0, Math.PI / 2) }
    tray.build(pack); leads.build(this.leads); pack.add(this.leads)

    // Modules. Every group of 44 cells shares a pair of copper strips; the strips hand the current to the next group.
    const small = smallCell(light ? 14 : 22), metal = new T.MeshPhysicalMaterial({ color: 0xffffff, metalness: .92, roughness: .25, vertexColors: true, envMap: s.steel.envMap, envMapIntensity: .8 }), at = new T.Matrix4(), turn = new T.Quaternion(), up = new T.Vector3(0, 1, 0), one = new T.Vector3(1, 1, 1)
    // Far away a cell is a few pixels wide. Its bright rim and dark ring then melt into one tone, or four thousand of them would glitter.
    metal.onBeforeCompile = shader => {
      shader.uniforms.uHere = this.here
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vCell;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvCell = position;')
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vCell; uniform float uHere;').replace('#include <color_fragment>', `#include <color_fragment>
float coarse = smoothstep(.0005, .0022, max(length(dFdx(vCell.xz)), length(dFdy(vCell.xz)))) * step(${(HIGH * .93).toFixed(4)}, vCell.y); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.46, .48, .51), .95 * coarse); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.80, .012, .07), uHere * .92);`).replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor *= 1. - .8 * uHere; roughnessFactor = mix(roughnessFactor, .5, max(coarse, uHere));').replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nvec3 skyward = normalize((viewMatrix * vec4(0., 1., 0., 0.)).xyz); normal = mix(normal, skyward, .97 * coarse); normal = dot(normal, normal) > 1e-4 ? normalize(normal) : skyward;')
    }
    for (let k = 0; k < MODULES; k++) {
      const kit = new Kit(), group = new T.Group(); group.position.set(0, FLOOR, moduleZ(k)); pack.add(group); this.modules.push(group)
      const w = ROWS * DZ + .012
      kit.add(s.frame, box(LONG + .03, .006, w + .008, .002), 0, -.004, 0); for (const side of [-1, 1]) { kit.add(s.frame, box(LONG + .03, .04, .0025, .001), 0, .015, side * (w / 2 + .002)); kit.add(s.plastic, box(.018, HIGH + .004, w + .004, .003), side * (LONG / 2 + .018), HIGH / 2, 0); kit.add(s.copper, box(.016, .005, .05, .0015), side * (LONG / 2 + .021), HIGH + .005, (k % 2 ? 1 : -1) * side * w * .32); kit.add(s.steel, rod(.0055, .006, 6), side * (LONG / 2 + .021), HIGH + .0095, (k % 2 ? 1 : -1) * side * w * .32) }
      for (let c = 0; c <= COLUMNS / 4; c++) kit.add(s.copper, box(.0052, .0016, w - .006, .0007), (c - COLUMNS / 8) * DX * 4, HIGH + .0022, 0)
      // A flat pipe winds between the rows and carries the heat away.
      for (let r = 1; r < ROWS; r += 2) {
        const pts = Array.from({ length: COLUMNS * 2 + 1 }, (_, n) => new T.Vector2((n / 2 - COLUMNS / 2) * DX, (r - ROWS / 2 + .5) * DZ - DZ / 2 + Math.cos(n * Math.PI) * .0016)), g = new T.BufferGeometry(), pos: number[] = [], nor: number[] = [], uv: number[] = []
        for (let n = 0; n + 1 < pts.length; n++) { const a = pts[n], b = pts[n + 1], nx = -(b.y - a.y), nz = b.x - a.x, l = Math.hypot(nx, nz), t = .0011, y0 = HIGH * .45, y1 = HIGH * .985; for (const q of [[a, y1, -t], [a, y1, t], [b, y1, t], [a, y1, -t], [b, y1, t], [b, y1, -t]] as Array<[T.Vector2, number, number]>) { pos.push(q[0].x, q[1], q[0].y + q[2]); nor.push(0, 1, 0); uv.push(0, 0) } for (const side of [-1, 1]) for (const q of (side > 0 ? [[a, y0], [b, y0], [b, y1], [a, y0], [b, y1], [a, y1]] : [[b, y0], [a, y0], [a, y1], [b, y0], [a, y1], [b, y1]]) as Array<[T.Vector2, number]>) { pos.push(q[0].x, q[1], q[0].y + t * side); nor.push(nx / l * side, 0, nz / l * side); uv.push(0, 0) } }
        g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); kit.add(s.blue, g, 0, 0, 0)
      }
      kit.build(group)
      const cells = new T.InstancedMesh(small, metal, ROWS * COLUMNS - (k === OUT ? 1 : 0)); let n = 0
      for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLUMNS; c++) { if (k === OUT && r === PICK.row && c === PICK.column) continue; turn.setFromAxisAngle(up, (r * 7 + c * 3) % 6); cells.setMatrixAt(n++, at.compose(new T.Vector3(cellX(r, c), 0, cellZ(r)), turn, one)) }
      cells.receiveShadow = true; cells.frustumCulled = false; if (!k) cells.userData.own = metal; group.add(cells)
    }

    this.shade = contact(LENGTH + .02, WIDTH + .06, .045, .5); const floor = new T.Mesh(new T.PlaneGeometry(9, 9).rotateX(-Math.PI / 2), new T.ShadowMaterial({ color: 0x32414e, opacity: .34 })); floor.receiveShadow = true; floor.userData.own = floor.material; this.road.add(this.shade, floor, tiles(.6, 2.5)); this.scene.add(this.road)
    this.car = new Car(s, light); this.scene.add(this.car.group)
    const sun = this.sun = new T.DirectionalLight(0xfffbf4, 2.5); sun.position.set(-1.3, 2.7, 1.1); sun.castShadow = true; sun.shadow.mapSize.setScalar(light ? 1024 : 2048); sun.shadow.radius = 5; sun.shadow.bias = -.0004; sun.shadow.normalBias = .004; sun.shadow.autoUpdate = false
    Object.assign(sun.shadow.camera, { left: -1.7, right: 1.7, top: 1.5, bottom: -1.5, near: .5, far: 6 }); this.scene.add(sun)
  }
  /** With the car round it, or on its own. */
  dress(on: boolean) { this.car.group.visible = on; this.leads.visible = !on }
  /** Sets every part where it belongs `d` steps into the battery. */
  set(d: number) {
    if (d === this.was) return; this.was = d; this.sun.shadow.needsUpdate = true
    const road = -RIDE * (1 - ease(.12, .62, d)); this.road.position.y = road; this.car.set(d, road); this.here.value = 1 - ease(.3, .95, d); (this.shade.material.uniforms.uBy as T.IUniform<number>).value = .5 * ease(.1, .6, d)
    const { y, z } = rise(d), out = this.modules[OUT]; out.position.set(0, FLOOR + y, moduleZ(OUT) + z);
  }
  dispose() { this.sun.shadow.dispose(); release(this.scene) }
}
