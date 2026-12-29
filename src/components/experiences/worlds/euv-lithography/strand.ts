/** A brown hair at microscope scale. Coordinates here are in micrometres. */
import { BufferAttribute, BufferGeometry, Mesh, ShaderMaterial } from 'three'
import { mix, smooth } from './math'
import { sizes } from './model'
import { noise } from './noise'

const radius = sizes.hair * 5e5
export const cuticle = { length: 7.2, height: 0.4 } as const
// Give the shaft a shallow bow. The shadow uses this same centre line.
const bend = 30, span = 15500
export const bow = (z: number) => -19 + bend * z * z / (span + z * z)
export const centre = /* glsl */ `
  float bow(float s) { return -19. + ${bend}. * s*s / (${span}. + s*s); }
  float slope(float s) { float f = ${span}. + s*s; return s * ${2 * span * bend}. / (f*f); }
`

function shaft(sides: number) {
  // Each leading edge has a different scalloped outline. Rings on either side of
  // the lip let the raised scales cast a dark line and catch a thin reflection.
  const rings: [number, number, number][] = []
  const step = cuticle.length
  for (const z of [-12800, -1800, -720, -510]) rings.push([z / step, 0, 0])
  for (let i = -56; i <= 56; i++) {
    for (const [at, rise] of [[0, 0], [0.06, 0.05], [0.78, 0.76], [0.97, 1], [0.99, 0.95]] as const) {
      rings.push([i, at, rise])
    }
  }
  for (const z of [510, 720, 1800, 12800]) rings.push([z / step, 0, 0])
  const count = rings.length * sides
  const positions = new Float32Array(count * 3), grain = new Float32Array(count * 3)
  const index = new Uint16Array((rings.length - 1) * sides * 6)
  const edge = (i: number, a: number) => {
    const scale = i * 1.64 + Math.sin(i * 5.41)
    const notch = Math.pow(1 - Math.abs(Math.sin(3 * a + scale)), 3)
    const lip = 0.8 * Math.sin(4 * a + scale) + 0.5 * Math.cos(9 * a - 0.8 * scale)
      + 0.28 * Math.sin(16 * a + 3.1 * scale) + 0.14 * Math.cos(28 * a + scale) + 0.11 * Math.sin(43 * a + i * 3)
    return i * step + 4 * Math.cos(a * 2 + i * 0.19) + 0.35 * Math.sin(i * 1.95)
      + 2.45 * Math.tanh(lip - notch * 2.1)
  }
  // Each pair of outlines is shared by the five sections through a scale.
  const from = new Float32Array(sides), to = new Float32Array(sides)
  for (let k = 0; k < rings.length; k++) {
    const [row, t, rise] = rings[k]!
    for (let j = 0; j < sides; j++) {
      const a = j * Math.PI * 2 / sides, n = k * sides + j
      if (t === 0) { from[j] = edge(row, a); to[j] = edge(row + 1, a) }
      const z = mix(from[j]!, to[j]!, t), fine = 1 - smooth(240, 390, Math.abs(z))
      const r = radius + (rise - 0.5) * cuticle.height * fine * (1 + 0.24 * Math.sin(a * 5 + row * 1.2)) + 0.25 * Math.sin(a * 3 + z * 0.016)
      positions.set([bow(z) + r * Math.sin(a), radius + 0.5 + r * Math.cos(a), z], n * 3)
      grain.set([t, Math.sin(row * 9 + 4 * a), fine], n * 3)
      if (k === rings.length - 1) continue
      const next = k * sides + (j + 1) % sides
      index.set([n, n + sides, next, next, n + sides, next + sides], n * 6)
    }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(positions, 3))
  geometry.setAttribute('grain', new BufferAttribute(grain, 3))
  geometry.setIndex(new BufferAttribute(index, 1))
  geometry.computeVertexNormals()
  return geometry
}

export function createStrand(detail: number) {
  const material = new ShaderMaterial({
    transparent: true, uniforms: { uCoverage: { value: 1 } },
    vertexShader: /* glsl */ `
      attribute vec3 grain; varying vec3 vG, vN, vLocal, vEye;
      void main() {
        vec4 p = modelViewMatrix * vec4(position, 1.);
        vEye = -p.xyz; vLocal = position; vG = grain; vN = normal;
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: /* glsl */ `${noise}${centre}
      uniform float uCoverage;
      varying vec3 vG, vN, vLocal, vEye;
      float sq(float x) { return x*x; }
      void main() {
        vec3 eye = normalize(vEye) * mat3(viewMatrix);
        float s = vLocal.z, dx = vLocal.x - bow(s);
        vec2 xy = vec2(dx, vLocal.y - 35.5);
        float a = atan(xy.x, xy.y), u = a * 35.;
        float pixel = max(fwidth(s), .003);
        float fine = (1. - smoothstep(.28, 1.8, pixel)) * vG.z;
        float wide = cloud(vec3(u * .64, s * .026, 1.9)) - .5;
        float fibre = cloud(vec3(u * 2.1, s * .077, 3.)) - .5;
        float fleck = cloud(vec3(u * 1.4, s * 1.2, 4.)) - .5;
        float lip = smoothstep(.77, .98, vG.x) * fine;
        float occlusion = (1. - smoothstep(.0, .13, vG.x)) * fine;
        vec3 axis = normalize(vec3(slope(s), 0., 1.));
        vec3 radial = vec3(normalize(xy), 0.);
        radial = normalize(radial - dot(radial, axis) * axis);
        vec3 N = normalize(mix(radial, normalize(vN), fine * .83));
        N = normalize(N + cross(axis, radial) * (.024 * wide + fine * (.041 * fibre + .026 * fleck)));
        vec3 light = normalize(vec3(-.7, .85, -.26));
        vec3 h = normalize(eye + light);
        float key = max(0., dot(N, light)), facing = clamp(dot(N, eye), 0., 1.);
        float tilt = dot(h, axis), across = dot(h, cross(axis, N));
        // A broad window on one side. Two lobes, one white off the cuticle,
        // the other coloured by the pigment beneath it.
        float stripe = exp(-sq(tilt / .31) - sq(across / .21));
        float gloss = exp(-sq(tilt / .24) - sq(across / .046));
        float amber = exp(-sq((across - .45) / .29) - sq((tilt - .12) / .55));
        float rim = pow(1. - facing, 3.);
        float striae = 1. + .32 * wide + (.45 * fibre + .20 * fleck + .12 * vG.y) * fine;
        vec3 colour = vec3(.108, .045, .019) * (.10 + .66 * key + .4 * amber) * striae;
        colour += vec3(1., .9, .78) * (.38 * stripe + .165 * gloss) * striae;
        colour += vec3(.7, .77, .88) * (.046 * exp(-sq((across - .865) / .081)) + .12 * rim);
        colour += vec3(.95, .73, .46) * lip * (.022 + .082 * key + .13 * gloss) * (1. + .35 * vG.y + .48 * fleck);
        colour *= 1. - .4 * occlusion;
        colour *= .23 + .77 * smoothstep(-.65, .37, N.y);
        gl_FragColor = vec4(colour, uCoverage);
      }`,
  })
  return new Mesh(shaft(detail < 1 ? 80 : 112), material)
}
