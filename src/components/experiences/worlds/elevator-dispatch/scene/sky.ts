/** The air behind the building: morning sky and a city that fades into it. */
import * as T from 'three'
import { dice } from '../cast'

const airGLSL = /* glsl */`
vec3 air(vec3 d) {
  float e = d.y / max(.2, length(d.xz)), side = smoothstep(.30, -.45, d.x / max(.2, -d.z));
  vec3 low = mix(vec3(.955, .800, .600), vec3(1., .815, .560), side), mid = mix(vec3(.885, .850, .750), vec3(.945, .860, .710), side), top = mix(vec3(.600, .735, .745), vec3(.680, .775, .755), side);
  return mix(mix(low, mid, smoothstep(-.005, .085, e)), top, smoothstep(.05, .30, e));
}`

export class Sky {
  readonly group = new T.Group(); private bin: { dispose(): void }[] = []
  constructor(time: { value: number }) {
    const full = new T.BufferGeometry(); full.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 1, 3, -1, 1, -1, 3, 1], 3))
    const sky = new T.Mesh(full, new T.ShaderMaterial({ depthWrite: false, uniforms: { uTime: time, uBack: { value: new T.Matrix4() }, uEye: { value: new T.Matrix4() } },
      vertexShader: 'uniform mat4 uBack, uEye; varying vec3 vD; void main() { vec4 q = uBack * vec4(position.xy, 1., 1.); vD = (uEye * vec4(q.xyz / q.w, 0.)).xyz; gl_Position = vec4(position.xy, 1., 1.); }',
      fragmentShader: `${airGLSL} varying vec3 vD; uniform float uTime;
        float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); } float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
        void main() { vec3 d = normalize(vD); float e = d.y / max(.2, length(d.xz)), a = d.x / max(.2, -d.z); vec3 c = air(d);
          vec2 q = vec2(a * 5. + uTime * .004, e * 34.); float n = noise(q) * .5 + noise(q * 2.1 + 3.) * .3 + noise(q * vec2(4., 5.) + 9.) * .2, veil = smoothstep(.50, .80, n) * smoothstep(.03, .10, e) * smoothstep(.34, .16, e);
          c = mix(c, vec3(1., .925, .80), veil * .55); c += (hash(gl_FragCoord.xy) - .5) / 255.; gl_FragColor = vec4(c, 1.); }` }))
    sky.frustumCulled = false; sky.renderOrder = 2; // after everything solid: most of it is hidden
    const m = sky.material as T.ShaderMaterial
    sky.onBeforeRender = (_r, _s, camera) => { m.uniforms.uBack.value.copy((camera as T.PerspectiveCamera).projectionMatrixInverse); m.uniforms.uEye.value.copy(camera.matrixWorld) }
    this.group.add(sky, this.city()); this.bin.push(full, m)
  }
  private city() {
    const at: number[] = [], paint: number[] = [], part: number[] = [], index: number[] = []
    const face = (x: number, y: number, z: number, w: number, h: number, c: number[], seed: number, dx = 0, dz = 0) => { const i = at.length / 3; at.push(x, y, z, x + w + dx, y, z + dz, x + w + dx, y + h, z + dz, x, y + h, z); for (let k = 0; k < 4; k++) paint.push(...c); part.push(0, 0, seed, w || Math.abs(dz), 0, seed, w || Math.abs(dz), h, seed, 0, h, seed); index.push(i, i + 1, i + 2, i, i + 2, i + 3) }
    const rows = [{ z: -210, n: 64, wide: 420, w: [9, 22], h: [22, 78], haze: .90 }, { z: -130, n: 40, wide: 300, w: [10, 22], h: [16, 50], haze: .79 }, { z: -72, n: 22, wide: 230, w: [11, 21], h: [10, 27], haze: .62 }]
    const tones = [[.62, .66, .60], [.78, .60, .46], [.70, .68, .58], [.52, .60, .58], [.80, .72, .58]]
    for (const k of [2, 1, 0]) { const r = rows[k]; for (let j = 0; j < r.n; j++) {
      const s = k * 100 + j, w = r.w[0] + (r.w[1] - r.w[0]) * dice(s, 31), h = r.h[0] + (r.h[1] - r.h[0]) * dice(s, 32) ** 1.6, x = -r.wide / 2 - 6 + r.wide * (j + dice(s, 33) * .7) / r.n, t = tones[Math.floor(dice(s, 34) * tones.length)], z = r.z - dice(s, 35) * 14, c = [...t, r.haze]
      face(x, -34, z, w, h + 34, c, s); const lit = [t[0] * 1.22, t[1] * 1.12, t[2] * .92, r.haze * .94]; face(x, -34, z - 9, 0, h + 34, lit, s + .5, 0, 9)
      if (dice(s, 36) > .5) face(x + w * .25, h - .1, z - 2, w * .4, 2 + dice(s, 37) * 4, c, -1); if (dice(s, 38) > .86) face(x + w * .5, h, z - 1, .35, 9, c, -1)
    } }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(at, 3)); g.setAttribute('paint', new T.Float32BufferAttribute(paint, 4)); g.setAttribute('part', new T.Float32BufferAttribute(part, 3)); g.setIndex(index)
    const m = new T.ShaderMaterial({ side: T.DoubleSide, vertexShader: 'attribute vec4 paint; attribute vec3 part; varying vec4 vC; varying vec3 vU, vP; void main() { vC = paint; vU = part; vP = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }',
      fragmentShader: `${airGLSL} varying vec4 vC; varying vec3 vU, vP; float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        void main() { vec3 d = vP - cameraPosition, sky = air(vec3(d.x, max(d.y, 0.), d.z));
          vec3 c = vC.rgb * .82; if (vU.z >= 0.) { vec2 q = vU.xy / vec2(1.9, 3.3), i = floor(q), f = fract(q); float w = step(.22, f.x) * step(f.x, .78) * step(.28, f.y) * step(f.y, .74), a = clamp(1.6 - fwidth(q.x) * 3., 0., 1.); c = mix(c, c * .80, w * a); if (hash(i + vU.z) > .94) c = mix(c, vec3(1.02, .84, .58), w * a * .8); }
          float low = exp(-max(0., vP.y) / 9.) * .62; gl_FragColor = vec4(mix(c, sky, clamp(vC.a + low * (1. - vC.a), 0., 1.)), 1.); }` })
    const mesh = new T.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 1; this.bin.push(g, m); return mesh
  }
  dispose() { this.bin.forEach(x => x.dispose()) }
}
