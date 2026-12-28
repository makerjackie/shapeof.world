import * as T from 'three'
import { mat } from './kit'
import { plan, RISE } from './plan'
import { random } from './campus/seed'
import { clockwork } from './windows'

const [X0, X1, Z0, Z1] = plan.site as [number, number, number, number]
const PAVEMENT = 5, STREET = 17
type Box = [x: number, y: number, z: number, w: number, h: number, d: number]

/** Walls with rows of windows, drawn in the shader. The town keeps its power when the compound loses it. */
function townWalls() {
  const m = new T.MeshStandardMaterial({ color: 0xffffff, roughness: .82, metalness: .02 })
  m.userData.noBatch = true
  m.onBeforeCompile = s => {
    s.uniforms.uHour = clockwork.hour
    s.uniforms.uDark = clockwork.dark
    s.vertexShader = `varying vec3 vSpot, vFace;
varying float vSeed;
` + s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
  vec3 size = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
  vSpot = (position + vec3(.5, .5, .5)) * size;
  vFace = normal;
  vSeed = fract(instanceMatrix[3].x * .137 + instanceMatrix[3].z * .071);`)
    s.fragmentShader = `varying vec3 vSpot, vFace;
varying float vSeed;
uniform float uHour, uDark;
float chance(vec2 p) { return fract(sin(dot(p, vec2(12.99, 78.23)) + vSeed * 91.) * 43758.5); }
` + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
  float side = step(abs(vFace.y), .5);
  vec2 grid = vec2(abs(vFace.x) > .5 ? vSpot.z : vSpot.x, vSpot.y) / vec2(3.5 + vSeed, 3.05);
  vec2 cell = floor(grid), f = fract(grid);
  vec2 blur = fwidth(grid);
  float sharp = clamp(1.25 - max(blur.x, blur.y) * 1.5, 0., 1.);
  // Punched windows, long bands of glass, or tall narrow ones, one kind to a building.
  float kind = fract(vSeed * 7.3), lean = kind < .4 ? .17 : kind < .72 ? .035 : .29, sill = kind < .4 ? .32 : kind < .72 ? .36 : .14;
  float pane = smoothstep(lean - blur.x, lean + blur.x, f.x) * (1. - smoothstep(1. - lean - blur.x, 1. - lean + blur.x, f.x))
    * smoothstep(sill - blur.y, sill + blur.y, f.y) * (1. - smoothstep(.84 - blur.y, .84 + blur.y, f.y));
  pane = mix(.38, pane, sharp) * side * step(.5, cell.y);
  float a = chance(cell), b = chance(cell + 7.3);
  float late = uHour < 4. ? uHour + 24. : uHour;
  float on = step(17.9 + a * 2.2, late) * step(late, 21.4 + b * 3.2) * step(.40, chance(cell + 3.1));
  on = max(on, step(5.5 + a * 1.3, uHour) * step(uHour, 6.6 + b * 1.2) * step(.5, chance(cell + 1.7)));
  float lit = mix(on, .4 * step(17.9, late) * step(late, 24.), 1. - sharp);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.10, .15, .19), pane * .82);
  float slab = side * (1. - smoothstep(.0, .06 + blur.y, f.y)) * sharp;
  diffuseColor.rgb *= 1. - .16 * slab;`).replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
  totalEmissiveRadiance += mix(vec3(1., .60, .27), vec3(1., .82, .58), b) * lit * pane * mix(.14, .40, uDark);`)
  }
  return m
}

/** Haze that lies in the streets, thicker away from the wall and thinner with height,
 * so the compound is always the clearest thing in the picture. */
function hazy(m: T.MeshStandardMaterial, key = '') {
  const before = m.onBeforeCompile.bind(m)
  m.onBeforeCompile = (s, gl) => {
    before(s, gl)
    s.uniforms.uHaze = clockwork.haze
    s.fragmentShader = `uniform float uHaze;
` + s.fragmentShader.replace('#include <fog_fragment>', `#include <fog_fragment>
  vec3 spot = cameraPosition - vViewPosition * mat3(viewMatrix);
  vec2 away = max(abs(spot.xz - vec2(${((X0 + X1) / 2).toFixed(2)}, ${((Z0 + Z1) / 2).toFixed(2)})) - vec2(${((X1 - X0) / 2).toFixed(2)}, ${((Z1 - Z0) / 2).toFixed(2)}), 0.);
  float veil = uHaze * smoothstep(8., 170., length(away)) * mix(1., .56, smoothstep(6., 90., spot.y));
  gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, veil);`)
  }
  m.customProgramCacheKey = () => 'haze' + key
  return m
}

/** The town around the compound: pavements, a street on all four sides, and
 * buildings that fade into the haze. Low to the south and east, where the viewer stands. */
export function outskirts(small: boolean) {
  const root = new T.Group()
  const rnd = random(8123)
  const boxes = (list: (Box | [...Box, number])[], material: T.Material, shadows = true) => {
    const m = new T.InstancedMesh(new T.BoxGeometry(), material, list.length), local = new T.Matrix4(), c = new T.Color()
    list.forEach(([x, y, z, w, h, d, tint], i) => {
      m.setMatrixAt(i, local.makeScale(w, h, d).setPosition(x, y, z))
      if (tint !== undefined) m.setColorAt(i, c.setHex(tint))
    })
    m.receiveShadow = true
    m.castShadow = shadows
    m.computeBoundingSphere()
    root.add(m)
    return m
  }
  // The ground stops at the edge of the site, so the garden can be lifted out of it.
  const outer = new T.Shape([[-1400, -1400], [1400, -1400], [1400, 1400], [-1400, 1400]].map(([x, z]) => new T.Vector2(x, -z)))
  outer.holes.push(new T.Path([[X0, Z0], [X1, Z0], [X1, Z1], [X0, Z1]].map(([x, z]) => new T.Vector2(x, -z))))
  const ground = new T.Mesh(new T.ShapeGeometry(outer), hazy(mat(0xb9b6a6, .95, 0)))
  ground.rotation.x = -Math.PI / 2
  ground.position.y = -.1
  ground.receiveShadow = true
  root.add(ground)
  const flat: [...Box, number][] = [], cx = (X0 + X1) / 2, cz = (Z0 + Z1) / 2, w = X1 - X0, d = Z1 - Z0
  // Two pavements and the carriageway between them, as four overlapping bands per ring.
  const ring = (from: number, width: number, y: number, tint: number) => {
    const a = from + width / 2
    for (const s of [-1, 1]) {
      flat.push([cx, y, cz + s * (d / 2 + a), w + 2 * (from + width), .12, width, tint])
      flat.push([cx + s * (w / 2 + a), y, cz, width, .12, d + 2 * from, tint])
    }
  }
  ring(0, PAVEMENT, -.05, 0xc9c1b1)
  ring(PAVEMENT, STREET, -.13, 0x5f666a)
  ring(PAVEMENT + STREET, 5, -.05, 0xc4bdae)
  for (const s of [-1, 1]) {
    const mid = PAVEMENT + STREET / 2
    for (let x = X0 - 8; x < X1 + 8; x += 6.2) flat.push([x, -.066, cz + s * (d / 2 + mid), 3, .01, .16, 0xece5d2])
    for (let z = Z0 - 8; z < Z1 + 8; z += 6.2) flat.push([cx + s * (w / 2 + mid), -.066, z, .16, .01, 3, 0xece5d2])
  }

  // The wall of the compound: brick piers, a low plinth and railings, with a gap at each road.
  const wall: [...Box, number][] = [], rails: Box[] = []
  const gate = (x: number, z: number) => z > 0 ? [[-46, -35.5], [-20, -11], [28, 37]].some(([a, b]) => x > a && x < b) : x > 50 && x < 60
  const fence = (along: boolean, at: number, from: number, to: number) => {
    for (let p = from; p < to; p += 4) {
      const mid = p + 2
      if (along && gate(mid, at)) continue
      const put = (o: number, y: number, len: number, h: number, thick: number): Box => along ? [p + o, y, at, len, h, thick] : [at, y, p + o, thick, h, len]
      wall.push([...put(0, 1.12, .52, 2.24, .52), 0xb9785a], [...put(0, 2.29, .64, .12, .64), 0xdcd3c2])
      wall.push([...put(2, .3, 3.5, .6, .3), 0xb9785a], [...put(2, .63, 3.5, .07, .38), 0xdcd3c2])
      rails.push(put(2, 1.92, 3.5, .06, .05), put(2, .92, 3.5, .06, .05))
      if (!small) for (let k = 0; k < 15; k++) rails.push(put(.36 + k * .235, 1.42, .035, 1.2, .035))
    }
  }
  const e = .35
  fence(true, Z1 - e, X0 + .4, X1 - .4); fence(true, Z0 + e, X0 + .4, X1 - .4)
  fence(false, X0 + e, Z0 + .4, Z1 - .4); fence(false, X1 - e, Z0 + .4, Z1 - .4)
  // Main gate on the south side: two piers, a canopy and a lodge.
  for (const x of [-20.4, -10.6]) wall.push([x, 2.5, 53.2, 1.5, 5, 1.7, 0xd9cfbd], [x, .6, 53.2, 1.62, 1.2, 1.82, 0xa66a4e])
  wall.push([-15.5, 5.35, 53.2, 13.6, .8, 3.4, 0x6d5140], [-15.5, 5.84, 53.2, 14.2, .18, 4, 0xdcd3c2])
  wall.push([-8, 1.5, 51.6, 3, 3, 2.8, 0xe5ddcd], [-8, 3.08, 51.6, 3.6, .2, 3.4, 0x6d5140], [-8, 1.7, 53.02, 2.2, 1.2, .06, 0x40606a])
  const walls = boxes(wall, mat(0xffffff, .8, 0))
  const railings = boxes(rails, mat(0x3f4a4c, .5, .3))

  // Earth around the car park, seen when the garden is lifted.
  const [gx0, gx1, gz0, gz1] = plan.garage as [number, number, number, number]
  const earth: [...Box, number][] = []
  const soil = (x0: number, x1: number, z0: number, z1: number) => {
    for (const [top, bottom, tint] of [[-1.02, -1.5, 0x8d6c4c], [-1.5, -3.1, 0xa57e58], [-3.1, -6.4, 0xb79a78]])
      earth.push([(x0 + x1) / 2, (top + bottom) / 2, (z0 + z1) / 2, x1 - x0, top - bottom, z1 - z0, tint])
  }
  soil(X0, X1, Z0, gz0 - .16); soil(X0, X1, gz1 + .16, Z1); soil(X0, gx0 - .16, gz0 - .16, gz1 + .16); soil(gx1 + .16, X1, gz0 - .16, gz1 + .16)
  for (const s of [-1, 1]) {
    earth.push([cx, -.6, cz + s * (d / 2 + .2), w + .8, .95, .4, 0x7d6245])
    earth.push([cx + s * (w / 2 + .2), -.6, cz, .4, .95, d, 0x7d6245])
  }
  boxes(earth, mat(0xffffff, .96, 0))

  // Blocks of the town. Slabs and towers to the north and west, shops and old walk-ups in front.
  const town: [...Box, number][] = [], crowns: [...Box, number][] = []
  const tones = [0xd9cfbf, 0xc8bba6, 0xb7b6ad, 0xd3c5b0, 0xc2a98f, 0xaeb4b3, 0xded6c8, 0xb99a84, 0xcfc9bb]
  const trees: [number, number, number][] = []
  const margin = PAVEMENT + STREET + 5, CELL_X = 57, CELL_Z = 52
  // The street grid of the town. Its lines meet the ring road or run past it.
  const inX = w / 2 + PAVEMENT + STREET, inZ = d / 2 + PAVEMENT + STREET, REACH = 640
  const lane = (along: boolean, at: number, from: number, to: number) => {
    const mid = (from + to) / 2, len = to - from
    flat.push(along ? [cx + mid, -.1, cz + at, len, .08, 13, 0x656c70] : [cx + at, -.1, cz + mid, 13, .08, len, 0x656c70])
  }
  for (let i = -11; i <= 11; i++) {
    const x = (i + .5) * CELL_X, z = (i + .5) * CELL_Z
    if (Math.abs(x) > inX) lane(false, x, -REACH, REACH)
    else for (const s of [-1, 1]) lane(false, x, s < 0 ? -REACH : inZ, s < 0 ? -inZ : REACH)
    if (Math.abs(z) > inZ) lane(true, z, -REACH, REACH)
    else for (const s of [-1, 1]) lane(true, z, s < 0 ? -REACH : inX, s < 0 ? -inX : REACH)
  }
  for (let gx = -11; gx <= 11; gx++) for (let gz = -11; gz <= 11; gz++) {
    let x = gx * CELL_X + (rnd() - .5) * 6, z = gz * CELL_Z + (rnd() - .5) * 6
    let pw = 25 + rnd() * 13, pd = 15 + rnd() * 11
    const a = rnd(), b = rnd(), tint = tones[Math.floor(rnd() * tones.length)]
    const overX = w / 2 + margin + pw / 2 - Math.abs(x), overZ = d / 2 + margin + pd / 2 - Math.abs(z)
    const front = overX > 0 && overZ > 0
    if (front) {
      // The first row across the street: narrow plots with shops, pushed back until they clear the pavement.
      if (Math.min(overX, overZ) > 26) continue
      if (overX < overZ) { pw = 17; x = Math.sign(x) * (w / 2 + margin + 9.5); pd = 30 + b * 8 }
      else { pd = 14; z = Math.sign(z) * (d / 2 + margin + 8); pw = 30 + b * 9 }
    }
    const near = z > 0 && x > -140 || x > 60 && z > -60, far = Math.hypot(x, z)
    const h = front ? 7 + a * 4.5 : near ? 8 + a * (far > 330 ? 18 : 9) : 17 + a * a * 74
    // Its plot: paving, or a lawn with trees on it.
    const lawn = b < .3, edge = Math.abs(gz) === 2 && Math.abs(gx) < 2
    if (far < 520) flat.push([cx + gx * CELL_X, -.08, cz + gz * CELL_Z + (edge ? Math.sign(gz) * 4 : 0), 43, .08, edge ? 30 : 38, lawn ? 0x8d9f6c : [0xc6bdab, 0xbeb6a7, 0xccc2ae][Math.floor(a * 3)]])
    x += cx; z += cz
    town.push([x, h / 2 - .1, z, pw, h, pd, tint])
    // Tall ones step back once, low ones get a sign or a stair head.
    const top = h > 34 ? 6 + b * 9 : 0
    if (top) town.push([x, h + top / 2, z, pw * .64, top, pd * .7, tint])
    crowns.push([x + (b - .5) * pw * .34, h + top + .9, z, pw * .24, 1.9, pd * .36, 0xb5ada0], [x, h + .22, z, pw + .5, .5, pd + .5, 0xcfc7b8])
    if (top) crowns.push([x, h + top + .2, z, pw * .66, .45, pd * .72, 0xcfc7b8])
    if (near && !front && a > .3) crowns.push([x, h + .75, z + pd / 2 - .4, pw * .5, 1.1, .3, [0xc8674a, 0x4f8c8a, 0xd9a24a][Math.floor(b * 3)]])
    if (h < 16) crowns.push([x, 3.1, z + pd / 2 + .7, pw * .96, .25, 1.5, [0xb9614a, 0x4d7f7c, 0xd0a055, 0x6d7f8c][Math.floor(b * 4)]], [x + pw / 2 + .7, 3.1, z, 1.5, .25, pd * .96, 0x8d7a66])
    if (b > .42 && !near) town.push([x + pw * (b > .7 ? .2 : -.2), 5.4, z + pd * .42, pw * .8, 11, pd * .7, tones[Math.floor(b * 9)]])
    if (far < 420) for (let k = 0; k < (lawn ? 9 : 5); k++) trees.push([x + (rnd() - .5) * 40, cz + gz * CELL_Z + Math.min(18, z - cz - gz * CELL_Z + pd / 2 + 2.5 + rnd() * 5), 4.4 + rnd() * 3])
  }
  boxes(flat, hazy(mat(0xffffff, .88, 0)), false)
  boxes(town, hazy(townWalls(), 'town'), false)
  boxes(crowns, hazy(mat(0xffffff, .9, 0)), false)
  for (const s of [-1, 1]) {
    for (let x = X0 - 24; x <= X1 + 24; x += 9.4) for (const off of [2.2, PAVEMENT + STREET + 2.4]) trees.push([x + rnd(), cz + s * (d / 2 + off), 5.4 + rnd() * 1.6])
    for (let z = Z0 - 20; z <= Z1 + 20; z += 9.4) for (const off of [2.2, PAVEMENT + STREET + 2.4]) trees.push([cx + s * (w / 2 + off), z + rnd(), 5.4 + rnd() * 1.6])
  }
  const leaves = new T.IcosahedronGeometry(1, 2), p = leaves.attributes.position
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)]
    const k = 1 + .17 * Math.sin(x * 7.1 + y * 4.3) * Math.cos(z * 6.7 - y * 5.1) + .09 * Math.sin(x * 17 + z * 13 + y * 11)
    p.setXYZ(i, x * k, y * k * .9, z * k)
  }
  leaves.computeVertexNormals()
  const crownsOf = new T.InstancedMesh(leaves, hazy(mat(0xffffff, .93, 0)), trees.length * 2)
  const trunks = new T.InstancedMesh(new T.CylinderGeometry(.13, .2, 1, 6), hazy(mat(0x6f5b48, .95, 0)), trees.length)
  const greens = [0x5f8250, 0x77935a, 0x6b8d57, 0x89a164, 0x587a52]
  const at = new T.Object3D(), c = new T.Color()
  trees.forEach(([x, z, h], i) => {
    at.rotation.set(0, i * 2.4, 0)
    at.scale.set(1, h * .5, 1); at.position.set(x, h * .25 - .1, z); at.updateMatrix()
    trunks.setMatrixAt(i, at.matrix)
    for (let k = 0; k < 2; k++) {
      const r = h * (k ? .24 : .33)
      at.position.set(x + (k ? Math.sin(i) * h * .15 : 0), h * (k ? .84 : .62), z + (k ? Math.cos(i) * h * .15 : 0))
      at.scale.set(r, r * (k ? .9 : 1.02), r); at.rotation.set(.3 * Math.sin(i), i * 1.7 + k, .2); at.updateMatrix()
      crownsOf.setMatrixAt(i * 2 + k, at.matrix)
      crownsOf.setColorAt(i * 2 + k, c.setHex(greens[(i + k) % greens.length]).multiplyScalar(.86 + .28 * rnd()))
    }
  })
  for (const m of [crownsOf, trunks]) { m.castShadow = true; m.receiveShadow = true; m.computeBoundingSphere(); root.add(m) }
  root.traverse(o => { o.raycast = () => {} })
  return {
    root,
    /** Walls and railings stand on the site, so they go up with the garden. */
    update(rise: number) {
      walls.position.y = railings.position.y = rise * RISE
    },
  }
}
