import * as T from 'three'
import { bake, box, group, mat, mesh } from './kit'
import type { P } from './plan'
import { random } from './campus/seed'

/** A piece of lawn lifted out of the garden and cut like a cake, 7.6 m on a side. */
export const CUT: P = [-30.8, 1.9, 19.2]
const SIDE = 7.6, DEPTH = 1.9

export function soilCut(parent: T.Object3D) {
  const root = group(parent, CUT)
  const wet = { value: 0 }, loose = { value: 0 }, seconds = { value: 0 }, spill = { value: 0 }
  const skin = new T.MeshStandardMaterial({ color: 0xffffff, roughness: .95 })
  skin.userData.noBatch = true
  skin.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uWet: wet, uLoose: loose })
    s.vertexShader = 'varying vec3 vAt;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vAt = position;')
    s.fragmentShader = `varying vec3 vAt;
uniform float uWet, uLoose;
float dice(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 45758.5); }
float grain(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(dice(i), dice(i + vec2(1., 0.)), f.x), mix(dice(i + vec2(0., 1.)), dice(i + vec2(1.)), f.x), f.y); }
` + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
  vec2 q = vec2(vAt.x + vAt.z, vAt.y);
  float depth = -vAt.y, wavy = depth + .05 * (grain(q * 2.3) - .5);
  vec3 earth = wavy < .13 ? vec3(.17, .24, .08) : wavy < .72 ? vec3(.27, .165, .10) : wavy < 1.2 ? vec3(.47, .32, .19) : vec3(.42, .38, .33);
  earth *= .84 + .3 * grain(q * 9.);
  // Loose soil is full of dark gaps. Trodden soil is pale, flat and layered.
  float pore = smoothstep(.60, .74, grain(q * vec2(7., 8.) + 4.)) * step(.13, wavy) * step(wavy, 1.2);
  vec3 packed = earth * 1.22 * (.94 + .1 * sin(vAt.y * 62. + grain(q * 3.) * 3.));
  earth = mix(packed, earth * (1. - .62 * pore), uLoose);
  if (wavy > 1.2) earth = mix(vec3(.60, .56, .49), vec3(.30, .28, .25), smoothstep(.35, .7, grain(q * 13.)));
  float front = uWet * (.86 + .34 * grain(vec2(q.x * 1.3, 3.)));
  float soaked = (1. - smoothstep(front - .05, front + .03, depth)) * step(.004, uWet);
  vec3 water = mix(earth * .5, vec3(.05, .28, .47), .52 + .3 * pore);
  diffuseColor.rgb = mix(earth, water, soaked);`)
  }
  const block = new T.BoxGeometry(SIDE, DEPTH, SIDE).translate(0, -DEPTH / 2, 0)
  mesh(root, block, skin, [0, DEPTH, 0])
  const turf = group(root, [0, DEPTH, 0]), rnd = random(71)
  box(turf, [0, .02, 0], [SIDE + .05, .07, SIDE + .05], 0x7b9a57, .02)
  bake(turf)
  // Blades and clover, so the top reads as a lawn from this close.
  const blade = new T.ConeGeometry(.035, .24, 4).translate(0, .12, 0), n = 900
  const grass = new T.InstancedMesh(blade, mat(0xffffff, .9, 0), n), at = new T.Object3D(), c = new T.Color()
  for (let i = 0; i < n; i++) {
    at.position.set((rnd() - .5) * SIDE, DEPTH + .05, (rnd() - .5) * SIDE)
    at.rotation.set((rnd() - .5) * .7, rnd() * 6, (rnd() - .5) * .7); at.scale.setScalar(.6 + rnd() * .8); at.updateMatrix()
    grass.setMatrixAt(i, at.matrix)
    grass.setColorAt(i, c.setHex([0x6f9450, 0x86a75c, 0x5e8347, 0x9ab56a][i % 4]))
  }
  grass.computeBoundingSphere()
  root.add(grass)
  // What the soil will not take runs over the edge and across the grass to the ramp.
  const sheet = (along: number, ground = false) => new T.ShaderMaterial({
    transparent: true, depthWrite: false, side: T.DoubleSide, uniforms: { uSeconds: seconds, uSpill: spill },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec2 vUv; uniform float uSeconds, uSpill;
float dice(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 45758.5); }
float grain(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(dice(i), dice(i + vec2(1., 0.)), f.x), mix(dice(i + vec2(0., 1.)), dice(i + vec2(1.)), f.x), f.y); }
void main() {
  float run = grain(vec2(vUv.x * ${along.toFixed(1)}, vUv.y * 2.4 + uSeconds * 2.1));
  float strand = smoothstep(.62 - .5 * uSpill, .8 - .3 * uSpill, run);
  float edge = ${ground ? 'smoothstep(0., .3, vUv.x) * smoothstep(1., .7, vUv.x) * smoothstep(0., .4, vUv.y) * smoothstep(1., .9, vUv.y)' : 'smoothstep(0., .04, vUv.x) * smoothstep(1., .96, vUv.x) * smoothstep(0., .1, vUv.y)'};
  gl_FragColor = vec4(mix(vec3(.06, .17, .23), vec3(.42, .62, .70), strand * .8), (${ground ? '.10 + .30' : '.14 + .52'} * strand) * edge * min(1., uSpill * 1.8));
  #include <colorspace_fragment>
}` })
  const falls = sheet(26), run = sheet(17, true)
  const fall = new T.PlaneGeometry(SIDE, DEPTH + CUT[1])
  for (const [x, z, turn] of [[0, SIDE / 2 + .05, 0], [-SIDE / 2 - .05, 0, -Math.PI / 2]]) {
    const m = mesh(root, fall, falls, [x, (DEPTH - CUT[1]) / 2, z])
    m.rotation.y = turn; m.castShadow = false; m.renderOrder = 5
  }
  const stream = new T.PlaneGeometry(6.4, 11.4).rotateX(-Math.PI / 2)
  const wash = mesh(root, stream, run, [-3.3, .16 - CUT[1], 6.4])
  wash.castShadow = false; wash.renderOrder = 4
  root.traverse(o => { o.raycast = () => {} })
  return {
    root,
    /** Millimetres already in the soil, and how much is running off (0..1). */
    update(show: boolean, soaked: number, porous: number, over: number, t: number) {
      root.visible = show
      if (!show) return
      wet.value = soaked; loose.value = porous; spill.value = over; seconds.value = t
      grass.scale.y = .72 + .28 * porous
    },
  }
}
