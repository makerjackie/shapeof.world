/** Flames, smoke, falling ice and blown dust. Everything follows from the clock, so the timeline can be dragged both ways. */
import * as T from 'three'
import { dice, vec } from './math'
import { Fill, over } from './stage'

/** Random numbers laid out so one lookup gives smooth noise in space. */
export function grain() {
  const n = 256, roll = dice(9), base = new Uint8Array(n * n), out = new Uint8Array(n * n * 4); for (let i = 0; i < base.length; i++) base[i] = roll() * 256
  for (let y = 0, i = 0; y < n; y++) for (let x = 0; x < n; x++, i++) { out[i * 4] = base[i]; out[i * 4 + 1] = base[((y + 17) % n) * n + ((x + 37) % n)]; out[i * 4 + 2] = base[((y + 91) % n) * n + ((x + 151) % n)]; out[i * 4 + 3] = 255 }
  const t = new T.DataTexture(out, n, n); t.wrapS = t.wrapT = T.RepeatWrapping; t.magFilter = t.minFilter = T.LinearFilter; t.needsUpdate = true; return t
}
export const cloud3 = /* glsl */`uniform sampler2D uGrain; float puff(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); vec2 r = textureLod(uGrain, (i.xy + vec2(37., 17.) * i.z + f.xy + .5) / 256., 0.).xy; return mix(r.x, r.y, f.z); }`

/** The flame under five F-1 engines, marched through. Its own space: nozzle ends at 0, flame toward -y. */
export class Flame {
  readonly mesh: T.Mesh<T.BufferGeometry, T.ShaderMaterial>
  constructor(noise: T.Texture, light: boolean) {
    const g = new T.CylinderGeometry(1, 1, 1, 20, 1); g.translate(0, -0.5, 0)
    this.mesh = new T.Mesh(g, new T.ShaderMaterial({ side: T.BackSide, ...over, depthWrite: false, uniforms: { uGrain: { value: noise }, uTime: { value: 0 }, uPower: { value: 1 }, uLong: { value: 120 }, uWide: { value: 12 }, uEye: { value: vec() }, uHeat: { value: 1 }, uCollar: { value: 1 }, uJets: { value: vec(1, 1, 1) }, uVacuum: { value: 0 } },
      vertexShader: 'varying vec3 vAt; uniform float uLong, uWide; void main() { vAt = position * vec3(uWide, uLong, uWide); gl_Position = projectionMatrix * modelViewMatrix * vec4(vAt, 1.); }',
      fragmentShader: /* glsl */`precision highp float; varying vec3 vAt; uniform mat4 projectionMatrix, modelViewMatrix; uniform vec3 uEye, uJets; uniform float uVacuum, uTime, uPower, uLong, uWide, uHeat, uCollar; ${cloud3}
void main() {
  vec3 d = normalize(vAt - uEye); float a = max(1e-7, dot(d.xz, d.xz)), b = dot(uEye.xz, d.xz), c = dot(uEye.xz, uEye.xz) - uWide * uWide, h = b * b - a * c; if (h < 0.) discard; h = sqrt(h);
  vec2 y = (vec2(0., -uLong) - uEye.y) / (abs(d.y) < 1.e-6 ? 1.e-6 : d.y); float t0 = max(max((-b - h) / a, min(y.x, y.y)), 0.), t1 = min((-b + h) / a, max(y.x, y.y)); if (t1 <= t0) discard;
  const int N = ${light ? 20 : 34}; float len = (t1 - t0) / float(N), t = t0 + len * fract(sin(dot(gl_FragCoord.xy, vec2(12.99, 78.23))) * 43758.5); vec3 sum = vec3(0.); float clear = 1., first = -1.;
  for (int i = 0; i < N; i++, t += len) {
    vec3 p = uEye + d * t; float s = -p.y; if (s < 0. || s > uLong) continue; float r = length(p.xz);
    vec3 q = vec3(p.x, p.y * .42 + uTime * 34., p.z); float w = puff(q * .55) * .6 + puff(q * 1.3 + 9.) * .4, w2 = puff(vec3(p.x * .16, p.y * .06 + uTime * 5.5, p.z * .16));
    // Close to the nozzles each engine has its own jet: a clear dark collar first, then white fire.
    vec2 m = abs(p.xz) - 3.267;
    float outer = length(m), jet = min(outer,r), group = p.x * p.z > 0. ? uJets.y : uJets.z;
    float fuel = r < outer ? uJets.x : group;
    float join = smoothstep(8., 33., s), size = 1.76 + s * (.073 + uVacuum * .26) + (w - .5) * .7 * smoothstep(1., 9., s);
    float throat = (1. - smoothstep(size * .56, size, jet)) * fuel;
    float envelope = 5.2 + s * (.041 + uVacuum * .18) + (w2 - .48) * s * .14 + (w - .5) * 2.78;
    float tail = (1. - smoothstep(envelope * .38, envelope, r)) * dot(uJets, vec3(.2,.4,.4));
    float body = mix(throat, tail, join) * (1. - smoothstep(uLong * .34, uLong, s)) * uPower; if (body < .004) continue;
    if (first < 0.) first = t;
    float collar = smoothstep(2.2 * uCollar - .6, 8.5 * uCollar + .3, s + (w - .5) * 4. * uCollar), hot = clamp(body * (.55 + .8 * w) - .12 * smoothstep(20., 110., s), 0., 1.4);
    vec3 fire = mix(vec3(.95, .13, .015), vec3(1., .42, .075), smoothstep(.12, .55, hot)); fire = mix(fire, vec3(1., .8, .44), smoothstep(.55, 1.15, hot));
    fire *= mix(.32, 9., collar) * (.25 + hot * hot) * mix(1., .55, smoothstep(30., 150., s)) * uHeat / (1. + .05 * uVacuum * s);
    fire = mix(fire, vec3(1.8,.26,.055) * (.3 + w), smoothstep(0., .45, uVacuum) * smoothstep(16., 120., s) * .7);
    float thick = body * mix(.19, .34, collar) * mix(1., .4, join) * len; float part = 1. - exp(-thick);
    sum += fire * part * clear; clear *= 1. - part; if (clear < .02) break;
  }
  if (first < 0.) discard;
  // Test the first luminous sample, not the far wall of the volume behind the deck.
  vec4 clip = projectionMatrix * modelViewMatrix * vec4(uEye + d * first, 1.);
  gl_FragDepth = .5 + .5 * clip.z / clip.w;
  gl_FragColor = vec4(sum, 1. - clear);
}` })); this.mesh.frustumCulled = false
  }
  set(camera: T.Camera, time: number, jets: T.Vector3, long: number, collar = 1, vacuum = 0) {
    const u = this.mesh.material.uniforms
    this.mesh.visible = jets.lengthSq() > 0.0001
    this.mesh.updateWorldMatrix(true, false)
    u.uEye.value.copy(camera.position).applyMatrix4(this.mesh.matrixWorld.clone().invert())
    u.uTime.value = time
    u.uPower.value = 0.98 + 0.036 * Math.sin(61 * time) * Math.cos(39 * time)
    u.uLong.value = long; u.uWide.value = 8 + long * (0.12 + vacuum * 0.17)
    u.uCollar.value = collar; u.uJets.value.copy(jets); u.uVacuum.value = vacuum
  }
  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose() }
}

