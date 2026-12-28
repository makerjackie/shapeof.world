/** The whole battery as it lies under the seats: lid, tray, four modules and 4,224 cells at their real size, in metres. */
import * as T from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { CELL, CELLS, PACK } from './model'
import { contact, ease, release, rolledMetal, tiles, type Stuff } from './studio'

export const MODULES = 4, ROWS = 11, COLUMNS = CELLS / MODULES / ROWS
const DX = .0216, DZ = .0225, HIGH = CELL.heightMm / 1000, WIDE = .285, FLOOR = .021
/** The module that is lifted out, and the cell that is taken from it. */
const OUT = 3, PICK = { row: ROWS - 1, column: 61 }
const LONG = COLUMNS * DX, LENGTH = LONG + .15, WIDTH = MODULES * WIDE + .13
/** How far the lid stands open at the start, in radians, and where its front edge is then. */
const AJAR = 1.2, RIM = WIDTH / 2 + .045
export const lidEdge = (): [number, number] => [.105 + 2 * RIM * Math.sin(AJAR), -RIM + 2 * RIM * Math.cos(AJAR)]
const cellX = (row: number, column: number) => (column - (COLUMNS - 1) / 2) * DX + (row % 2 ? DX / 4 : -DX / 4), cellZ = (row: number) => (row - (ROWS - 1) / 2) * DZ
const moduleZ = (k: number) => (k - (MODULES - 1) / 2) * WIDE
/** How far the module has come out of the tray, and the cell out of the module, `d` steps into the battery. */
const rise = (d: number) => ({ y: .5 * ease(1.05, 1.85, d), z: .28 * ease(1.05, 1.85, d) })
export const moduleAt = (d: number): [number, number, number] => { const { y, z } = rise(d); return [0, FLOOR + y + HIGH / 2, moduleZ(OUT) + z] }
export const cellAt = (d: number): [number, number, number] => { const { y, z } = rise(d), up = ease(2.08, 2.85, d); return [cellX(PICK.row, PICK.column), FLOOR + y + .118 * up, moduleZ(OUT) + z + cellZ(PICK.row) + .085 * up] }

/** Gathers shapes by material, so that a thousand parts are a handful of draws. */
class Kit {
  private parts = new Map<T.Material, T.BufferGeometry[]>()
  add(material: T.Material, shape: T.BufferGeometry, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) {
    const g = shape.index ? shape.toNonIndexed() : shape.clone(); shape.dispose(); for (const n of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(n)) g.deleteAttribute(n)
    g.applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(rx, ry, rz)).setPosition(x, y, z)); const list = this.parts.get(material) ?? []; list.push(g); this.parts.set(material, list); return this
  }
  build(into: T.Object3D, shade = true) { for (const [material, list] of this.parts) { const mesh = new T.Mesh(mergeGeometries(list), material); list.forEach(g => g.dispose()); mesh.castShadow = mesh.receiveShadow = shade; into.add(mesh) } }
}
const box = (x: number, y: number, z: number, r = .004) => new RoundedBoxGeometry(x, y, z, 3, Math.min(r, x / 2.01, y / 2.01, z / 2.01))
const rod = (r: number, h: number, n = 20) => new T.CylinderGeometry(r, r, h, n)

/** One of the small cells that fill a module: a can, a ring, a button. The sides go dark towards the bottom, where no light gets in. */
function smallCell(sides: number) {
  const R = CELL.canMm / 2000, line: Array<[number, number, number]> = [[R, 0, .05], [R, HIGH * .55, .16], [R, HIGH * .9, .62], [R * .985, HIGH * .925, .5], [R, HIGH * .95, .95], [R * .985, HIGH * .994, 1], [R * .86, HIGH, 1], [R * .84, HIGH * .985, -1], [R * .6, HIGH * .985, -1], [R * .57, HIGH * 1.004, 1], [R * .52, HIGH * 1.012, 1], [0, HIGH * 1.012, 1]]
  const g = new T.LatheGeometry(line.map(([x, y]) => new T.Vector2(x, y)), sides), n = g.getAttribute('position').count, tint = new Float32Array(n * 3)
  for (let k = 0; k < n; k++) { const v = line[k % line.length][2]; tint.set(v < 0 ? [.045, .075, .11] : [v, v * 1.005, v * 1.01], k * 3) }
  g.setAttribute('color', new T.BufferAttribute(tint, 3)); return g
}

