/** A living Paramecium: clear skin, grainy inside, organelles, and about five thousand beating cilia. */
import {
  BackSide, BufferAttribute, BufferGeometry, CatmullRomCurve3, FrontSide, Group, InstancedBufferAttribute, InstancedBufferGeometry,
  Mesh, Quaternion, SphereGeometry, Vector2, Vector3,
} from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { arcAt, bodyFrame, bodyPoint, girth, inGroove, kineties, plantCilia, seeded, waveLag } from './body'
import { ciliumSpacing, ciliumWidth, mix, paramecium, powerShare, smooth } from './model'
import { glow, type Optics } from './optics'

export const parts = {
  nucleus: { t: 0.49, turn: -1.45, depth: 0.22 },
  frontVacuole: { t: 0.255, turn: -1.15, depth: 0.7 },
  backVacuole: { t: 0.765, turn: -1.0, depth: 0.72 },
  mouth: { t: 0.53, turn: Math.PI / 2, depth: 0.5 },
  food: { t: 0.71, turn: 1.0, depth: 0.42 },
  cilia: { t: 0.34, turn: 0, depth: 1.14 },
}
export type PartId = keyof typeof parts

const nucleusSize = new Vector3(24, 11.5, 9.5)
const nucleusTilt = new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), 0.2)

const quad = () => {
  const geometry = new InstancedBufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3))
  geometry.setIndex([0, 1, 2, 0, 2, 3])
  return geometry
}

function skin(detail: number) {
  const columns = Math.round(220 * detail), around = Math.round(126 * detail)
  const positions: number[] = [], normals: number[] = [], grid: number[] = [], index: number[] = []
  const point = new Vector3(), normal = new Vector3(), back = new Vector3()
  for (let i = 0; i <= columns; i++) {
    // More rings near both ends, where the surface turns fastest.
    const even = i / columns, t = 0.5 - 0.5 * Math.cos(Math.PI * (even * 0.72 + 0.14 * (1 - Math.cos(Math.PI * even))))
    for (let j = 0; j <= around; j++) {
      const turn = j / around * Math.PI * 2
      bodyPoint(t, turn, 1, point)
      bodyFrame(t, turn, normal, back)
      positions.push(point.x, point.y, point.z)
      normals.push(normal.x, normal.y, normal.z)
      grid.push(arcAt(t) / ciliumSpacing, turn / (Math.PI * 2) * kineties, waveLag(arcAt(t), turn), inGroove(t, turn))
      if (i < columns && j < around) {
        const a = i * (around + 1) + j, b = a + around + 1
        index.push(a, b, a + 1, b, b + 1, a + 1)
      }
    }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3))
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array(normals), 3))
  geometry.setAttribute('aGrid', new BufferAttribute(new Float32Array(grid), 4))
  geometry.setIndex(index)
  return geometry
}

const skinVertex = /* glsl */ `
  attribute vec4 aGrid;
  varying vec3 vNormal, vView, vLocal;
  varying vec4 vGrid;
  void main() {
    vec4 view = modelViewMatrix * vec4(position, 1.);
    vNormal = normalMatrix * normal; vView = view.xyz; vLocal = position; vGrid = aGrid;
    gl_Position = projectionMatrix * view;
  }
`
const skinFragment = /* glsl */ `
  uniform float uFar;
  varying vec3 vNormal, vView, vLocal;
  varying vec4 vGrid;
  void main() {
    vec3 n = normalize(vNormal), v = normalize(-vView);
    float facing = abs(dot(n, v));
    float edge = max(1. - facing, 0.);
    vec3 light = sideLight(normalize(n.xy + 1e-4));
    float soft = clamp(defocus(-vView.z) / (uScale * uPixels / -vView.z * 2.5), 0., 1.);

    // The skin itself: a thin bright line at the limb that falls off blue.
    vec3 rim = vec3(pow(edge, 7.5), pow(edge, 5.2), pow(edge, 3.4)) * light * 1.25;
    rim += light * smoothstep(.885, .99, edge) * mix(1.9, .6, uClose);

    // Clear plasma just under the skin, then the milky inside.
    float murk = noise(vLocal * .11) * .6 + noise(vLocal * .31 + 7.) * .4;
    vec3 inside = mix(vec3(.002, .008, .030), vec3(.008, .028, .070), murk) * (.5 + facing * .75);
    inside += vec3(.030, .019, .006) * smoothstep(.45, .8, noise(vLocal * .05 + 3.)) * facing;

    // The groove catches light on its walls.
    float lip = exp(-sq((vGrid.w - .30) / .13));
    inside = mix(inside, inside * .35, smoothstep(.35, .9, vGrid.w) * uFar);
    inside += light * lip * .24 * (.35 + edge) * (1. - uClose);

    // Up close the skin is tiled: one hollow for each cilium, with a bright foot in it.
    vec2 cell = vec2(fract(vGrid.x) - .5, fract(vGrid.y + .5) - .5);
    vec2 wide = fwidth(vGrid.xy) + 1e-5;
    float fine = (1. - smoothstep(.12, .5, max(wide.x, min(wide.y, 1.)))) * (1. - soft * .8);
    float ridge = smoothstep(.30, .5, max(abs(cell.x), abs(cell.y)));
    float foot = exp(-dot(cell, cell) * 90.);
    vec3 tiles = (ridge * vec3(.035, .085, .19) * (.5 + noise(vLocal * .9)) + foot * vec3(.55, .8, 1.) * .55) * fine * (.35 + edge);

    // Bright bands where the cilia crowd together, rolling with the wave.
    float crowd = pow(.5 + .5 * cos((uBeat - vGrid.z - .12) * 2. * PI), 3.);
    vec3 band = vec3(.07, .20, .46) * crowd * (.05 + edge * .6 + vGrid.w * .3) * mix(1., .4, uClose);

    // Down here the skin lights up only where it is seen at a slant.
    float slant = mix(1., .10 + 1.1 * edge * edge * edge, uClose);
    vec3 color = (inside + tiles + band) * uFar * slant + rim * mix(.35, 1., step(.5, uFar));
    // Among the cilia the near skin closes over what is inside.
    gl_FragColor = vec4(color, mix(.18 + .55 * smoothstep(.35, .9, vGrid.w), 1., uClose) * uFar);
  }
`

