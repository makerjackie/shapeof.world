/** Euglena: a green spindle that swims with one whip and turns as it goes. */
import { BackSide, BufferAttribute, BufferGeometry, CatmullRomCurve3, DoubleSide, FrontSide, Group, Quaternion, SphereGeometry, TubeGeometry, Vector3 } from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { bubbleVertex, tint } from './Cell'
import { createChloroplasts, euglenaPoint, spindle } from './Chloroplast'
import { seeded } from './body'
import { clamp, euglena } from './model'
import { glow, type Optics } from './optics'
import { adder, ribbon, skinVertex, tube, X, Y, type Resident } from './resident'

/** Living pigment: grainy, and the edge keeps its own colour. */
const pigmentFragment = /* glsl */ `
  uniform float uPeel;
  varying vec3 vNormal, vView, vLocal, vColor; varying float vKind;
  void main() {
    vec3 n = normalize(vNormal), v = normalize(-vView);
    float facing = abs(dot(n, v)), edge = max(1. - facing, 0.);
    float grain = .55 + .55 * noise(vLocal * 2.3) + .35 * noise(vLocal * 6.);
    float key = max(dot(n, normalize(vec3(-.45, .70, .55))), 0.);
    vec3 color = vColor * (.05 + .30 * key) * grain + (vColor * .8 + .10 * sideLight(normalize(n.xy + 1e-4))) * (pow(edge, 3.) * .34 + smoothstep(.70, .93, edge) * .30);
    // With the lens at one chloroplast, what lies behind it steps back into the dark.
    gl_FragColor = vec4(color * (1. - .72 * uPeel) * mix(1., .14, uPeel * smoothstep(.0, 1.2, (-vView.z - uFocus) / max(uScale * 6., 1e-3))), .66);
  }
`
/** The mitochondrion: a smooth thread that is mostly outline. */
const netFragment = /* glsl */ `
  uniform float uPeel;
  varying vec3 vNormal, vView, vLocal, vColor; varying float vKind;
  void main() {
    vec3 n = normalize(vNormal), v = normalize(-vView);
    float edge = max(1. - abs(dot(n, v)), 0.), bars = noise(vLocal * 7.);
    vec3 color = vec3(.42, .44, .86) * (pow(edge, 2.4) * .42 + .035 + .05 * bars) + vec3(.9, .7, .6) * smoothstep(.75, .98, edge) * .10;
    float behind = smoothstep(.0, 1., (-vView.z - uFocus) / max(uScale * 6., 1e-3));
    gl_FragColor = vec4(color, .34) * mix(1., .55 - .45 * behind, uPeel);
  }
`
/** Grains of stored sugar, and the clear pocket at the front: hard, clear, with a bright outline. */
const sugarFragment = /* glsl */ `
  uniform float uPeel;
  varying vec3 vNormal, vView, vLocal, vColor; varying float vKind;
  void main() {
    vec3 n = normalize(vNormal), v = normalize(-vView);
    float facing = abs(dot(n, v)), edge = max(1. - facing, 0.);
    vec3 light = mix(vec3(.62, .84, 1.), sideLight(normalize(n.xy + 1e-4)), .45);
    vec3 color = vec3(.012, .035, .060) * facing + light * (pow(edge, 3.) * .50 + smoothstep(.74, .95, edge) * .55);
    color += vec3(1.) * pow(max(dot(n, normalize(vec3(-.45, .6, .66))), 0.), 60.) * .8;
    float behind = smoothstep(.0, 1., (-vView.z - uFocus) / max(uScale * 6., 1e-3));
    gl_FragColor = vec4(color, .42) * mix(1., .50 - .40 * behind, uPeel);
  }
`
/** A supple coat of strips that wind round the body. */
const coatFragment = /* glsl */ `
  uniform float uFront, uPeel; uniform vec3 uPeelAt;
  varying vec3 vNormal, vView, vLocal; varying vec2 vGrid;
  void main() {
    vec3 n = normalize(vNormal), v = normalize(-vView);
    float edge = max(1. - abs(dot(n, v)), 0.);
    vec3 light = mix(sideLight(normalize(n.xy + 1e-4)), vec3(.62, 1., .50), .45);
    vec3 color = light * (pow(edge, 4.5) * .75 + smoothstep(.86, .985, edge) * 1.1) * mix(.4, 1., uFront);
    float strip = vGrid.y * ${(40 / (Math.PI * 2)).toFixed(4)} + vGrid.x * 34.;
    float wide = max(fwidth(strip), 1e-3), line_ = smoothstep(.17 + wide, .17 - wide, abs(fract(strip) - .5)) * smoothstep(.7, .25, wide);
    color += light * line_ * (.045 + .30 * edge * edge) * uFront;
    color += vec3(.012, .050, .020) * (.4 + noise(vLocal * .5)) * uFront;
    // The coat opens like a curtain in front of the chloroplast the lens goes to.
    float shut = 1. - uPeel * mix(smoothstep(12., 6., distance(vLocal, uPeelAt)), 1., smoothstep(.6, 1., uPeel) * .8);
    gl_FragColor = vec4(color, .16 * uFront) * shut;
  }
`
const lashVertex = /* glsl */ `
  uniform float uClock, uRoll;
  varying float vAcross, vAlong, vGlow, vPixels, vSharp;
  vec3 at(float s) {
    vec3 p = vec3(${(euglena.length / 2 - 0.5).toFixed(2)}, .1, 0.);
    float side = uRoll + .7 * sin(6.2832 * uClock);
    vec3 out_ = vec3(0., cos(side), sin(side)), wide = vec3(0., -sin(side), cos(side));
    const int STEPS = 26;
    for (int i = 0; i < STEPS; i++) {
      float q = (float(i) + .5) / float(STEPS);
      float piece = clamp(s * float(STEPS) - float(i), 0., 1.);
      if (piece <= 0.) break;
      // It leaves at the front, bends round and trails beside the body while waves run along it.
      float bend = 2.25 * smoothstep(.04, .42, q) + .85 * sin(6.2832 * (q * 1.7 - uClock)) * smoothstep(.0, .3, q);
      float twist = .55 * cos(6.2832 * (q * 1.7 - uClock)) * smoothstep(.05, .4, q);
      p += (vec3(cos(bend), 0., 0.) + out_ * sin(bend) + wide * twist) * piece * ${(euglena.whip / 26).toFixed(4)};
    }
    return p;
  }
  void main() {
    vec4 a = modelViewMatrix * vec4(at(position.x), 1.), b = modelViewMatrix * vec4(at(min(1., position.x + .04)), 1.), c = modelViewMatrix * vec4(at(max(0., position.x - .04)), 1.);
    float depth = max(-a.z, .02), real = .2 * uScale * uPixels / depth, blur = defocus(depth) * .6, size = sqrt(real * real + blur * blur + .45);
    vec2 side = normalize((b.xy - c.xy).yx * vec2(-1., 1.) + 1e-6);
    vAcross = position.y * 1.6; vAlong = position.x; vSharp = real / size; vPixels = size; vGlow = vSharp;
    gl_Position = projectionMatrix * a;
    gl_Position.xy += side * position.y * 1.6 * size * 2. / uViewport * gl_Position.w;
  }
`
const lashFragment = /* glsl */ `
  varying float vAcross, vAlong, vGlow, vPixels, vSharp;
  void main() {
    float x = abs(vAcross), thread = exp(-x * x * 2.2), rod = smoothstep(1.08, .9, x) * (.42 + .85 * smoothstep(.45, .92, x));
    gl_FragColor = vec4(mix(vec3(.85, 1., .70), vec3(1.1, .92, .55), vAlong) * mix(thread, rod, smoothstep(3., 6., vPixels) * smoothstep(.55, .9, vSharp)) * vGlow * smoothstep(1., .9, vAlong) * 1.05, 0.);
  }
`

