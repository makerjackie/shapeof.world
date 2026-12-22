/** Three diatoms, algae that live in boxes of glass: Navicula, Asterionella and Cyclotella. */
import { BackSide, BufferAttribute, FrontSide, Group, Matrix4, Quaternion, SphereGeometry, Vector3, type BufferGeometry } from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { bubbleFragment, bubbleVertex, tint } from './Cell'
import { seeded } from './body'
import { glow, type Optics } from './optics'
import { adder, tube, type Resident } from './resident'

/** Glass: bright edges, fine ribs, and the thin colours of a soap film. */
const glassFragment = /* glsl */ `
  uniform float uFront;
  varying vec3 vNormal, vView, vLocal; varying vec2 vGrid; varying float vKind;
  void main() {
    vec3 n = normalize(vNormal), v = normalize(-vView);
    float facing = abs(dot(n, v)), edge = max(1. - facing, 0.);
    vec3 light = sideLight(normalize(n.xy + 1e-4));
    vec3 film = .55 + .45 * cos(6.2832 * (facing * 1.25 + vGrid.x * .25 + vec3(.02, .30, .58)));
    float ribs, seam = 0., width_;
    if (vKind < .5) {
      // Navicula: ribs fan out from the middle; a slit runs down the centre of each face.
      float across = vLocal.y, lean = across * abs(across) * .02 * sign(vLocal.x);
      float x = (vLocal.x + lean) / .95; width_ = max(fwidth(x), 1e-3);
      ribs = smoothstep(.22 + width_, .22 - width_, abs(fract(x) - .5)) * smoothstep(.55, .2, width_);
      float gap = smoothstep(.35, .8, abs(across) - .55 * exp(-vLocal.x * vLocal.x * .10));
      ribs *= gap; seam = smoothstep(.20, .06, abs(across)) * smoothstep(.4, 1.2, abs(vLocal.x)) * smoothstep(.45, .75, facing);
    } else if (vKind < 1.5) {
      float x = vGrid.x * 62.; width_ = max(fwidth(x), 1e-3); ribs = smoothstep(.2 + width_, .2 - width_, abs(fract(x) - .5)) * smoothstep(.55, .2, width_) * .8;
    } else {
      // Cyclotella: a drum whose rim is ribbed like a coin.
      float r = length(vLocal.xy), x = atan(vLocal.y, vLocal.x) * 9.5; width_ = max(fwidth(x), 1e-3);
      ribs = smoothstep(.22 + width_, .22 - width_, abs(fract(x) - .5)) * smoothstep(.55, .2, width_) * smoothstep(6.6, 7.4, r);
      ribs += smoothstep(.62, .85, noise(vec3(vLocal.xy * 1.7, 2.))) * smoothstep(6.4, 5.4, r) * .5;
    }
    vec3 color = light * (pow(edge, 3.2) * .50 + smoothstep(.80, .97, edge) * .85) * mix(.45, 1., uFront);
    color += mix(film, vec3(.85, .95, 1.), .35) * ribs * (.13 + .30 * edge) * mix(.4, 1., uFront);
    color += film * (.020 + .05 * edge) + vec3(1., .95, .8) * seam * .42 * uFront;
    color += vec3(1.) * pow(max(dot(reflect(-v, n), normalize(vec3(-.5, .65, .57))), 0.), 40.) * .5 * uFront;
    gl_FragColor = vec4(color, .10 * uFront);
  }
`
const glassVertex = /* glsl */ `
  attribute vec2 aGrid; attribute float aKind;
  varying vec3 vNormal, vView, vLocal; varying vec2 vGrid; varying float vKind;
  void main() { vec4 view = modelViewMatrix * vec4(position, 1.); vNormal = normalMatrix * normal; vView = view.xyz; vLocal = position; vGrid = aGrid; vKind = aKind; gl_Position = projectionMatrix * view; }
`
const kinded = (geometry: BufferGeometry, kind: number) => { geometry.setAttribute('aKind', new BufferAttribute(new Float32Array(geometry.getAttribute('position').count).fill(kind), 1)); return geometry }

