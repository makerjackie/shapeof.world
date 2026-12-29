import * as T from 'three'
import { commuter } from './car'
import { streetFinish } from './car-skin'
import { Riders } from './metro-people'
import { build, group, type Workshop } from './workshop'
import { LIFT } from './levels'
import { mix, smooth } from './model'

/** The block, in metres. The street surface is at y = 9.6 and the knife ran
 * along z = 10, parallel to the avenue. Everything below meets that face. */
export const FACE = 10, BACK = -39, WEST = -60, EAST = 80, FLOOR = -24
const TOP = LIFT - .97
/** Where one stratum gives way to the next, from the top down. */
export const beds = [5.2, .9, -3.3, -5.7, -15.4, -19] as const
export const PILE_TIP = -21.2, CAP = .5

/** Coastal Shenzhen from the top: fill, grey marine mud, silty clay, sand,
 * red residual soil, weathered granite and sound granite. */
function strata(only: 'soil' | 'rock') {
  const m = new T.MeshStandardMaterial({ roughness: 1, metalness: 0, envMapIntensity: .5 })
  m.customProgramCacheKey = () => 'strata-' + only
  m.onBeforeCompile = p => {
    p.vertexShader = 'varying vec3 vBed;\nvarying vec3 vBedN;\n' + p.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      vBed = (modelMatrix * vec4(position, 1.)).xyz;
      vBedN = normal;
    `)
    p.fragmentShader = `
      varying vec3 vBed;
      varying vec3 vBedN;
      float hh(vec2 p) { vec3 q = fract(p.xyx * vec3(.1031,.1099,.0973)); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      float nn(vec2 p) {
        vec2 i = floor(p), f = fract(p); f = f*f*(3. - 2.*f);
        return mix(mix(hh(i), hh(i + vec2(1.,0.)), f.x), mix(hh(i + vec2(0.,1.)), hh(i + 1.), f.x), f.y);
      }
      // Distance to the nearest pebble rim, its own number and its shade.
      vec3 stones(vec2 p, float fill) {
        vec2 i = floor(p), f = fract(p);
        vec3 best = vec3(9., 0., 0.);
        for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
          vec2 g = vec2(float(x), float(y));
          float id = hh(i + g + 17.);
          if (id > fill) continue;
          vec2 o = g + .5 + .56 * (vec2(hh(i + g), hh(i + g + 9.)) - .5) - f;
          float a = id * 21.; o = mat2(cos(a), sin(a), -sin(a), cos(a)) * o;
          float d = length(o * vec2(1., 1.25 + .8 * hh(i + g + 3.))) - (.15 + .3 * hh(i + g + 5.));
          if (d < best.x) best = vec3(d, id / max(fill, .01), o.y);
        }
        return best;
      }
    ` + p.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      vec2 g = abs(vBedN.x) > .5 ? vec2(vBed.z + 90., vBed.y) : abs(vBedN.y) > .5 ? vec2(vBed.x, vBed.y + .18 * vBed.z) : vBed.xy;
      float px = max(fwidth(g.x), fwidth(g.y));
      float fine = 1. - smoothstep(.05, .22, px), tiny = 1. - smoothstep(.012, .06, px);
      float swell = (nn(vec2(g.x * .043, 3.)) - .5) * 2.5 + (nn(vec2(g.x * .19, 8.)) - .5) * .62;
      float y = g.y - swell;
      float edge = clamp(px * .8, .012, .4);
      float cloud = nn(g * vec2(.34, .9)) * .62 + nn(g * vec2(1.3, 2.9)) * .38;
      float grit = mix(.5, nn(g * 17.), fine) * .55 + mix(.5, hh(floor(g * 42.)), tiny) * .45;

      // 1. Made ground: brown earth full of brick and broken stone.
      vec3 fillC = mix(vec3(.248,.157,.092), vec3(.365,.245,.15), cloud);
      vec3 s1 = stones(g * vec2(1.5, 1.7), .5);
      vec3 rubble = s1.y < .34 ? vec3(.50,.17,.092) : s1.y < .7 ? vec3(.49,.45,.39) : vec3(.30,.27,.24);
      fillC = mix(fillC, rubble * (.82 + .5 * s1.z), (1. - smoothstep(-.02, .03, s1.x)) * fine);
      fillC *= mix(1., .72, (1. - smoothstep(.0, .06, abs(s1.x))) * fine);

      // 2. Marine mud: blue-grey, finely laminated, with shell lines.
      float lam = sin((y + .1 * nn(g * vec2(.5, 1.))) * 26.);
      vec3 mudC = mix(vec3(.19,.235,.25), vec3(.275,.325,.33), .55 * cloud + .22 * lam * fine + .2);
      mudC += .13 * smoothstep(.80, .93, nn(g * vec2(1.3, 19.))) * fine;

      // 3. Silty clay: ochre, with soft clouding.
      vec3 clayC = mix(vec3(.60,.34,.125), vec3(.72,.46,.20), smoothstep(.2, .8, cloud));

      // 4. Sand: pale, cross-bedded, a few round pebbles near its base.
      float cross = sin((y * 1.7 + g.x * .22 + .4 * nn(g * .5)) * 13.);
      vec3 sandC = mix(vec3(.72,.57,.34), vec3(.85,.72,.49), .5 + .22 * cross * fine + .3 * (cloud - .5));
      vec3 s4 = stones(g * vec2(2.6, 2.6), .34 * smoothstep(-3.6, -5.7, y));
      sandC = mix(sandC, mix(vec3(.62,.57,.50), vec3(.46,.35,.26), s4.y) * (.85 + .6 * s4.z), (1. - smoothstep(-.02, .03, s4.x)) * fine);

      // 5. Residual soil: granite rotted to red clay, still mottled white.
      float mot = nn(g * vec2(.8, 1.1)) * .5 + nn(g * vec2(2.3, 2.9)) * .32 + nn(g * 6.1) * .18;
      vec3 redC = mix(vec3(.50,.155,.066), vec3(.66,.25,.115), cloud);
      redC = mix(redC, vec3(.78,.55,.40), smoothstep(.57, .73, mot) * .62);

      // 6. Weathered granite: rounded cores in a sandy matrix.
      vec3 s6 = stones(g * vec2(.42, .5), .86);
      vec3 halfC = mix(vec3(.55,.37,.245), vec3(.66,.49,.36), cloud);
      halfC = mix(halfC, mix(vec3(.53,.48,.44), vec3(.60,.52,.46), s6.y) * (.94 + .2 * grit), 1. - smoothstep(-.04, .05, s6.x));

      // 7. Sound granite with a few joints.
      vec3 rockC = mix(vec3(.40,.375,.36), vec3(.49,.455,.435), cloud) * (.80 + .42 * grit);
      vec2 j = g + vec2(1.2, .6) * (nn(g * .4) - .5);
      float crack = min(abs(fract((j.x * .87 + j.y * .5) * .16) - .5), abs(fract((j.y * .92 - j.x * .38) * .23) - .5));
      rockC *= mix(.62, 1., smoothstep(.0, .012 + px * .12, crack));

      vec3 bed = fillC;
      float line = 0.;
      #define LAYER(at, next, soft) { float d = at - y; bed = mix(bed, next, smoothstep(-soft - edge, soft + edge, d)); line = max(line, 1. - smoothstep(.03, .05 + edge * 1.4, abs(d))); }
      LAYER(${beds[0].toFixed(2)}, mudC, .03)
      LAYER(${beds[1].toFixed(2)}, clayC, .03)
      LAYER(${beds[2].toFixed(2)}, sandC, .03)
      LAYER(${beds[3].toFixed(2)}, redC, .03)
      LAYER(${beds[4].toFixed(2)}, halfC, .16)
      LAYER(${beds[5].toFixed(2)}, rockC, .05)
      bed *= .90 + .20 * grit;
      bed *= 1. - .24 * line;
      diffuseColor.rgb = bed;
    `)
  }
  return m
}