function label() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256; const g = c.getContext('2d')!
  g.fillStyle = '#f4f5f4'; g.fillRect(0, 0, 512, 256); g.fillStyle = '#f3b414'; g.fillRect(0, 0, 176, 256); g.strokeStyle = '#16191c'; g.lineWidth = 12; g.lineJoin = 'round'
  g.beginPath(); g.moveTo(88, 62); g.lineTo(152, 178); g.lineTo(24, 178); g.closePath(); g.stroke(); g.fillStyle = '#16191c'; g.beginPath(); g.moveTo(94, 92); g.lineTo(70, 138); g.lineTo(87, 138); g.lineTo(80, 168); g.lineTo(108, 124); g.lineTo(91, 124); g.closePath(); g.fill()
  g.font = '600 42px system-ui'; g.fillText('HIGH VOLTAGE', 202, 78, 290); g.font = '400 27px system-ui'; g.fillText('Li-ion  96s44p', 202, 130); g.fillText('346 V   76 kWh', 202, 170); g.fillRect(202, 200, 280, 5)
  const map = new T.CanvasTexture(c); map.colorSpace = T.SRGBColorSpace; map.anisotropy = 8; return map
}

export class Pack {
  readonly scene = new T.Scene()
  private lid = new T.Group()
  private modules: T.Group[] = []
  private sticker: T.Texture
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
    const front = LENGTH / 2 + .03
    for (const z of [-.17, -.09]) { tray.add(s.plastic, box(.05, .056, .058, .008), front + .02, .056, z); tray.add(s.cable, box(.036, .044, .046, .012), front + .058, .056, z); tray.add(s.cable, new T.TubeGeometry(new T.CatmullRomCurve3([[.07, .056], [.13, .056], [.2, .04], [.29, .016], [.4, .0125], [.7, .0125], [1.1, .0125], [1.7, .0125], [2.6, .0125]].map(([x, y]) => new T.Vector3(front + x, y, z + (z < -.1 ? -.2 : -.09) * (x - .07) ** 1.5 + .05 * Math.sin((x - .07) * 2.4)))), 120, .0125, 14), 0, 0, 0); tray.add(s.plastic, new T.TorusGeometry(.0135, .003, 8, 20), front + .09, .056, z, 0, Math.PI / 2) }
    for (const z of [.13, .2]) { tray.add(s.white, rod(.017, .05), front + .02, .05, z, 0, 0, Math.PI / 2); tray.add(s.plastic, new T.TorusGeometry(.0185, .0045, 10, 24), front + .036, .05, z, 0, Math.PI / 2) }
    tray.build(pack)