/** Exhaust in empty space: hardly visible, spreading at once. Points along -y. */
export function thinFlame(tint: [number, number, number], exit: number, long: number, spread: number, strength: number) {
  const g = new T.CylinderGeometry(1, 1, 1, 40, 24, true); g.translate(0, -0.5, 0)
  const m = new T.ShaderMaterial({ side: T.DoubleSide, transparent: true, blending: T.AdditiveBlending, depthWrite: false, uniforms: { uTint: { value: new T.Color(...tint) }, uPower: { value: 0 }, uTime: { value: 0 }, uShape: { value: new T.Vector4(exit, long, spread, strength) } },
    vertexShader: 'uniform vec4 uShape; varying float vDown; varying vec3 vNormal2, vEye; void main() { float s = -position.y; vDown = s; float r = uShape.x + pow(s, .8) * uShape.z; vec3 p = vec3(position.x * r, position.y * uShape.y, position.z * r); vec4 q = modelViewMatrix * vec4(p, 1.); vNormal2 = normalMatrix * vec3(position.x, .2, position.z); vEye = -q.xyz; gl_Position = projectionMatrix * q; }',
    fragmentShader: 'uniform vec3 uTint; uniform float uPower, uTime; uniform vec4 uShape; varying float vDown; varying vec3 vNormal2, vEye; void main() { float face = abs(dot(normalize(vNormal2), normalize(vEye))); float f = pow(face, 2.4) * (exp(-vDown * 26.) * 2.4 + exp(-vDown * 7.) * .5 + exp(-vDown * 2.6) * .07) * smoothstep(1., .5, vDown) * smoothstep(0., .012, vDown) * (.94 + .06 * sin(uTime * 61. + vDown * 30.)); gl_FragColor = vec4(uTint * f * uPower * uShape.w, 1.); }' })
  const mesh = new T.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 5; return mesh
}