type XY = [number, number]
function slab(outline: XY[], from: number, to: number, material: T.Material, holes: XY[][] = []) {
  const at = ([x, y]: XY) => new T.Vector2(x, y)
  const shape = new T.Shape(outline.map(at))
  for (const h of holes) shape.holes.push(new T.Path(h.map(at)))
  const mesh = new T.Mesh(new T.ExtrudeGeometry(shape, { depth: to - from, bevelEnabled: false }), material)
  mesh.position.z = from
  mesh.castShadow = mesh.receiveShadow = true
  return mesh
}

const concrete = 0xc6c1b6, pale = 0xd9d4c9, dark = 0x8f8a80

function chambers(c: Workshop) {
  // The station box: roof, invert, end wall, back wall.
  c.box(-12.1, -7.02, 4.3, 56.2, .56, 11.5, pale, 'wall')
  c.box(-12.1, -14.5, 4.3, 56.2, .5, 11.5, pale, 'wall')
  c.box(-39.86, -10.75, 1.62, .66, 7.5, 6.14, concrete, 'wall')
  c.box(-39.86, -7.62, 7.35, .66, .68, 5.36, concrete, 'wall')
  c.box(-39.86, -10.75, 9.14, .66, 7.5, 1.74, pale, 'wall')
  c.box(-40.12, -10.75, 6.5, .1, 6.6, 4.1, 0x23211f, 'black')
  c.box(15.86, -10.75, 1.62, .5, 7.5, 6.14, concrete, 'wall')
  // The running tunnel, cut along its axis: crown and invert of one ring.
  for (const y of [-7.75, -14.1]) {
    c.box(48, y, 8.3, 64, .34, 3.42, pale, 'wall')
    for (let x = 16.9; x < 80; x += 1.5) c.box(x, y, 10.012, .035, .34, .02, dark, 'wall')
  }
  c.box(48, -11, 2.94, 64, 6.7, .2, dark, 'wall')
}