/** Grains, droplets and crystals: small round things drawn as sprites that blur into discs. */
export const spriteVertex = /* glsl */ `
  attribute vec3 aPlace; attribute vec4 aLook; attribute vec3 aColor;
  uniform float uGain;
  varying vec2 vAt; varying vec3 vColor; varying float vSharp, vPixels, vSeed;
  void main() {
    vec4 view = modelViewMatrix * vec4(aPlace, 1.);
    // Grains on the far side show faintly through the rest of the cell.
    float behind = (-view.z - uFocus) / (uScale * 26.);
    float depth = max(-view.z, .02);
    float real = aLook.x * uScale * uPixels / depth, blur = defocus(depth);
    float size = sqrt(real * real + blur * blur + .5);
    vSharp = real / size; vPixels = size; vAt = position.xy * 1.5; vSeed = aLook.w;
    vColor = aColor * aLook.z * vSharp * vSharp * uGain * mix(1., .28, smoothstep(-.7, 1.6, behind));
    gl_Position = projectionMatrix * view;
    gl_Position.xy += position.xy * 1.5 * size * 2. / uViewport * gl_Position.w;
  }
`
export const grainFragment = /* glsl */ `
  varying vec2 vAt; varying vec3 vColor; varying float vSharp, vPixels, vSeed;
  void main() {
    float r = length(vAt);
    float dot_ = exp(-r * r * 2.6);
    float bead = smoothstep(1.05, .82, r) * (.28 + .95 * smoothstep(.45, .92, r)) + exp(-dot(vAt - vec2(-.25, .3), vAt - vec2(-.25, .3)) * 14.) * 1.4;
    float disc = smoothstep(1.08, .86, r) * (.55 + .55 * smoothstep(.5, .95, r));
    float body = mix(disc, mix(dot_, bead, smoothstep(2.2, 4.5, vPixels)), smoothstep(.35, .85, vSharp));
    if (vPixels < 2.2) body = dot_;
    gl_FragColor = vec4(vColor * body, 0.);
  }
`

