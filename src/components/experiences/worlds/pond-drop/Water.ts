/** What drifts in the water: green algae, scraps and dust, and the other Paramecia further off. */
import { BufferAttribute, Group, InstancedBufferAttribute, InstancedBufferGeometry, Matrix4, Mesh, Quaternion, Vector3, type Texture } from 'three'
import { seeded } from './body'
import { drop } from './Drop'
import { paramecium } from './model'
import { glow, type Optics } from './optics'

const quad = () => {
  const geometry = new InstancedBufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3))
  geometry.setIndex([0, 1, 2, 0, 2, 3])
  return geometry
}

/**
 * Specks fill a box that repeats, so the swimmer never runs out of water. They
 * part around the cell: each one is moved outward by just the room the body takes.
 */
const speckVertex = /* glsl */ `
  attribute vec3 aSeed; attribute vec4 aLook; attribute vec3 aColor;
  uniform vec3 uShift; uniform float uBox, uShow, uSide, uWrap; uniform mat4 uToCell, uFromCell;
  varying vec2 vAt; varying vec3 vColor; varying float vSharp, vPixels, vSeed, vKind;
  void main() {
    vec3 place = uWrap > .5 ? (fract(aSeed - uShift) - .5) * uBox : aSeed - uShift;
    vec3 cell = (uToCell * vec4(place, 1.)).xyz;
    float x = cell.x / ${(paramecium.length / 2 + 4).toFixed(1)};
    float body = ${(paramecium.width / 2 + 5).toFixed(1)} * sqrt(max(0., 1. - x * x));
    float r = length(cell.yz) + 1e-3;
    cell.yz *= sqrt(r * r + body * body) / r;
    place = (uFromCell * vec4(cell, 1.)).xyz;
    vec4 view = modelViewMatrix * vec4(place, 1.);
    float depth = -view.z;
    float edge = uWrap > .5 ? smoothstep(.5, .38, max(max(abs(place.x), abs(place.y)), abs(place.z)) / uBox) : 1.;
    float real = aLook.x * uScale * uPixels / max(depth, .05), blur = defocus(max(depth, .05));
    float size = sqrt(real * real + blur * blur + .5);
    vSharp = real / size; vPixels = size; vAt = position.xy * 1.25; vSeed = aLook.w; vKind = aLook.y;
    // Nothing may fill the whole picture as it drifts past the lens.
    float near = smoothstep(.35, 1.1, depth) * smoothstep(.10, .03, size / uViewport.y);
    vColor = aColor * aLook.z * mix(vSharp * vSharp, vSharp, .12) * edge * near * uShow;
    gl_Position = projectionMatrix * view;
    gl_Position.xy += position.xy * 1.25 * size * 2. / uViewport * gl_Position.w;
    float side = uSide * (depth - uFocus);
    if (depth < .3 || vColor.r + vColor.g + vColor.b < .002 || side < 0.) gl_Position = vec4(2., 2., 2., 1.);
  }
`
const speckFragment = /* glsl */ `
  varying vec2 vAt; varying vec3 vColor; varying float vSharp, vPixels, vSeed, vKind;
  void main() {
    float r = length(vAt);
    if (r > 1.25) discard;
    float point = exp(-r * r * 3.);
    // Out of focus, a point becomes a disc with a bright border, blue outside and warm inside.
    vec3 ring = vec3(smoothstep(.62, .93, r), smoothstep(.58, .95, r), smoothstep(.52, .98, r));
    vec3 disc = smoothstep(1.08, .84, r) * (.30 + .42 * ring * vec3(.85, .95, 1.15));
    vec3 color = vColor;
    vec3 seen;
    if (vKind > .5) {
      // A green cell: bright limb, chloroplast inside, everything softer as it leaves focus.
      vec2 at = vAt; float z = sqrt(max(0., 1. - min(r * r, 1.)));
      float grain = noise(vec3(at * 4.5, vSeed * 40.)) * .6 + noise(vec3(at * 10., vSeed * 90.)) * .4;
      float cup = smoothstep(-.35, .5, r - .25 + .5 * dot(at, vec2(cos(vSeed * 40.), sin(vSeed * 40.))));
      vec3 cell = color * (.20 + .75 * grain * cup) * smoothstep(1.02, .9, r);
      cell += (color * .8 + .25 * vec3(.7, 1., .8) * dot(color, vec3(.4))) * smoothstep(.70, .93, r) * smoothstep(1.04, .97, r) * 1.6;
      seen = mix(color * disc * .8, cell, smoothstep(.5, .95, vSharp));
      seen = mix(color * point * 1.5, seen, smoothstep(1.8, 5., vPixels));
    } else {
      seen = color * mix(vec3(point) * 1.4, mix(disc, vec3(point * 1.4), smoothstep(.55, .9, vSharp)), smoothstep(2., 4., vPixels));
    }
    gl_FragColor = vec4(seen, 0.);
  }
`