/** The wet well at the river end, open towards the knife. */
function basin(c: Workshop) {
  c.box(56.2, .62, 6.4, 7.7, .44, 7.2, pale, 'wall')
  c.box(52.55, 4.7, 6.4, .42, 8.2, 7.2, pale, 'wall')
  c.box(56.2, 4.7, 2.9, 7.5, 8.2, .3, concrete, 'wall')
}

/** One bay of an office on the near side of the street, sliced through. Its
 * weight runs down the columns, through the cap and into the piles. */
function office(parent: T.Group, mobile: boolean) {
  const root = group(parent, 'Sliced office')
  const l = -58.4, r = -41.8, mid = (l + r) / 2, w = r - l, columns = [-57.9, -52.7, -47.5, -42.3]
  const rise = 3.7, floors = 5, base = LIFT + .16
  build(root, 'Frame and floors', c => {
    // Basement: two parking levels below the ground slab.
    for (const y of [1.36, 5.02]) c.box(mid, y, 6.5, w, .3, 7, pale, 'wall')
    c.box(mid, LIFT - .22, 6.5, w, .42, 7, pale, 'wall')
    c.box(mid, 5, 3.1, w, 8.8, .3, concrete, 'wall')
    for (const x of [l + .15, r - .15]) c.box(x, 5, 6.5, .34, 8.8, 7, pale, 'wall')
    c.box(mid, .8, 6.6, w + .5, .9, 6.8, pale, 'wall')
    for (const y of [2.62, 6.3]) for (let i = 0; i < 5; i++) c.box(l + 1.86 + i * 3.24, y + 1.9, 8.8, 1.5, .06, .14, 0xfff3d6, 'light')
    for (const x of columns.slice(1, 3)) c.box(x, 5, 9.55, .62, 8.2, .62, concrete, 'wall')
    for (const y of [1.53, 5.19]) for (let i = 0; i <= 5; i++) c.box(l + .24 + i * 3.24, y, 6.9, .09, .015, 5, 0xf2efe6, 'wall')

    for (let f = 0; f <= floors; f++) {
      const y = base + f * rise
      if (f) c.box(mid, y, 8.6, w, .34, 2.82, pale, 'wall')
      if (f === floors) break
      for (const x of columns) c.box(x, y + rise / 2, 9.4, .56, rise, .56, concrete, 'wall')
      // Window wall to the street, seen from the rooms.
      c.box(mid, y + .52, 7.26, w, .7, .12, 0xe9e4d8, 'wall')
      c.box(mid, y + rise - .38, 7.26, w, .5, .12, 0xe9e4d8, 'wall')
      for (let i = 0; i <= 11; i++) c.box(l + .12 + i * (w - .24) / 11, y + rise / 2, 7.25, .07, rise, .16, 0x5d6b70)
      c.box(mid, y + rise - .5, 8.7, w - .6, .05, 1.7, 0xf4f1ea, 'wall')
      for (let i = 0; i < 4; i++) c.box(l + 2.4 + i * 4, y + rise - .55, 8.9, 2.2, .05, .16, 0xfff7e4, 'light')
      if (f === 0) lobby(c, l, y + .17)
      else if (f === 3) meeting(c, l, r, y + .17)
      else desks(c, l, r, y + .17, f)
    }
    const roof = base + floors * rise
    c.box(mid, roof + .62, 7.3, w, .9, .2, pale, 'wall')
    for (const x of [l + .1, r - .1]) c.box(x, roof + .62, 8.6, .2, .9, 2.8, pale, 'wall')
    for (const x of [-55.6, -51.4]) {
      c.box(x, roof + .85, 8.6, 2.5, 1.2, 1.5, 0xd4d8d6)
      c.rod([x, roof + 1.45, 8.6], [x, roof + 1.56, 8.6], .55, 0x59646a, 'black', 20)
      for (let i = -4; i <= 4; i++) c.box(x + i * .26, roof + .86, 9.36, .04, .9, .03, 0x8d979b)
    }
    for (let i = 0; i < 4; i++) c.box(-48.2 + i * 1.62, roof + .72, 8.7, 1.5, .05, 1.9, 0x24374b, 'glass', 0, .34)
  })
  const pane = new T.Mesh(new T.PlaneGeometry(w - .2, floors * rise), new T.MeshStandardMaterial({
    color: 0xcfe2ea, transparent: true, opacity: .3, roughness: .08, metalness: .1, depthWrite: false, side: T.DoubleSide,
  }))
  pane.position.set(mid, base + floors * rise / 2, 7.2)
  root.add(pane)

  // Riders are drawn about the metro platform's floor height.
  for (let f = 0; f < floors; f++) {
    const crew = new Riders(mobile), floor = group(root, 'Office crew', [0, base + f * rise + .17 - 1.208, 0])
    const none = () => {}
    if (f === 0) {
      crew.person(-55.2, 8.6, .5, 'phone', 2, none)
      crew.person(-49.4, 8.9, -.7, 'waiting', 5, none)
      crew.person(-45.2, 8.4, 1.5, 'waiting', 8, none)
    } else if (f === 3) {
      for (const [i, x] of [-55.9, -54.7, -53.5].entries()) crew.person(x, 9.1, Math.PI, 'reading', i + 3, none)
      crew.person(-51.2, 8.5, -1.2, 'waiting', 9, none)
      crew.person(-46.4, 8.7, .4, 'phone', 4, none)
    } else {
      for (let i = 0; i < 4; i++) if ((i * 7 + f * 3) % 5 !== 1) crew.person(l + 2.3 + i * 3.5, 9.02, i % 2 ? -1.45 : 1.45, i % 3 ? 'seated' : 'reading', i + f * 3, none)
      crew.person(-44.6, 8.5, .3, 'phone', f + 6, none)
    }
    crew.finish(floor)
  }
  const cars = new T.InstancedMesh(commuter(), streetFinish(), 7)
  const m = new T.Matrix4(), tint = new T.Color()
  const spots: [number, number, number][] = [[0,1.52,0xe6e4de],[1,1.52,0x39536b],[3,1.52,0x9a3d30],[4,1.52,0xb9bfc2],[0,5.18,0x4f6b5d],[2,5.18,0xd7d2c5],[4,5.18,0x2c3338]]
  spots.forEach(([i, y, paint], n) => {
    m.makeRotationY(n % 3 === 1 ? Math.PI / 2 : -Math.PI / 2)
    cars.setMatrixAt(n, m.setPosition(l + 1.86 + i * 3.24, y, 6.4))
    cars.setColorAt(n, tint.setHex(paint))
  })
  cars.name = 'Parked cars'
  cars.computeBoundingSphere()
  root.add(cars)
  return root
}