/** Four billows drawn once at start: how each looks lit from the right, from above and from the front, and how thick it is. */
export function billows(gl: T.WebGLRenderer, noise: T.Texture, light: boolean) {
  const size = light ? 128 : 224
  const t = new T.WebGLRenderTarget(size * 4, size, { generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, depthBuffer: false }), f = new Fill(/* glsl */`precision highp float; varying vec2 vUv; ${cloud3}
float dens(vec3 p, float k) { float n = puff(p * 2.1 + k * 7.) * .5 + puff(p * 4.6 + k * 3.) * .27 + puff(p * 9.7 + k) * .15 + puff(p * 20. + k) * .08; return smoothstep(0., .16, .74 - length(p) + (n - .5) * .95) ; }
float lit(vec3 p, vec3 l, float k) { float s = 0.; for (int i = 1; i < 6; i++) s += dens(p + l * float(i) * .11, k); return exp(-s * .62); }
void main() { float k = floor(vUv.x * 4.); vec2 q = vec2(fract(vUv.x * 4.), vUv.y) * 2. - 1.; q *= 1.06; float clear = 1.; vec3 sum = vec3(0.);
  for (int i = 0; i < 30; i++) { vec3 p = vec3(q, 1.02 - float(i) * .068); float d = dens(p, k); if (d < .01) continue; float a = 1. - exp(-d * .42); sum += vec3(lit(p, vec3(1., 0., 0.), k), lit(p, vec3(0., 1., 0.), k), lit(p, vec3(0., 0., 1.), k)) * a * clear; clear *= 1. - a; if (clear < .02) break; }
  float al = (1. - clear) * (1. - smoothstep(.79, .99, max(abs(q.x), abs(q.y)) / 1.06)); gl_FragColor = vec4(sum / max(1. - clear, .02), al); }`, { uGrain: { value: noise } })
  gl.setRenderTarget(t); f.draw(gl); gl.setRenderTarget(null); f.dispose(); return t
}