export function createDiatoms(shared: Optics): Resident {
  const random = seeded(33), group = new Group()
  const glass = [glow(shared, { vertexShader: glassVertex, fragmentShader: glassFragment, side: BackSide, uniforms: { uFront: { value: 0 } } }), glow(shared, { vertexShader: glassVertex, fragmentShader: glassFragment, side: FrontSide, uniforms: { uFront: { value: 1 } } })] as const
  const filling = glow(shared, { vertexShader: bubbleVertex, fragmentShader: bubbleFragment })
  const shell = (geometry: BufferGeometry, contents: BufferGeometry[]) => {
    const one = new Group(), add = adder(one)
    add(geometry, glass[0], 10); add(mergeGeometries(contents)!, filling, 11); add(geometry, glass[1], 13)
    group.add(one)
    return one
  }
  const blob = (at: [number, number, number], size: [number, number, number], color: [number, number, number], kind: number) => {
    const geometry = new SphereGeometry(1, 28, 20); geometry.scale(...size); geometry.translate(...at); return tint(geometry, color, kind)
  }
  const amber: [number, number, number] = [1, 0.60, 0.10]

  // Navicula, the little boat.
  const half = 26, wide = 6.2
  const boat = kinded(tube((t, turn, out) => {
    const x = half * (1 - 2 * t), w = wide * (1 - Math.abs(x / half) ** 2.15) ** 0.82 + 0.02
    return out.set(x, w * Math.cos(turn), Math.sign(Math.sin(turn)) * Math.abs(Math.sin(turn)) ** 0.7 * Math.min(w, 3.6) * 0.95)
  }, 150, 60), 0)
  const navicula = shell(boat, [
    blob([0, 3.3, 0], [18, 1.25, 2.6], amber, 1), blob([0, -3.3, 0], [18, 1.25, 2.6], amber, 1),
    blob([0, 0, 0], [2.4, 2.1, 2], [0.45, 0.6, 0.8], 1), blob([10.5, 0.2, 0.4], [1.7, 1.6, 1.6], [1, 0.9, 0.6], 0), blob([-11, -0.2, -0.3], [1.9, 1.7, 1.7], [1, 0.9, 0.6], 0),
  ])

  // Asterionella, eight needles joined at one end into a star.
  const rod = 58, needles: BufferGeometry[] = [], freight: BufferGeometry[] = []
  for (let i = 0; i < 8; i++) {
    const needle = tube((t, turn, out) => {
      const w = 0.95 + 0.75 * Math.exp(-(((t - 0.02) / 0.035) ** 2)) + 0.5 * Math.exp(-(((t - 0.985) / 0.02) ** 2)), cap = Math.sqrt(Math.max(0, 1 - Math.max(0, (Math.abs(t - 0.5) - 0.485) / 0.015) ** 2))
      return out.set(3.2 + rod * t, w * cap * Math.cos(turn), w * cap * Math.sin(turn))
    }, 70, 16)
    const turn = new Matrix4().makeRotationZ(i / 8 * Math.PI * 2 + 0.1).multiply(new Matrix4().makeRotationY((random() - 0.5) * 0.35))
    needle.applyMatrix4(turn); needles.push(kinded(needle, 1))
    for (const at of [0.3, 0.42, 0.58, 0.7]) { const bit = blob([3 + rod * at, 0, 0], [3.1, 0.62, 0.62], amber, 1); bit.applyMatrix4(turn); freight.push(bit) }
  }
  const star = shell(mergeGeometries(needles)!, freight)

  // Cyclotella, a pillbox.
  const drum = kinded(tube((t, turn, out) => {
    const a = (t - 0.5) * Math.PI, flat = 10
    const r = flat * Math.min(1, Math.cos(a) * 1.9) ** 0.5, z = 3.1 * Math.sign(Math.sin(a)) * Math.min(1, Math.abs(Math.sin(a)) * 1.25) ** 0.8
    return out.set(r * Math.cos(turn), r * Math.sin(turn), -z)
  }, 60, 96), 2)
  const discs = Array.from({ length: 9 }, (_, i) => blob([Math.cos(i * 0.7) * 6.4, Math.sin(i * 0.7) * 6.4, (random() - 0.5) * 2], [1.7, 1.5, 0.8], amber, 1))
  const cyclotella = shell(drum, discs)

  const at = new Vector3(260, -930, 330)
  group.position.copy(at)
  // Side by side on a wide screen, one above the other on a tall one.
  const places = { wide: [[37, -20, 14], [-26, 6, -22], [56, 24, -4]], tall: [[14, -58, 14], [0, 14, -22], [-34, 82, -4]] } as const
  const stacked = new Vector3(), spots = { glass: new Vector3(), star: new Vector3(), drum: new Vector3() }
  let time = 0
  return {
    id: 'diatom', group, at, size: 150, front: 6, face: new Quaternion(), spots,
    update(seconds, tall) {
      time += seconds
      ;[navicula, star, cyclotella].forEach((one, i) => one.position.fromArray(places.wide[i]!).lerp(stacked.fromArray(places.tall[i]!), tall))
      spots.glass.set(13, 3, 3).applyQuaternion(navicula.quaternion).add(navicula.position); spots.star.copy(star.position); spots.drum.copy(cyclotella.position)
      navicula.rotation.set(Math.sin(time * 0.32) * 0.75 + 0.25, Math.sin(time * 0.21) * 0.25, 0.30 + Math.sin(time * 0.13) * 0.08)
      star.rotation.set(0.35 + Math.sin(time * 0.17) * 0.25, 0.3 + Math.sin(time * 0.12) * 0.3, time * 0.07)
      cyclotella.rotation.set(0.5 + Math.sin(time * 0.24) * 0.5, -0.5 + Math.cos(time * 0.2) * 0.4, time * 0.1)
    },
  }
}