function grains(count: number, random: () => number) {
  const place: number[] = [], look: number[] = [], color: number[] = []
  const point = new Vector3(), inNucleus = new Vector3()
  const centre = bodyPoint(parts.nucleus.t, parts.nucleus.turn, parts.nucleus.depth)
  const untilt = nucleusTilt.clone().invert()
  const voids = [parts.frontVacuole, parts.backVacuole].map(part => bodyPoint(part.t, part.turn, part.depth))
  let guard = 0
  while (place.length < count * 3 && guard++ < count * 9) {
    const t = 0.012 + random() * 0.976
    // Fewer grains where the body is thin, so density stays even.
    if (random() > (girth(t) / (paramecium.width / 2)) ** 2 * 0.95 + 0.05) continue
    const turn = random() * Math.PI * 2, depth = Math.sqrt(random()) * 0.88
    bodyPoint(t, turn, depth, point)
    // They gather in loose clouds and leave clear plasma between.
    const cloud = Math.sin(point.x * 0.13 + 1) * Math.sin(point.y * 0.19 + point.x * 0.05) + Math.sin(point.z * 0.21 - point.x * 0.07) * 0.8
    if (random() > 0.52 + cloud * 0.4) continue
    inNucleus.copy(point).sub(centre).applyQuaternion(untilt).divide(nucleusSize)
    if (inNucleus.length() < 1.12 || voids.some(place => place.distanceTo(point) < 8.4)) continue
    const kind = random(), ends = Math.max(1 - t / 0.09, (t - 0.9) / 0.1, 0)
    const seed = random()
    let radius: number, gain: number, tint: [number, number, number]
    if (random() < ends * 0.22) {
      // Crystals gather near both ends and sparkle hardest.
      radius = 0.3 + random() * 0.4; gain = 1.5 + random() ** 2 * 5; tint = [1, 0.94, 0.8]
    } else if (kind < 0.86) {
      radius = 0.14 + random() * 0.22; gain = 0.25 + random() ** 3 * 1.5; tint = [0.36 + random() * 0.22, 0.62 + random() * 0.18, 1]
    } else if (kind < 0.965) {
      radius = 0.3 + random() * 0.3; gain = 0.3 + random() ** 4 * 4; tint = random() < 0.35 ? [1, 0.82, 0.5] : [0.55, 0.82, 1]
    } else {
      radius = 0.65 + random() * 0.75; gain = 0.22 + random() * 0.3; tint = random() < 0.65 ? [1, 0.74, 0.34] : [0.7, 0.9, 1]
    }
    place.push(point.x, point.y, point.z)
    look.push(radius, 0, gain, seed)
    color.push(...tint)
  }
  const geometry = quad()
  geometry.setAttribute('aPlace', new InstancedBufferAttribute(new Float32Array(place), 3))
  geometry.setAttribute('aLook', new InstancedBufferAttribute(new Float32Array(look), 4))
  geometry.setAttribute('aColor', new InstancedBufferAttribute(new Float32Array(color), 3))
  geometry.instanceCount = place.length / 3
  return geometry
}

export const bubbleVertex = /* glsl */ `
  attribute vec3 aColor; attribute float aKind;
  varying vec3 vNormal, vView, vLocal, vColor; varying float vKind;
  void main() {
    vec4 view = modelViewMatrix * vec4(position, 1.);
    vNormal = normalMatrix * normal; vView = view.xyz; vLocal = position; vColor = aColor; vKind = aKind;
    gl_Position = projectionMatrix * view;
  }
`
/** Kind 0: clear water in a contractile vacuole. Kind 1: a food vacuole packed with bacteria. */
export const bubbleFragment = /* glsl */ `
  varying vec3 vNormal, vView, vLocal, vColor; varying float vKind;
  void main() {
    vec3 n = normalize(vNormal), v = normalize(-vView);
    float facing = abs(dot(n, v)), edge = max(1. - facing, 0.);
    vec3 light = mix(vec3(1.), sideLight(normalize(n.xy + 1e-4)), .55);
    float crumbs = smoothstep(.42, .78, noise(vLocal * 1.15)) * .7 + smoothstep(.5, .8, noise(vLocal * 2.6 + 5.)) * .8;
    vec3 meal = vColor * (.16 + crumbs * .75) * smoothstep(0., .55, facing);
    vec3 water = vec3(.015, .05, .085) * facing;
    vec3 rim = (pow(edge, 3.) * .55 + smoothstep(.72, .93, edge) * .55) * light * mix(vec3(.62, .88, 1.), mix(vColor, vec3(1.), .55), vKind);
    float glint = pow(max(dot(n, normalize(vec3(-.45, .6, .66))), 0.), 60.) * .8 * (1. - vKind * .6);
    gl_FragColor = vec4(mix(water, meal, vKind) + rim + glint, mix(.55, .6, vKind));
  }
`

export function tint(geometry: BufferGeometry, color: readonly [number, number, number], kind: number) {
  const count = geometry.getAttribute('position').count
  const colors = new Float32Array(count * 3), kinds = new Float32Array(count).fill(kind)
  for (let i = 0; i < count; i++) colors.set(color, i * 3)
  geometry.setAttribute('aColor', new BufferAttribute(colors, 3))
  geometry.setAttribute('aKind', new BufferAttribute(kinds, 1))
  geometry.deleteAttribute('uv')
  return geometry
}