function desks(c: Workshop, l: number, r: number, y: number, f: number) {
  for (let i = 0; i < 4; i++) {
    const x = l + 2.3 + i * 3.5
    const s = i % 2 ? -1 : 1
    c.box(x + s * .72, y + .72, 8.9, .78, .045, 1.5, 0xc99b67)
    for (const z of [8.24, 9.56]) c.box(x + s * .72, y + .36, z, .7, .7, .04, 0xe8e4da)
    c.box(x + s * .95, y + 1.06, 8.9, .035, .36, .62, 0x22282c, 'black', s * .06)
    c.box(x + s * .93, y + .84, 8.9, .03, .16, .06, 0x8c9396, 'steel')
    c.box(x - .02, y + .44, 9.02, .46, .07, .46, [0x35566d, 0x7b3f33, 0x3f5d4d][(i + f) % 3])
    c.box(x - s * .22, y + .78, 9.02, .06, .58, .44, [0x35566d, 0x7b3f33, 0x3f5d4d][(i + f) % 3])
    c.rod([x - .02, y + .02, 9.02], [x - .02, y + .42, 9.02], .035, 0x60686b, 'steel')
  }
  plant(c, r - 1.1, y, 9.1)
  c.box(l + .5, y + .95, 8.2, .5, 1.9, 1.3, 0xe4dfd2)
  for (let i = 0; i < 4; i++) for (let k = 0; k < 6; k++) c.box(l + .77, y + .34 + i * .44, 7.72 + k * .19, .1, .3, .09, [0x9a4a37, 0xdcb55d, 0x3e6472, 0xe8e2d2, 0x55705a][(i * 5 + k) % 5])
}