    // Modules. Every group of 44 cells shares a pair of copper strips; the strips hand the current to the next group.
    const small = smallCell(light ? 14 : 22), metal = new T.MeshPhysicalMaterial({ color: 0xffffff, metalness: .92, roughness: .25, vertexColors: true, envMap: s.steel.envMap, envMapIntensity: .8 }), at = new T.Matrix4(), turn = new T.Quaternion(), up = new T.Vector3(0, 1, 0), one = new T.Vector3(1, 1, 1)
    // Far away a cell is a few pixels wide. Its bright rim and dark ring then melt into one tone, or four thousand of them would glitter.
    metal.onBeforeCompile = shader => {
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vCell;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvCell = position;')
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vCell;').replace('#include <color_fragment>', `#include <color_fragment>
float coarse = smoothstep(.0005, .0022, max(length(dFdx(vCell.xz)), length(dFdy(vCell.xz)))) * step(${(HIGH * .93).toFixed(4)}, vCell.y); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.46, .48, .51), .88 * coarse);`).replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nvec3 skyward = normalize((viewMatrix * vec4(0., 1., 0., 0.)).xyz); normal = mix(normal, skyward, .85 * coarse); normal = dot(normal, normal) > 1e-4 ? normalize(normal) : skyward;')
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

    // The lid: pressed sheet with four low ridges, screwed down all round.
    const lid = new Kit(), Y = .108
    lid.add(s.paint, box(LENGTH + .056, .006, WIDTH + .09, .003), 0, Y, 0); lid.add(s.paint, box(LENGTH - .03, .018, WIDTH - .02, .009), 0, Y + .008, 0)
    for (let k = 0; k < MODULES; k++) for (const [x, l] of [[-.545, .98], [.545, .98]]) { lid.add(s.paint, box(l, .012, WIDE - .075, .006), x, Y + .0195, moduleZ(k)); lid.add(s.paint, box(l - .09, .007, WIDE - .15, .0035), x, Y + .026, moduleZ(k)) }
    for (let n = 0; n < 74; n++) { const w = LENGTH + .02, h = WIDTH + .05, t = n / 74 * 2 * (w + h), [x, z] = t < w ? [t - w / 2, -h / 2] : t < w + h ? [w / 2, t - w - h / 2] : t < 2 * w + h ? [w / 2 - (t - w - h), h / 2] : [-w / 2, h / 2 - (t - 2 * w - h)]; lid.add(s.steel, rod(.0062, .006, 6), x, Y + .005, z, 0, n); lid.add(s.steel, rod(.0085, .0014, 16), x, Y + .0035, z) }
    // From below: four shallow panels and the black seal that runs round the edge.
    const under = rolledMetal(s.paint, .5, .07); for (let k = 0; k < MODULES; k++) for (const x of [-.545, .545]) lid.add(under, box(1.0, .008, WIDE - .05, .004), x, Y - .0045, moduleZ(k))
    for (const side of [-1, 1]) { lid.add(s.plastic, box(LENGTH + .02, .006, .014, .002), 0, Y - .004, side * (WIDTH / 2 + .012)); lid.add(s.plastic, box(.014, .006, WIDTH + .03, .002), side * (LENGTH / 2 + .004), Y - .004, 0) }
    lid.build(this.lid); for (const m of this.lid.children) if ((m as T.Mesh).material === under) m.userData.own = under; this.sticker = label()
    const tag = new T.MeshPhysicalMaterial({ map: this.sticker, roughness: .5, envMap: s.paint.envMap }), plate = new T.Mesh(new T.PlaneGeometry(.2, .1).rotateX(-Math.PI / 2).rotateY(0), tag); plate.position.set(LENGTH / 2 - .22, Y + .0302, moduleZ(3)); plate.userData.own = tag; plate.receiveShadow = true; this.lid.add(plate); pack.add(this.lid)

    this.scene.add(contact(LENGTH + .02, WIDTH + .06, .045, .5)); const floor = new T.Mesh(new T.PlaneGeometry(9, 9).rotateX(-Math.PI / 2), new T.ShadowMaterial({ color: 0x32414e, opacity: .34 })); floor.receiveShadow = true; floor.userData.own = floor.material; this.scene.add(floor, tiles(.6, 2.5))
    const sun = this.sun = new T.DirectionalLight(0xfffbf4, 2.5); sun.position.set(-1.3, 2.7, 1.1); sun.castShadow = true; sun.shadow.mapSize.setScalar(light ? 1024 : 2048); sun.shadow.radius = 5; sun.shadow.bias = -.0004; sun.shadow.normalBias = .004; sun.shadow.autoUpdate = false
    Object.assign(sun.shadow.camera, { left: -1.7, right: 1.7, top: 1.5, bottom: -1.5, near: .5, far: 6 }); this.scene.add(sun)
  }
  /** Sets every part where it belongs `d` steps into the battery. */
  set(d: number) {
    if (d === this.was) return; this.was = d; this.sun.shadow.needsUpdate = true
    // The lid turns about its far edge, then leaves.
    const lift = ease(.1, .95, d), tilt = AJAR + .35 * lift, edge = -RIM, Y = .105; this.lid.rotation.x = -tilt; this.lid.position.set(-.1 * lift, Y - Y * Math.cos(tilt) - edge * Math.sin(tilt) + 1.1 * lift ** 1.4, edge - edge * Math.cos(tilt) + Y * Math.sin(tilt) - .5 * lift ** 1.5); this.lid.visible = d < .97
    const { y, z } = rise(d), out = this.modules[OUT]; out.position.set(0, FLOOR + y, moduleZ(OUT) + z);
  }
  dispose() { this.sun.shadow.dispose(); release(this.scene); this.sticker.dispose() }
}