/** A tube that swells next to the vacuole and thins to a thread, lying just under the skin. */
function canal(from: Vector3, path: Vector3[], widest: number) {
  const curve = new CatmullRomCurve3([from, ...path])
  const steps = 22, sides = 10
  const frames = curve.computeFrenetFrames(steps, false)
  const positions: number[] = [], normals: number[] = [], index: number[] = []
  const centre = new Vector3(), normal = new Vector3()
  for (let i = 0; i <= steps; i++) {
    const u = i / steps, radius = widest * (0.35 + 0.9 * Math.exp(-(((u - 0.2) / 0.17) ** 2))) * (1 - u * 0.75)
    curve.getPointAt(u, centre)
    for (let j = 0; j <= sides; j++) {
      const angle = j / sides * Math.PI * 2
      normal.copy(frames.normals[i]!).multiplyScalar(Math.cos(angle)).addScaledVector(frames.binormals[i]!, Math.sin(angle))
      positions.push(centre.x + normal.x * radius, centre.y + normal.y * radius, centre.z + normal.z * radius)
      normals.push(normal.x, normal.y, normal.z)
      if (i < steps && j < sides) {
        const a = i * (sides + 1) + j, b = a + sides + 1
        index.push(a, b, a + 1, b, b + 1, a + 1)
      }
    }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3))
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array(normals), 3))
  geometry.setIndex(index)
  return geometry
}

/** Two bubbles that fill with water and squeeze it out. Their canals swell while the bubble is small, and empty into it. */
const pumpVertex = /* glsl */ `
  attribute vec3 aColor, aHeart; attribute float aKind; attribute vec2 aPump; // which of the two, canal or not
  uniform vec2 uFull;
  varying vec3 vNormal, vView, vLocal, vColor; varying float vKind;
  void main() {
    float full = aPump.x < .5 ? uFull.x : uFull.y;
    vec3 p = aPump.y < .5 ? aHeart + (position - aHeart) * mix(.10, 1., pow(max(full, 0.), .42)) : position + normal * mix(.62, -.42, smoothstep(0., 1., full));
    vec4 view = modelViewMatrix * vec4(p, 1.);
    vNormal = normalMatrix * normal; vView = view.xyz; vLocal = position; vColor = aColor; vKind = aKind;
    gl_Position = projectionMatrix * view;
  }
`
function pumps(random: () => number) {
  const made: BufferGeometry[] = []
  const add = (geometry: BufferGeometry, heart: Vector3, which: number, canal: number) => {
    const count = geometry.getAttribute('position').count
    tint(geometry, [0.7, 0.9, 1], 0)
    geometry.setAttribute('aHeart', new BufferAttribute(Float32Array.from({ length: count * 3 }, (_, i) => heart.getComponent(i % 3)), 3))
    geometry.setAttribute('aPump', new BufferAttribute(Float32Array.from({ length: count * 2 }, (_, i) => i % 2 ? canal : which), 2))
    made.push(geometry)
  }
  ;[parts.frontVacuole, parts.backVacuole].forEach((part, which) => {
    const centre = bodyPoint(part.t, part.turn, part.depth), radius = 6.6, canals = 7
    const bubble = new SphereGeometry(radius, 36, 24)
    bubble.translate(centre.x, centre.y, centre.z)
    add(bubble, centre, which, 0)
    for (let i = 0; i < canals; i++) {
      const angle = (i + 0.3 + random() * 0.4) / canals * Math.PI * 2, reach = 19 + random() * 9
      const path = [0.3, 0.52, 0.76, 1].map((share, step) => {
        const bend = angle + Math.sin(i * 2.4 + step) * 0.1
        const away = radius * 0.8 + (reach - radius * 0.8) * share
        return bodyPoint(part.t + Math.cos(bend) * away / paramecium.length, part.turn + Math.sin(bend) * away / Math.max(12, girth(part.t)), 0.86 + share * 0.05)
      })
      add(canal(centre, path, 1.05), centre, which, 1)
    }
  })
  return mergeGeometries(made)!
}
/** How full a bubble is during its round: it fills slowly and empties at once. */
export const fullness = (round: number) => { const at = round - Math.floor(round); return at < 0.9 ? (at / 0.9) ** 0.8 : 1 - ((at - 0.9) / 0.1) ** 0.7 }