type Layer = { box: number; count: number; radius: [number, number]; ideal: number; green: number; gain: number }
const layers: Layer[] = [
  { box: 1500, count: 260, radius: [0.8, 3.6], ideal: 300, green: 0.05, gain: 0.8 },
  { box: 460, count: 460, radius: [0.3, 1.1], ideal: 80, green: 0.008, gain: 0.85 },
  { box: 120, count: 130, radius: [0.2, 0.5], ideal: 16, green: 0, gain: 0.6 },
  { box: 26, count: 170, radius: [0.02, 0.09], ideal: 2.6, green: 0, gain: 0.6 },
]

function specks(seeds: number[], random: () => number, radius: [number, number], green: number, gain: number) {
  const count = seeds.length / 3
  const look = new Float32Array(count * 4), color = new Float32Array(count * 3)
  for (let i = 0; i < count; i++) {
    const isGreen = random() < green
    const size = isGreen ? radius[1] * (0.6 + random() * 1.2) : radius[0] + (radius[1] - radius[0]) * random() ** 3
    look.set([size, isGreen ? 1 : 0, gain * (isGreen ? 0.25 + random() * 0.45 : 0.25 + random() ** 2 * 0.9), random()], i * 4)
    const hue = random()
    color.set(isGreen ? (hue < 0.7 ? [0.5, 0.92, 0.14] : [0.85, 0.82, 0.16]) : hue < 0.7 ? [0.4, 0.64, 1] : hue < 0.95 ? [1, 0.8, 0.5] : [0.55, 0.5, 1], i * 3)
  }
  const geometry = quad()
  geometry.setAttribute('aSeed', new InstancedBufferAttribute(new Float32Array(seeds), 3))
  geometry.setAttribute('aLook', new InstancedBufferAttribute(look, 4))
  geometry.setAttribute('aColor', new InstancedBufferAttribute(color, 3))
  geometry.instanceCount = count
  return geometry
}