export function createEuglena(shared: Optics): Resident {
  const random = seeded(12), group = new Group(), body = new Group(), add = adder(body), addOut = adder(group)
  group.add(body)
  const coat = tube((t, turn, out) => euglenaPoint(t, turn, 1, out), 130, 64)
  const inside: BufferGeometry[] = [], clear: BufferGeometry[] = []
  const ball = (at: Vector3, size: [number, number, number], turn: Quaternion) => {
    const geometry = new SphereGeometry(1, 26, 18)
    geometry.scale(...size); geometry.applyQuaternion(turn); geometry.translate(at.x, at.y, at.z)
    return geometry
  }
  const tilt = (amount: number) => new Quaternion().setFromAxisAngle(new Vector3(random() - 0.5, random() - 0.5, random() - 0.5).normalize(), amount)
  const plates = createChloroplasts(shared), peel = { value: 0 }, peelAt = { value: plates.middle }
  body.add(plates.group)
  // One single mitochondrion runs through the whole cell as a net of threads half a micrometre thick.
  const net: BufferGeometry[] = []
  for (let i = 0; i < 9; i++) {
    const start = random() * 6.3, bend = (random() - 0.5) * 5, from = 0.16 + random() * 0.12, to = 0.74 + random() * 0.18
    const line = Array.from({ length: 13 }, (_, k) => { const t = from + (to - from) * k / 12; return euglenaPoint(t, start + bend * k / 12 + Math.sin(k * 1.7 + i) * 0.45, clamp(0.72 + 0.2 * Math.sin(k * 1.15 + i * 2)) * (1 - 0.5 / Math.max(1, spindle(t)))) })
    net.push(tint(new TubeGeometry(new CatmullRomCurve3(line), 110, 0.24, 8), [1, 1, 1], 1))
  }
  // Starch-like grains that glitter, the nucleus, the pocket at the front, and the red spot beside it.
  for (let i = 0; i < 26; i++) clear.push(tint(ball(euglenaPoint(0.24 + random() * 0.62, random() * 6.3, random() * 0.6), [0.7 + random() * 0.6, 0.35, 0.5], tilt(random() * 3)), [0.8, 0.95, 1], 0))
  inside.push(tint(ball(euglenaPoint(0.6, 0, 0), [3.0, 2.4, 2.4], new Quaternion()), [0.35, 0.55, 0.75], 1))
  clear.push(tint(ball(euglenaPoint(0.105, 0, 0), [2.3, 1.5, 1.5], new Quaternion()), [0.8, 0.95, 1], 0))
  const spot = euglenaPoint(0.135, 1.1, 0.62)
  for (let i = 0; i < 12; i++) inside.push(tint(ball(spot.clone().add(new Vector3(random() - 0.5, random() - 0.5, random() - 0.5).multiplyScalar(1.7)), [0.7, 0.55, 0.55], new Quaternion()), [1.35, 0.09, 0.02], 1))
  const clock = { value: 0 }, roll = { value: 0 }
  add(coat, glow(shared, { vertexShader: skinVertex, fragmentShader: coatFragment, side: BackSide, uniforms: { uFront: { value: 0 }, uPeel: peel, uPeelAt: peelAt } }), 10)
  add(mergeGeometries(inside)!, glow(shared, { vertexShader: bubbleVertex, fragmentShader: pigmentFragment, uniforms: { uPeel: peel } }), 11)
  add(mergeGeometries(net)!, glow(shared, { vertexShader: bubbleVertex, fragmentShader: netFragment, uniforms: { uPeel: peel } }), 10.5)
  add(mergeGeometries(clear)!, glow(shared, { vertexShader: bubbleVertex, fragmentShader: sugarFragment, uniforms: { uPeel: peel } }), 12)
  add(coat, glow(shared, { vertexShader: skinVertex, fragmentShader: coatFragment, side: FrontSide, uniforms: { uFront: { value: 1 }, uPeel: peel, uPeelAt: peelAt } }), 13)
  const [lash, lashIndex] = ribbon(90)
  const whip = new BufferGeometry()
  whip.setAttribute('position', new BufferAttribute(new Float32Array(lash), 3)); whip.setIndex(lashIndex)
  addOut(whip, glow(shared, { vertexShader: lashVertex, fragmentShader: lashFragment, side: DoubleSide, uniforms: { uClock: clock, uRoll: roll } }), 14)

  const at = new Vector3(), ahead = new Vector3(), face = new Quaternion()
  let along = 0.4, turned = 0
  const path = (s: number, out: Vector3) => out.set(640 + 260 * Math.sin(s), -520 + 70 * Math.sin(s * 2 + 1), 240 + 220 * Math.cos(s))
  const riding: Record<string, Vector3> = { eye: spot, leaf: plates.middle, ...plates.spots }
  const spots: Record<string, Vector3> = { lash: new Vector3(euglena.length / 2 + 3, 0, 0), ...Object.fromEntries(Object.entries(riding).map(([id, place]) => [id, place.clone()])) }
  const inner = { at: new Vector3(), turn: new Quaternion(), half: [4.4, 2.45] as const, open(value: number) { peel.value = value; plates.open(value) } }
  return {
    id: 'euglena', group, at, size: 60, front: 0, face, spots, inner,
    update(seconds) {
      along += euglena.speed * seconds / 250
      turned = (turned + seconds * euglena.roll * Math.PI * 2) % (Math.PI * 2)
      clock.value = (clock.value + seconds * euglena.beat) % 1000
      roll.value = turned
      path(along, at); path(along + 0.01, ahead).sub(at).normalize()
      face.setFromAxisAngle(Y, Math.atan2(-ahead.z, ahead.x)).multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), Math.asin(clamp(ahead.y, -1, 1))))
      group.position.copy(at); group.quaternion.copy(face)
      body.quaternion.setFromAxisAngle(X, turned)
      for (const [id, place] of Object.entries(riding)) spots[id]!.copy(place).applyQuaternion(body.quaternion)
      inner.at.copy(plates.focus).applyQuaternion(body.quaternion); inner.turn.copy(body.quaternion).multiply(plates.turn)
      // Light is far too fast to slow down like the rest; its sparks simply fall at an easy pace.
      plates.clock.value = (plates.clock.value + Math.min(0.05, seconds * 100)) % 1000
    },
  }
}