/** Food is swallowed at the mouth, carried once around the cell while it is digested, and let out again. */
const route = new CatmullRomCurve3(([
  [0.55, 1.5, 0.52], [0.62, 1.35, 0.48], [0.71, 1.0, 0.42], [0.80, 0.9, 0.36], [0.875, 2.2, 0.22], [0.84, 3.5, 0.36], [0.74, 3.7, 0.48], [0.62, 3.4, 0.55], [0.50, 3.1, 0.60],
  [0.39, 3.2, 0.55], [0.28, 3.1, 0.46], [0.19, 2.5, 0.30], [0.135, 1.2, 0.20], [0.20, 0.1, 0.32], [0.30, 0.25, 0.46], [0.40, 0.25, 0.55], [0.50, 0.15, 0.58], [0.60, 0.1, 0.60], [0.70, -0.05, 0.62],
] as const).map(([t, turn, depth]) => bodyPoint(t, turn, depth)))
const mealVertex = /* glsl */ `
  attribute vec3 aAt, aColor; attribute vec2 aSize; // radius, seed
  varying vec3 vNormal, vView, vLocal, vColor; varying float vKind;
  void main() {
    vec4 view = modelViewMatrix * vec4(aAt + position * aSize.x * vec3(1. + .14 * aSize.y, 1., 1.), 1.);
    vNormal = normalMatrix * normal; vView = view.xyz; vLocal = position * aSize.x + aSize.y * 40.; vColor = aColor; vKind = 1.;
    gl_Position = projectionMatrix * view;
  }
`
const fresh = [0.42, 0.80, 0.24], ripe = [1, 0.66, 0.18], spent = [0.95, 0.42, 0.12]
function meals(random: () => number) {
  const count = 14, ball = new SphereGeometry(1, 32, 22), geometry = new InstancedBufferGeometry()
  geometry.setIndex(ball.index); geometry.setAttribute('position', ball.getAttribute('position')); geometry.setAttribute('normal', ball.getAttribute('normal'))
  const at = new InstancedBufferAttribute(new Float32Array(count * 3), 3), color = new InstancedBufferAttribute(new Float32Array(count * 3), 3), size = new InstancedBufferAttribute(new Float32Array(count * 2), 2)
  geometry.setAttribute('aAt', at); geometry.setAttribute('aColor', color); geometry.setAttribute('aSize', size)
  geometry.instanceCount = count
  const each = Array.from({ length: count }, (_, i) => ({ start: (i + 0.25 + random() * 0.5) / count, radius: 3 + ((i * 37) % 11) / 11 * 2.6, seed: random() }))
  const place = new Vector3()
  return {
    geometry, food: new Vector3(),
    move(round: number) {
      each.forEach(({ start, radius, seed }, i) => {
        const share = (start + round) % 1
        route.getPointAt(share, place)
        at.setXYZ(i, place.x, place.y, place.z)
        size.setXY(i, radius * smooth(0, 0.03, share) * (1 - 0.35 * smooth(0.5, 0.95, share)) * smooth(1, 0.975, share), seed)
        color.setXYZ(i, ...[0, 1, 2].map(k => mix(mix(fresh[k]!, ripe[k]!, smooth(0.05, 0.4, share)), spent[k]!, smooth(0.5, 0.95, share))) as [number, number, number])
        // The dot rides on whichever of them has just left the mouth.
        if (Math.abs(share - 0.13) <= 0.5 / count) this.food.copy(place)
      })
      at.needsUpdate = color.needsUpdate = size.needsUpdate = true
    },
  }
}

const nucleusFragment = /* glsl */ `
  varying vec3 vNormal, vView, vLocal;
  void main() {
    vec3 n = normalize(vNormal), v = normalize(-vView);
    float edge = max(1. - abs(dot(n, v)), 0.);
    float grain = noise(vLocal * 1.5) * .55 + noise(vLocal * 3.4) * .45;
    vec3 color = vec3(.012, .028, .07) + vec3(.035, .07, .15) * smoothstep(.35, .85, grain);
    color += sideLight(normalize(n.xy + 1e-4)) * vec3(.5, .7, 1.) * (pow(edge, 3.5) * .30);
    gl_FragColor = vec4(color, .9 - .5 * pow(edge, 3.));
  }
`
export const plainVertex = /* glsl */ `
  varying vec3 vNormal, vView, vLocal;
  void main() {
    vec4 view = modelViewMatrix * vec4(position, 1.);
    vNormal = normalMatrix * normal; vView = view.xyz; vLocal = position;
    gl_Position = projectionMatrix * view;
  }
`

/**
 * One cilium is a strip that always faces the viewer. Its shape comes from the
 * angle along its length: straight and stiff in the power stroke, then curling
 * from the root and sweeping back low over the surface. It pushes to the rear
 * right, as seen from outside with the front up (Brette 2021).
 */