function lobby(c: Workshop, l: number, y: number) {
  c.box(l + 5.6, y + .55, 8.7, 2.6, 1.1, .7, 0xb98a5a)
  c.box(l + 5.6, y + 1.13, 8.7, 2.8, .07, .86, 0xf1ece0, 'wall')
  c.box(l + 11.4, y + .3, 8.6, 2.2, .42, .8, 0x47636c)
  c.box(l + 11.4, y + .68, 8.28, 2.2, .6, .2, 0x47636c)
  c.box(l + 8.6, y + 1.7, 7.5, 2.4, 1.1, .05, 0x355b66)
  plant(c, l + 1.5, y, 9); plant(c, l + 14, y, 9)
}

function meeting(c: Workshop, l: number, r: number, y: number) {
  c.box(l + 3.7, y + .72, 8.4, 4.1, .05, .95, 0xc99b67)
  for (const x of [l + 2.2, l + 5.2]) c.box(x, y + .36, 8.4, .08, .7, .6, 0x60686b, 'steel')
  for (const x of [l + 2.5, l + 3.7, l + 4.9]) c.box(x, y + .44, 9.1, .46, .08, .46, 0x35566d)
  c.box(l + 3.7, y + 1.75, 7.45, 2.6, 1.3, .05, 0x1f2b33, 'black')
  c.box(l + 3.7, y + 1.75, 7.5, 2.4, 1.12, .02, 0xb9d9e0, 'light')
  c.box(l + 7, y + 1.45, 8.6, .05, 2.9, 2.4, 0x9fb9c2, 'glass')
  c.box(l + 10.6, y + .45, 8.1, 2.4, .9, .7, 0xe8e2d4)
  c.box(l + 10.6, y + .93, 8.1, 2.5, .06, .8, 0x9b6f49)
  c.box(l + 10, y + 1.16, 8.1, .36, .4, .34, 0x30373a, 'black')
  plant(c, r - 1.1, y, 9.1)
}