/** Half the size, in micrometres, of the portrait the others wear: the cell with its cilia. */
export const portraitHalf = { along: 140, across: 44 }
/** The other Paramecia are flat pictures of the real model, softened by how far they are from focus. */
const swimmerVertex = /* glsl */ `
  attribute vec3 aFrom; attribute vec4 aAim; // heading, brightness
  varying vec2 vAt; varying float vGlow, vBlur, vSmall;
  void main() {
    vec4 view = modelViewMatrix * vec4(aFrom, 1.);
    vec3 heading = normalize((modelViewMatrix * vec4(aAim.xyz, 0.)).xyz);
    float depth = max(-view.z, .05), per = uScale * uPixels / depth;
    vec2 along = normalize(heading.xy + 1e-5), across = vec2(-along.y, along.x);
    vec2 half_ = vec2(${portraitHalf.along.toFixed(1)} * max(length(heading.xy), .3), ${portraitHalf.across.toFixed(1)}) * per;
    // Large ones stay a little soft, so the eye goes to the one in focus.
    float blur = max(defocus(depth) + .4, (half_.y - 26.) * .22);
    vec2 reach = half_ + blur;
    vAt = position.xy * reach / half_; vBlur = blur / half_.y; vSmall = smoothstep(17., 7., half_.y);
    vGlow = abs(aAim.w) * smoothstep(.5, 1.8, depth);
    vAt.y *= sign(aAim.w);
    vec2 shift = along * position.x * reach.x + across * position.y * reach.y;
    gl_Position = projectionMatrix * view;
    gl_Position.xy += shift * 2. / uViewport * gl_Position.w;
  }
`
const swimmerFragment = /* glsl */ `
  uniform sampler2D uPortrait;
  varying vec2 vAt; varying float vGlow, vBlur, vSmall;
  void main() {
    vec2 tall = vec2(textureSize(uPortrait, 0));
    float wide = vBlur * tall.y * .5, level = max(0., log2(max(wide, 1e-3)) - .4);
    vec2 step_ = wide * .62 / tall;
    vec4 seen = vec4(0.);
    for (int i = 0; i < 9; i++) {
      float n = float(i), turn = n * 2.39996, far = sqrt(n / 8.);
      seen += textureLod(uPortrait, vAt * .5 + .5 + vec2(cos(turn), sin(turn)) * far * step_ * 1.4, level);
    }
    seen /= 9.;
    vec2 past = max(abs(vAt) - 1., 0.) / max(vBlur, 1e-3);
    float fade = smoothstep(1., .2, max(past.x, past.y));
    // Far out of focus only a soft round patch is left, never the edge of the picture.
    fade *= mix(1., smoothstep(1., .1, length(vAt) / (1. + vBlur)), smoothstep(.25, 1.1, vBlur));
    // As a speck to the naked eye it is simply a pale glint.
    vec3 color = mix(seen.rgb, vec3(.70, .88, 1.) * min(1., dot(seen.rgb, vec3(1.1))) * 1.25, vSmall);
    gl_FragColor = vec4(color, seen.a * .8) * fade * vGlow;
  }
`

/** A closed path that keeps inside the drop. */
export type Path = { centre: Vector3; size: Vector3; phase: Vector3; tilt: Quaternion; at: number; speed: number }
export const onPath = ({ centre, size, phase, tilt }: Path, at: number, out: Vector3) => out.set(
  size.x * Math.sin(at + phase.x),
  size.y * Math.sin(at * 2 + phase.y),
  size.z * Math.cos(at + phase.z),
).applyQuaternion(tilt).add(centre)
const slopeA = new Vector3(), slopeB = new Vector3()
/** Moves along the path by a real distance in micrometres. */
export function swim(path: Path, distance: number) {
  const steps = Math.max(1, Math.ceil(Math.abs(distance) / 60))
  for (let i = 0; i < steps; i++) {
    onPath(path, path.at + 0.002, slopeA).sub(onPath(path, path.at - 0.002, slopeB)).divideScalar(0.004)
    path.at += distance / steps / Math.max(80, slopeA.length())
  }
}

/** How far the water reaches from the middle line at a height. */
export const wallAt = (y: number) => drop.outline.find(point => point.z >= y)?.r ?? 0
const bodyRoom = paramecium.length / 2 + 30
const staysInside = (path: Path) => Array.from({ length: 72 }, (_, i) => onPath(path, i / 72 * Math.PI * 2, new Vector3()))
  .every(({ x, y, z }) => Math.hypot(x, z) < wallAt(y) - bodyRoom)

export function createPaths(random: () => number): Path[] {
  const one = (first: boolean): Path => ({
    centre: first ? new Vector3(60, 60, 0) : new Vector3((random() - 0.5) * 900, -700 + random() * 1700, (random() - 0.5) * 900),
    size: first ? new Vector3(980, 210, 620) : new Vector3(260 + random() * 460, 120 + random() * 330, 260 + random() * 420),
    phase: new Vector3(random() * 6, random() * 6, random() * 6),
    tilt: new Quaternion().setFromAxisAngle(new Vector3(random() - 0.5, random() - 0.5, random() - 0.5).normalize(), first ? 0.12 : random() * 1.2),
    at: random() * 6,
    speed: paramecium.speed * (first ? 1 : 0.45 + random() * 0.6),
  })
  const paths = [one(true)]
  while (paths.length < 14) {
    const path = one(false)
    if (staysInside(path)) paths.push(path)
  }
  return paths
}