const ciliaVertex = /* glsl */ `
  attribute vec3 aRoot, aNormal, aBack;
  attribute vec4 aBeat; // lag, length, seed, in the groove
  uniform float uWidth, uGain, uReverse;
  varying float vAcross, vLength, vSharp, vPower, vGlow, vPixels, vEdge;
  const float POWER = ${powerShare.toFixed(4)};
  const float BACK = -1.02, AHEAD = 1.08;
  void main() {
    float beat = fract(uBeat - aBeat.x + (aBeat.z - .5) * .03);
    vec3 right = cross(aNormal, aBack); // seen from outside with the front up
    vec3 stroke = normalize(aBack * .94 * (1. - 2. * uReverse) + right * .34); // backing up, they push the other way
    vec3 aside = cross(aNormal, stroke);
    float q, lean = 0.;
    float push = step(beat, POWER);
    if (push > .5) { q = beat / POWER; q = mix(q, q * q * (3. - 2. * q), .7); }
    else { q = (beat - POWER) / (1. - POWER); lean = 1.12 * pow(max(sin(PI * q), 0.), .75); }
    vec3 up = aNormal * cos(lean) + aside * sin(lean);

    float along = position.x;
    vec3 at = vec3(0.), direction = up;
    const int STEPS = 12;
    float piece = 1. / float(STEPS);
    for (int i = 0; i < STEPS; i++) {
      float s = (float(i) + .5) * piece;
      float angle;
      if (push > .5) angle = mix(BACK, AHEAD, q) - .42 * s * sin(PI * q);
      else {
        float turned = clamp(q * 1.95 - s * .95, 0., 1.);
        turned = turned * turned * (3. - 2. * turned);
        angle = mix(AHEAD, BACK, turned) + .55 * s * sin(PI * q);
      }
      vec3 next = up * cos(angle) + stroke * sin(angle);
      float part = clamp((along - float(i) * piece) / piece, 0., 1.);
      if (i == 0 || part > 0.) { at += next * piece * part; direction = next; }
    }
    vec3 local = aRoot + at * aBeat.y;
    vec4 view = modelViewMatrix * vec4(local, 1.);
    float depth = max(-view.z, .02);
    vec3 heading = normalize((modelViewMatrix * vec4(direction, 0.)).xyz);
    vec3 side = cross(heading, normalize(-view.xyz));
    float seen = length(side.xy);
    side = seen > 1e-3 ? normalize(side) : vec3(1., 0., 0.);
    float real = uWidth * .5 * (1. - .28 * along) * uScale * uPixels / depth;
    float blur = defocus(depth) * .8;
    float size = sqrt(real * real + blur * blur + .42);
    vec3 n = normalize(normalMatrix * aNormal);
    vEdge = 1. - abs(dot(n, normalize(-view.xyz)));
    vAcross = position.y * 1.7; vLength = along; vSharp = real / size; vPixels = size;
    vPower = push; vGlow = uGain * vSharp * mix(1., smoothstep(.1, .4, seen), uClose);
    // Cilia on the near and far face would cover the inside, so from afar they stay faint.
    float front = dot(n, normalize(-view.xyz));
    vGlow *= mix(.03 + 1.25 * smoothstep(.79, .975, vEdge) + .14 * aBeat.w, 1., uClose);
    vGlow *= mix(1., mix(.4, smoothstep(-.42, -.12, front), uClose), step(front, 0.));
    // Those between the lens and the plane in focus would only be a blur across the view.
    vGlow *= mix(1., smoothstep(uFocus - uScale * 13., uFocus - uScale * 5., depth) * (.12 + .88 * smoothstep(.25, .8, vEdge)), uClose);
    gl_Position = projectionMatrix * view;
    vec2 shift = normalize(side.xy + 1e-6) * position.y * 1.7 * size;
    gl_Position.xy += shift * 2. / uViewport * gl_Position.w;
  }
`
const ciliaFragment = /* glsl */ `
  varying float vAcross, vLength, vSharp, vPower, vGlow, vPixels, vEdge;
  void main() {
    // Along a strip thinner than a pixel these run past their ends, so hold them in range.
    float vAlong = clamp(vLength, 0., 1.);
    float cap = clamp((vAlong - .97) / .03, 0., .999);
    float x = abs(vAcross) / sqrt(1. - cap * cap);
    float thread = exp(-x * x * 2.2);
    // Wide enough to see, a cilium is a clear rod: bright walls and a faint pair of tubes down the middle.
    float rod = smoothstep(1.08, .9, x) * (.42 + .85 * smoothstep(.45, .92, x) + .22 * exp(-sq((x - .14) * 12.)));
    float shape = mix(thread, rod, smoothstep(2.6, 5.5, vPixels) * smoothstep(.55, .9, vSharp));
    float tip = mix(smoothstep(1., .72, vAlong), 1., uClose);
    vec3 color = mix(vec3(.20, .48, 1.), mix(vec3(.30, .60, 1.), vec3(.55, .80, 1.), uClose), smoothstep(.0, .85, vAlong));
    color = mix(color, mix(vec3(.58, .80, 1.), vec3(1.25, .86, .36), uClose), vPower * mix(.75, .95, uClose));
    float light = (.42 + .58 * vPower) * (1. - .45 * vAlong) + .25 * exp(-vAlong * 14.);
    light *= mix(1., smoothstep(0., .05, vAlong), uClose);
    float glow = clamp(vGlow, 0., 2.);
    gl_FragColor = vec4(color * shape * tip * light * glow, uClose * .8 * smoothstep(1.05, .85, x) * clamp(vSharp, 0., 1.) * min(1., glow));
  }
`