export type Puff = { birth: number; life: number; from: [number, number, number]; push: [number, number, number]; drag: number; rise: number; size: number; grow: number; thick: number }
/** Smoke made of many billows, each on its own path worked out from its age. */
export class Smoke {
  readonly mesh: T.Mesh<T.InstancedBufferGeometry, T.ShaderMaterial>
  constructor(list: Puff[], map: T.Texture, tint: [number, number, number]) {
    const g = new T.InstancedBufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); const n = list.length, roll = dice(21)
    const put = (name: string, size: number, fill: (p: Puff, i: number) => number[]) => g.setAttribute(name, new T.InstancedBufferAttribute(Float32Array.from(list.flatMap(fill)), size))
    put('aFrom', 4, p => [...p.from, p.birth]); put('aPush', 4, p => [...p.push, p.drag]); put('aBody', 4, p => [p.size, p.grow, p.life, p.thick]); put('aOdd', 4, p => [Math.floor(roll() * 4), roll() * 6.28, (roll() - 0.5) * 0.5, p.rise]); g.instanceCount = n
    this.mesh = new T.Mesh(g, new T.ShaderMaterial({ ...over, depthWrite: false, side: T.FrontSide, uniforms: { uMap: { value: map }, uTime: { value: 0 }, uTint: { value: new T.Color(...tint) }, uSun: { value: vec(0, 1, 0) }, uSunlight: { value: new T.Color(1, 1, 1) }, uSky: { value: new T.Color(0.3, 0.4, 0.55) }, uFire: { value: new T.Vector4(0, 0, 0, 0) }, uFade: { value: 1 }, uGlow: { value: 0 }, uFloor: { value: -1e5 }, uFog: { value: 0 }, uLoop: { value: 0 }, uInspect: { value: 0 } },
      vertexShader: /* glsl */`attribute vec4 aFrom, aPush, aBody, aOdd; uniform float uTime, uFloor, uLoop, uInspect; varying vec2 vUv; varying vec4 vLook; varying vec3 vRight, vUp, vAt;
void main() { float age = uTime - aFrom.w; if (uLoop > .5) age = mod(age, aBody.z); float k = aPush.w, on = step(0., age) * step(age, aBody.z); vec3 p = aFrom.xyz + aPush.xyz * (1. - exp(-k * max(age, 0.))) / k; p.y += aOdd.w * max(age, 0.) * smoothstep(0., 3., age);
  float size = (aBody.x + aBody.y * sqrt(max(age, 0.))) * on, turn = aOdd.y + aOdd.z * age, c = cos(turn), s = sin(turn); p.y = max(p.y + size * .14, uFloor + .21 * size);
  p = (modelMatrix * vec4(p, 1.)).xyz; vec3 r = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), u = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vRight = r * c + u * s; vUp = u * c - r * s;
  vAt = p + (vRight * position.x + vUp * position.y) * size;
  if (uFloor > -1000.) vAt.y = max(vAt.y, uFloor); vUv = vec2((aOdd.x + position.x * .5 + .5) / 4., position.y * .5 + .5); vLook = vec4(aBody.w * smoothstep(0., .35, age) * (1. - smoothstep(aBody.z * .45, aBody.z, age)), age, size, length(p - cameraPosition));
  // When the visitor drags the camera into the exhaust corridor, thin whole
  // foreground billows. Avoid a hole in the smoke that follows the rocket.
  if (uInspect > 0.) {
    vec2 eye = cameraPosition.xz / max(length(cameraPosition.xz), .01);
    float front = smoothstep(5., 32., dot(p.xz, eye));
    float side = abs(dot(p.xz, vec2(-eye.y, eye.x)));
    float corridor = 1. - smoothstep(size * .75 + 12., size * 1.32 + 28., side);
    vLook.x *= 1. - .993 * front * corridor * uInspect;
  }
  gl_Position = projectionMatrix * viewMatrix * vec4(vAt, 1.); if (on < .5) gl_Position = vec4(2., 2., 2., 1.); }`,
      fragmentShader: /* glsl */`uniform sampler2D uMap; uniform vec3 uTint, uSun, uSunlight, uSky; uniform vec4 uFire; uniform float uFade, uGlow, uFog, uFloor; varying vec2 vUv; varying vec4 vLook; varying vec3 vRight, vUp, vAt;
void main() { vec4 m = texture2D(uMap, vUv); float a = m.a * vLook.x * uFade * smoothstep(max(1.2, vLook.z * .55), max(vLook.z * 1.8, 6.), vLook.w); if (a < .004) discard; vec3 back = normalize(cross(vRight, vUp)), l = vec3(dot(uSun, vRight), dot(uSun, vUp), dot(uSun, back)); vec3 w = l * l;
  float sun = w.x * (l.x > 0. ? m.r : 1. - m.r) + w.y * (l.y > 0. ? m.g : 1. - m.g) + w.z * (l.z > 0. ? m.b : .32); float high = clamp((vAt.y - uFloor) / max(2.1 * vLook.z, 1.), 0., 1.); vec3 toFire = uFire.xyz - vAt; float f = uFire.w / (1. + dot(toFire, toFire) * .0016);
  vec3 c = uTint * (uSunlight * (.05 + sun * sun * 1.45) * (.16 + .84 * high) + uSky * (.34 + .72 * high)) + vec3(1., .42, .12) * f * (.35 + .9 * (1. - m.g)); if (uGlow > 0.) { float hot = m.b * m.b * (1. - smoothstep(.08, 1.32, vLook.y)) * .82; c = mix(mix(vec3(.16, .035, .012), vec3(1., .2, .02), smoothstep(.0, .3, hot)), vec3(2.4, 1.02, .27), smoothstep(.26, .78, hot)) * uGlow * (.35 + 1.5 * hot); a = smoothstep(.035, .88, a); }
  c = mix(c, vec3(.45, .55, .65), 1. - exp(-uFog * length(vAt - cameraPosition)));
  gl_FragColor = vec4(c * a, a); }` })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 4
  }
  get look() { return this.mesh.material.uniforms }
  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose() }
}