function plant(c: Workshop, x: number, y: number, z: number) {
  c.rod([x, y, z], [x, y + .42, z], .2, 0xb97450, 'wall', 14)
  for (let i = 0; i < 11; i++) {
    const a = i * 2.4, k = .16 + (i % 4) * .07
    c.box(x + Math.cos(a) * k, y + .7 + (i % 5) * .15, z + Math.sin(a) * k, .05, .46, .16, i % 3 ? 0x4e7d46 : 0x6f9a55, 'wall', -Math.cos(a) * .6, Math.sin(a) * .6, a)
  }
}

export function buildGround(scene: T.Scene, mobile: boolean) {
  const root = group(scene, 'Section through Tidewater Bay')
  const earth = strata('soil'), stone = strata('rock')
  const soil = group(root, 'Soil'), rock = group(root, 'Rock')
  const seam = -18.2
  const face: XY[] = [
    [WEST, seam], [EAST, seam], [EAST, -14.24], [16, -14.24], [16, -14.74], [-40.2, -14.74], [-40.2, -6.76],
    [16, -6.76], [16, -7.6], [EAST, -7.6], [EAST, TOP], [76.6, TOP], [76.6, -1.4], [59.9, -1.4], [59.9, .4],
    [52.36, .4], [52.36, TOP], [-41.6, TOP], [-41.6, .4], [-58.6, .4], [-58.6, TOP], [WEST, TOP],
  ]
  // Slots for the shaft and the two open sewers.
  const slot = (a: number, b: number, y1: number, y2: number, r: number): XY[] => [[a, y1 - r], [b, y2 - r], [b, y2 + r], [a, y1 + r]]
  soil.add(slab(face, BACK, FACE, earth, [
    [[1.88, 5.36], [3.36, 5.36], [3.36, TOP - .03], [1.88, TOP - .03]],
    slot(1.88, 52.2, 4.3, 3.4, .97),
    slot(-41.4, 50, 2.3, 1.75, .66),
  ]))
  rock.add(slab([[WEST, FLOOR], [EAST, FLOOR], [EAST, seam], [WEST, seam]], BACK, FACE, stone))
  const lining = build(root, 'Station and tunnel', chambers)
  const well = build(root, 'Wet well', basin)
  const tower = group(root, 'Office on piles')
  const pivot = group(tower, 'Settling frame', [-50.1, .4, 8.5])
  const block = office(pivot, mobile)
  block.position.set(50.1, -.4, -8.5)
  const piles = group(tower, 'Bored piles', [0, CAP, 0])
  build(piles, 'Shafts', c => {
    for (const x of [-57.2, -52.5, -47.7, -43]) {
      c.rod([x, 0, FACE - .1], [x, -1, FACE - .1], .56, 0xe0dbcf, 'wall', 28)
    }
  })
  return {
    root, soil, rock, lining, well, block, piles,
    /** Short piles stop in the mud. Settlement is drawn far larger than life. */
    settle(short: number) {
      const s = smooth(.35, 1, short)
      piles.scale.y = mix(CAP - PILE_TIP, 3.4, smooth(0, .5, short))
      pivot.position.y = .4 - 1.15 * s
      pivot.rotation.z = .042 * s
      piles.position.y = CAP - .75 * s
    },
  }
}