function strip(segments: number) {
  const geometry = new InstancedBufferGeometry()
  const positions: number[] = [], index: number[] = []
  for (let i = 0; i <= segments; i++) {
    positions.push(i / segments, -1, 0, i / segments, 1, 0)
    if (i < segments) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2)
  }
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3))
  geometry.setIndex(index)
  return geometry
}

function cilia(random: () => number) {
  const planted = plantCilia(random)
  const root = new Float32Array(planted.length * 3), out = new Float32Array(planted.length * 3), back = new Float32Array(planted.length * 3), beat = new Float32Array(planted.length * 4)
  const point = new Vector3(), normal = new Vector3(), towardsBack = new Vector3()
  planted.forEach(({ t, turn, arc, length }, i) => {
    bodyPoint(t, turn, 1, point)
    bodyFrame(t, turn, normal, towardsBack)
    point.toArray(root, i * 3)
    normal.toArray(out, i * 3)
    towardsBack.toArray(back, i * 3)
    beat.set([waveLag(arc, turn), length, random(), inGroove(t, turn)], i * 4)
  })
  // With the whole cell in view a cilium is short, and half as many joints draw the same curve.
  const geometry = strip(14), simple = strip(7)
  for (const [name, values, size] of [['aRoot', root, 3], ['aNormal', out, 3], ['aBack', back, 3], ['aBeat', beat, 4]] as const) {
    const attribute = new InstancedBufferAttribute(values, size)
    geometry.setAttribute(name, attribute)
    simple.setAttribute(name, attribute)
  }
  geometry.instanceCount = simple.instanceCount = planted.length

  // Drawn from the far side forward, so that near cilia cover those behind them.
  const parts = [[root, 3, 'aRoot'], [out, 3, 'aNormal'], [back, 3, 'aBack'], [beat, 4, 'aBeat']] as const
  const kept = parts.map(([values]) => values.slice())
  const depth = new Float32Array(planted.length), rank = Array.from(depth.keys())
  const sort = (towards: Vector3) => {
    for (let i = 0; i < depth.length; i++) depth[i] = kept[0]![i * 3]! * towards.x + kept[0]![i * 3 + 1]! * towards.y + kept[0]![i * 3 + 2]! * towards.z
    rank.sort((a, b) => depth[a]! - depth[b]!)
    parts.forEach(([values, width, name], part) => {
      rank.forEach((from, to) => { for (let k = 0; k < width; k++) values[to * width + k] = kept[part]![from * width + k]! })
      geometry.getAttribute(name).needsUpdate = true
    })
  }
  return { geometry, simple, sort }
}

/** Trichocysts: short rods packed upright under the skin. They give the edge its fine comb. */
const rodVertex = /* glsl */ `
  attribute vec3 aRoot, aNormal;
  uniform float uGain;
  varying float vAcross, vAlong, vGlow;
  void main() {
    vec4 view = modelViewMatrix * vec4(aRoot - aNormal * (.5 + position.x * (2.6 + 2.8 * hash(aRoot))), 1.);
    float depth = max(-view.z, .02);
    vec2 side = (modelViewMatrix * vec4(aNormal, 0.)).yx * vec2(-1., 1.);
    float real = .22 * uScale * uPixels / depth, blur = defocus(depth);
    float size = sqrt(real * real + blur * blur + .4);
    vec3 n = normalize(normalMatrix * aNormal);
    float edge = 1. - abs(dot(n, normalize(-view.xyz)));
    vGlow = uGain * (.4 + .9 * hash(aRoot.zxy)) * real / size * smoothstep(.45, .97, edge); vAcross = position.y * 1.6; vAlong = position.x;
    gl_Position = projectionMatrix * view;
    gl_Position.xy += normalize(side + 1e-6) * position.y * 1.6 * size * 2. / uViewport * gl_Position.w;
  }
`
const rodFragment = /* glsl */ `
  varying float vAcross, vAlong, vGlow;
  void main() {
    float light = exp(-vAcross * vAcross * 2.4) * smoothstep(0., .12, vAlong) * smoothstep(1., .5, vAlong);
    gl_FragColor = vec4(vec3(.42, .68, 1.) * light * vGlow, 0.);
  }
`
function rods(random: () => number) {
  const places: number[] = [], normals: number[] = []
  const point = new Vector3(), normal = new Vector3(), back = new Vector3()
  for (const { t, turn } of plantCilia(random)) {
    const beside = turn + Math.PI / kineties
    bodyPoint(t, beside, 1, point)
    bodyFrame(t, beside, normal, back)
    places.push(point.x, point.y, point.z)
    normals.push(normal.x, normal.y, normal.z)
  }
  const geometry = strip(1)
  geometry.setAttribute('aRoot', new InstancedBufferAttribute(new Float32Array(places), 3))
  geometry.setAttribute('aNormal', new InstancedBufferAttribute(new Float32Array(normals), 3))
  geometry.instanceCount = places.length / 3
  return geometry
}