/** How long it backs up, turns and picks up speed again after it runs into something, in seconds. */
export const dodge = { back: 0.2, turn: 0.26, go: 0.16 }
/** The one the lens follows. It swims along its path; when it is touched it backs up, swings its front around and leaves another way. */
function createHero(path: Path, random: () => number) {
  const front = new Vector3(), place = new Vector3(), from = new Vector3(), to = new Vector3(), pivot = new Vector3(), reach = paramecium.length * 0.42
  let spent = -1, next = path
  const heading = (of: Path, out: Vector3) => onPath(of, of.at + 0.004, out).sub(onPath(of, of.at, place)).normalize()
  /** Another closed path that starts here, in this direction, and never touches the edge of the drop. */
  const leave = (at: Vector3, way: Vector3) => {
    for (let i = 0; i < 60; i++) {
      const made: Path = { centre: new Vector3(), size: new Vector3(420 + random() * 560, 90 + random() * 130, 300 + random() * 330), phase: new Vector3(), tilt: new Quaternion(), at: random() * Math.PI * 2, speed: path.speed }
      made.tilt.setFromUnitVectors(heading(made, new Vector3()), way)
      made.tilt.premultiply(new Quaternion().setFromAxisAngle(way, (random() - 0.5) * 1.2))
      onPath(made, made.at, place)
      made.centre.copy(at).sub(place)
      if (staysInside(made)) return made
    }
    return null
  }
  return {
    /** 0 pushing forward, 1 with all cilia turned the other way. */
    reverse: 0,
    get busy() { return spent >= 0 },
    startle() { if (spent < 0) spent = 0 },
    pose(at: Vector3, ahead: Vector3) {
      if (spent >= dodge.back && spent < dodge.back + dodge.turn) {
        const x = (spent - dodge.back) / dodge.turn
        ahead.copy(from).lerp(to, x * x * (3 - 2 * x)).normalize()
        return at.copy(pivot).addScaledVector(ahead, reach)
      }
      heading(path, ahead)
      return onPath(path, path.at, at)
    },
    move(seconds: number) {
      const ramp = (time: number) => Math.min(1, Math.max(0, time))
      if (spent < 0) { this.reverse = 0; swim(path, path.speed * seconds); return }
      const before = spent
      spent += seconds
      if (spent < dodge.back) {
        this.reverse = ramp(spent / 0.03)
        swim(path, path.speed * seconds * (1 - 1.8 * ramp(spent / 0.04)) * ramp((dodge.back - spent) / 0.04))
      } else if (spent < dodge.back + dodge.turn) {
        if (before < dodge.back) {
          onPath(path, path.at, place); heading(path, from)
          onPath(path, path.at, pivot).addScaledVector(from, -reach)
          // Sideways by a good part of a right angle, whichever way there is room for.
          for (const angle of [1.25, -1.25, 0.9, -0.9, 1.6, -1.6, 0.6, -0.6, 2.1, -2.1, 2.7]) {
            to.copy(from).applyAxisAngle(front.set(0, 1, 0), angle); to.y = to.y * 0.5 + (random() - 0.5) * 0.25; to.normalize()
            const found = leave(front.copy(pivot).addScaledVector(to, reach), to)
            if (found) { next = found; break }
            to.copy(from); next = path
          }
        }
        this.reverse = 1 - ramp((spent - dodge.back) / (dodge.turn * 0.7))
      } else {
        if (before < dodge.back + dodge.turn && next !== path) Object.assign(path, next)
        this.reverse = 0
        swim(path, path.speed * seconds * ramp((spent - dodge.back - dodge.turn) / dodge.go + 0.05))
        if (spent > dodge.back + dodge.turn + dodge.go) spent = -1
      }
    },
  }
}