/** Frost shaken off the cold tanks at ignition. `lift` is the height of the rocket at a time, repeated in the shader. */
export function fallingIce(count: number) {
  const base = new T.TetrahedronGeometry(1, 0), g = new T.InstancedBufferGeometry(), roll = dice(33), a = new Float32Array(count * 4), b = new Float32Array(count * 4); g.setAttribute('position', base.attributes.position); g.setAttribute('normal', base.attributes.normal)
  for (let i = 0; i < count; i++) { const zone = roll(), y = zone < 0.62 ? 22 + roll() * 19 : zone < 0.86 ? 48 + roll() * 16 : 74 + roll() * 10, r = y > 70 ? 3.4 : 5.15; a.set([roll() * Math.PI * 2, y, r, -0.9 + roll() ** 1.5 * 9.5], i * 4); b.set([0.022 + 0.17 * roll() ** 4, roll() * 6.28, 0.3 + roll() * 1.9, 2 + roll() * 9], i * 4) }
  g.setAttribute('aStart', new T.InstancedBufferAttribute(a, 4)); g.setAttribute('aOwn', new T.InstancedBufferAttribute(b, 4)); g.instanceCount = count
  const m = new T.ShaderMaterial({ side: T.DoubleSide, uniforms: { uTime: { value: 0 }, uSun: { value: vec(0, 1, 0) }, uFire: { value: 0 }, uGrowth: { value: 1 } },
    vertexShader: /* glsl */`attribute vec4 aStart, aOwn; uniform float uTime, uGrowth; varying vec3 vN; varying float vY;
float lift(float t) { t = max(t - .3, 0.); return t * t; }
void main() { float t = uTime - aStart.w, on = step(0., t); vec3 way = vec3(sin(aStart.x), 0., cos(aStart.x)); float v0 = 2. * max(aStart.w - .3, 0.);
  vec3 p = way * (aStart.z + aOwn.z * (1. - exp(-t * .8)) * 1.6); p.y = aStart.y + lift(aStart.w) + v0 * t - 4.6 * t * t; float s = aOwn.x * uGrowth * on * step(-2., p.y);
  float c = cos(aOwn.y + t * aOwn.w), n = sin(aOwn.y + t * aOwn.w); mat3 r = mat3(c, 0., n, 0., 1., 0., -n, 0., c) * mat3(1., 0., 0., 0., c, -n, 0., n, c); vN = r * normal; p += r * (position * vec3(1., .7, .28)) * s; vY = p.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.); }`,
    fragmentShader: 'uniform vec3 uSun; uniform float uFire; varying vec3 vN; varying float vY; void main() { float l = abs(dot(normalize(vN), uSun)); gl_FragColor = vec4(vec3(.86, .92, .97) * (.42 + 1.15 * l) + vec3(1., .45, .14) * uFire * exp(-max(vY, 0.) / 16.) * 1.6, 1.); }' })
  const mesh = new T.Mesh(g, m); mesh.frustumCulled = false; return mesh
}

/** Dust racing out over the ground from under the engine: a few very flat cones. */
export function dustSheet() {
  const g = new T.RingGeometry(0.06, 1, 72, 14); g.rotateX(-Math.PI / 2); const root = new T.Group(), all: T.ShaderMaterial[] = []
  for (let i = 0; i < 4; i++) { const m = new T.ShaderMaterial({ ...over, depthWrite: false, side: T.DoubleSide, uniforms: { uTime: { value: 0 }, uThick: { value: 0 }, uLevel: { value: i }, uReach: { value: 60 }, uTint: { value: new T.Color(0.5, 0.48, 0.45) } },
    vertexShader: 'uniform float uLevel, uReach; varying vec2 vP; void main() { vec3 p = position; float r = length(p.xz); vP = p.xz * uReach; p.xz *= uReach; p.y = .12 + r * uReach * (.012 + .022 * uLevel) + uLevel * .1; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.); }',
    fragmentShader: /* glsl */`uniform float uTime, uThick, uLevel, uReach; uniform vec3 uTint; varying vec2 vP; float h(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); } float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1., 0.)), f.x), mix(h(i + vec2(0., 1.)), h(i + vec2(1.)), f.x), f.y); }
void main() { float r = length(vP), w = atan(vP.y, vP.x) * 1.; float s = n(vec2(w * 11. + uLevel * 5., r * .06 - uTime * (2.6 + uLevel * .3))) * .55 + n(vec2(w * 34. + uLevel, r * .16 - uTime * 5.)) * .45; float a = uThick * smoothstep(.02, .12, r / uReach) * pow(clamp(1. - r / uReach, 0., 1.), 1.6) * smoothstep(.3, .85, s) * (.5 - .08 * uLevel); gl_FragColor = vec4(uTint * a, a); }` }); all.push(m); const mesh = new T.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 3 + i; root.add(mesh) }
  return { root, set(time: number, thick: number, reach: number) { root.visible = thick > 0.004; for (const m of all) { m.uniforms.uTime.value = time; m.uniforms.uThick.value = thick; m.uniforms.uReach.value = reach } }, dispose() { g.dispose(); all.forEach(m => m.dispose()) } }
}