export function createCell(shared: Optics, detail: number) {
  const random = seeded(20261222)
  const group = new Group()
  const gain = { value: 1 }, ciliaGain = { value: 1 }, reverse = { value: 0 }
  const add = (geometry: BufferGeometry, material: ReturnType<typeof glow>, order: number) => {
    const mesh = new Mesh(geometry, material)
    mesh.renderOrder = order
    mesh.frustumCulled = false
    group.add(mesh)
    return mesh
  }
  const surface = skin(detail > 0.8 ? 1 : 0.72)
  add(surface, glow(shared, { vertexShader: skinVertex, fragmentShader: skinFragment, side: BackSide, uniforms: { uFar: { value: 0.35 } } }), 10)

  const nucleus = new SphereGeometry(1, 64, 40)
  const at = nucleus.getAttribute('position')
  const point = new Vector3()
  for (let i = 0; i < at.count; i++) {
    point.fromBufferAttribute(at, i)
    // A bean: one side dips in towards the mouth.
    point.y -= 0.2 * Math.exp(-((point.x / 0.5) ** 2)) * (point.y > 0 ? 1 : 0.4)
    at.setXYZ(i, point.x, point.y, point.z)
  }
  nucleus.scale(nucleusSize.x, nucleusSize.y, nucleusSize.z)
  nucleus.applyQuaternion(nucleusTilt)
  nucleus.computeVertexNormals()
  const middle = bodyPoint(parts.nucleus.t, parts.nucleus.turn, parts.nucleus.depth)
  nucleus.translate(middle.x, middle.y, middle.z)
  add(nucleus, glow(shared, { vertexShader: plainVertex, fragmentShader: nucleusFragment, depthWrite: true }), 11)

  const full = { value: new Vector2() }, menu = meals(random), rounds = { pump: 0.62, food: 0 }
  add(grains(Math.round(9500 * detail), random), glow(shared, { vertexShader: spriteVertex, fragmentShader: grainFragment, uniforms: { uGain: gain } }), 12)
  add(menu.geometry, glow(shared, { vertexShader: mealVertex, fragmentShader: bubbleFragment }), 13)
  add(pumps(random), glow(shared, { vertexShader: pumpVertex, fragmentShader: bubbleFragment, uniforms: { uFull: full } }), 14)
  add(rods(random), glow(shared, { vertexShader: rodVertex, fragmentShader: rodFragment, uniforms: { uGain: { value: 0.34 } } }), 15)
  const inside = [...group.children]
  add(surface, glow(shared, { vertexShader: skinVertex, fragmentShader: skinFragment, side: FrontSide, uniforms: { uFar: { value: 1 } } }), 16)
  const hair = cilia(random)
  const cover = add(hair.simple, glow(shared, { vertexShader: ciliaVertex, fragmentShader: ciliaFragment, uniforms: { uWidth: { value: ciliumWidth }, uGain: ciliaGain, uReverse: reverse } }), 17)

  return {
    group, gain, ciliaGain, reverse, sortCilia: hair.sort,
    /** Where the food that was swallowed last is now. */
    food: menu.food,
    /** The bubbles and the food go at their own pace; they are slow enough to watch as they are. */
    live(seconds: number) {
      rounds.pump = (rounds.pump + seconds / 9) % 1
      rounds.food = (rounds.food + seconds / 130) % 1
      full.value.set(fullness(rounds.pump), fullness(rounds.pump + 0.5))
      menu.move(rounds.food)
    },
    showInside(shown: boolean) { for (const mesh of inside) mesh.visible = shown },
    fineCilia(fine: boolean) { cover.geometry = fine ? hair.geometry : hair.simple },
    dispose() {
      hair.geometry.dispose()
      hair.simple.dispose()
      group.traverse(object => {
        if (!(object instanceof Mesh)) return
        object.geometry.dispose()
        ;(object.material as ReturnType<typeof glow>).dispose()
      })
    },
  }
}

/** Where a named part sits, in the cell's own space. */
export const partPlace = (id: PartId) => bodyPoint(parts[id].t, parts[id].turn, parts[id].depth)