export function createWater(shared: Optics, detail: number) {
  const random = seeded(77)
  const group = new Group()
  const toCell = { value: new Matrix4() }, fromCell = { value: new Matrix4() }
  const meshes = layers.flatMap(layer => {
    const seeds: number[] = []
    for (let i = 0; i < Math.round(layer.count * detail); i++) seeds.push(random(), random(), random())
    const geometry = specks(seeds, random, layer.radius, layer.green, layer.gain)
    const shift = { value: new Vector3() }, show = { value: 0 }
    return [1, -1].map(side => {
      const mesh = new Mesh(geometry, glow(shared, {
        vertexShader: speckVertex, fragmentShader: speckFragment, depthTest: false,
        uniforms: { uShift: shift, uBox: { value: layer.box }, uShow: show, uSide: { value: side }, uWrap: { value: 1 }, uToCell: toCell, uFromCell: fromCell },
      }))
      mesh.renderOrder = side > 0 ? 4 : 20
      return { mesh, layer, shift: shift.value, show }
    })
  })

  // Things large enough to be seen in the whole drop stay where they are.
  const fixed: number[] = []
  while (fixed.length < 220 * 3) {
    const x = (random() * 2 - 1) * drop.radius, y = drop.bottom + random() * (drop.top * 0.8 - drop.bottom), z = (random() * 2 - 1) * drop.radius
    if (Math.hypot(x, z) < wallAt(y) - 110) fixed.push(x, y, z)
  }
  const still = { value: new Vector3() }, stillShow = { value: 1 }
  const settled = new Mesh(specks(fixed, random, [3, 9], 0.45, 1), glow(shared, {
    vertexShader: speckVertex, fragmentShader: speckFragment, depthTest: false,
    uniforms: { uShift: still, uBox: { value: 1 }, uShow: stillShow, uSide: { value: 0 }, uWrap: { value: 0 }, uToCell: toCell, uFromCell: fromCell },
  }))
  settled.renderOrder = 5
  group.add(settled, ...meshes.map(({ mesh }) => mesh))
  for (const child of group.children) child.frustumCulled = false

  // The others. The first is the one the lens follows, drawn here only while it is a speck.
  const others = createPaths(random)
  const from = new Float32Array(others.length * 3), aim = new Float32Array(others.length * 4)
  const far = quad()
  const fromAttribute = new InstancedBufferAttribute(from, 3), aimAttribute = new InstancedBufferAttribute(aim, 4)
  far.setAttribute('aFrom', fromAttribute)
  far.setAttribute('aAim', aimAttribute)
  far.instanceCount = others.length
  const portrait = { value: null as Texture | null }
  const swimmers = new Mesh(far, glow(shared, { vertexShader: swimmerVertex, fragmentShader: swimmerFragment, depthTest: false, uniforms: { uPortrait: portrait } }))
  swimmers.renderOrder = 6
  swimmers.frustumCulled = false

  const place = new Vector3(), ahead = new Vector3(), hero = createHero(others[0]!, seeded(19))
  return {
    /** Specks are placed relative to the point in focus. */
    group, swimmers, portrait, hero, toCell: toCell.value, fromCell: fromCell.value,
    update(seconds: number, drift: Vector3, focus: Vector3, halfHeight: number, heroAsSpeck: number) {
      for (const { layer, shift, show } of meshes) {
        shift.set(((drift.x / layer.box) % 1 + 1) % 1, ((drift.y / layer.box) % 1 + 1) % 1, ((drift.z / layer.box) % 1 + 1) % 1)
        const away = Math.log(halfHeight / layer.ideal)
        show.value = Math.exp(-((away / (away > 0 ? 0.62 : 1.5)) ** 2))
      }
      for (const { mesh, show } of meshes) mesh.visible = show.value > 0.02
      still.value.copy(focus)
      stillShow.value = 0.3 + 0.7 * heroAsSpeck
      others.forEach((path, i) => {
        if (i === 0) { hero.move(seconds); hero.pose(place, ahead) } else { swim(path, path.speed * seconds); onPath(path, path.at, place); onPath(path, path.at + 0.01, ahead).sub(place).normalize() }
        place.toArray(from, i * 3); ahead.toArray(aim, i * 4)
        aim[i * 4 + 3] = i === 0 ? heroAsSpeck : (0.45 + 0.4 * heroAsSpeck) * (i % 2 ? 1 : -1)
      })
      fromAttribute.needsUpdate = true
      aimAttribute.needsUpdate = true
    },
    dispose() {
      for (const mesh of [settled, swimmers, ...meshes.map(item => item.mesh)]) { mesh.geometry.dispose(); mesh.material.dispose() }
    },
  }
}
