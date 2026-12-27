/** Flames, smoke, falling ice and blown dust. Everything follows from the clock, so the timeline can be dragged both ways. */
import * as T from 'three'
import { padDrift, padHeight, padSpeed } from './ascent'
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
      vertexShader: 'varying vec3 vAt; uniform float uLong, uWide; void main() { vAt = position * vec3(uWide, uLong + .78, uWide); vAt.y += .78; gl_Position = projectionMatrix * modelViewMatrix * vec4(vAt, 1.); }',
      fragmentShader: /* glsl */`precision highp float; varying vec3 vAt; uniform mat4 projectionMatrix, modelViewMatrix; uniform vec3 uEye, uJets; uniform float uVacuum, uTime, uPower, uLong, uWide, uHeat, uCollar; ${cloud3}
void main() {
  vec3 d = normalize(vAt - uEye); float a = max(1e-7, dot(d.xz, d.xz)), b = dot(uEye.xz, d.xz), c = dot(uEye.xz, uEye.xz) - uWide * uWide, h = b * b - a * c; if (h < 0.) discard; h = sqrt(h);
  vec2 y = (vec2(.78, -uLong) - uEye.y) / (abs(d.y) < 1.e-6 ? 1.e-6 : d.y); float t0 = max(max((-b - h) / a, min(y.x, y.y)), 0.), t1 = min((-b + h) / a, max(y.x, y.y)); if (t1 <= t0) discard;
  const int N = ${light ? 20 : 34}; float len = (t1 - t0) / float(N), t = t0 + len * fract(sin(dot(gl_FragCoord.xy, vec2(12.99, 78.23))) * 43758.5); vec3 sum = vec3(0.); float clear = 1., first = -1.;
  for (int i = 0; i < N; i++, t += len) {
    vec3 p = uEye + d * t;
    float s = -p.y; if (s < .005 || s > uLong) continue;
    // Frozen turbulence is advected down the plume, stretching away from the
    // bells. A slower layer breaks up its edge where it entrains outside air.
    float scale = 1. / (1. + .027 * s);
    vec2 across = p.xz * scale;
    float line = 11. * log(1. + .084 * s);
    vec3 air = vec3(across, line - uTime*7.6);
    vec3 swirl = vec3(puff(air*.71), puff(air.yzx*.61+7.), puff(air.zxy*.54-4.))-.5;
    vec3 q = vec3(across * 1.4, line - uTime*21.) + swirl*1.47;
    float w = puff(q)*.58 + puff(q.zxy * 2.32 - 2.)*.29 + puff(q.yzx * 5.38 - 7.)*.13;
    float flow = (w-.5)*1.34 + swirl.z*.52;
    vec2 radial = p.xz + swirl.xy * (.21 + .11*s) * smoothstep(.2,18.,s);
    vec2 m = abs(radial) - 3.267;
    float outer = length(m), inner = length(radial), jet = min(outer, inner);
    float group = p.x * p.z > 0. ? uJets.y : uJets.z;
    float fuel = inner < outer ? uJets.x : group;
    // Centre first, then two opposing pairs. During ignition fuel-rich gas
    // briefly mushrooms below each bell before the jet settles and narrows.
    float start = smoothstep(.018,.20,fuel)*(1.-smoothstep(.24,.67,fuel));
    float join = smoothstep(6., 32., s);
    float gap = smoothstep(.01,3.,s);
    float size = 1.795 + s * (.062 + uVacuum*.25)
      + gap * (.89*flow + start*(1.06+1.35*swirl.z));
    float throat = (1. - smoothstep(.58,1.04,jet/max(.1,size))) * (fuel+.23*start);
    float envelope = 5.05 + s * (.032 + uVacuum*.18) + flow*(2.63+s*.084);
    float tail = (1. - smoothstep(.34,1.,inner/max(.1,envelope))) * dot(uJets, vec3(.2,.4,.4));
    float body = mix(throat, tail, join) * (1. - smoothstep(uLong*.34,uLong,s)) * uPower;
    if (body < .003) continue;
    if (first < 0.) first = t;
    // The F-1's dark, fuel-rich film gives way to a luminous mixing layer.
    // Keep the collar at low altitude so the five exits remain distinguishable.
    float turn = s * (1.+.69*start) + flow*3.7*uCollar + .54*start;
    float film = smoothstep(1.09,1.68,jet) * (1.-smoothstep(0.,2.1,s));
    float collar = smoothstep(1.85*uCollar, 7.36*uCollar, turn) * (1.-.63*film);
    float hot = clamp(body * (.87 + .78 * flow) - .09*smoothstep(28.,114.,s),0.,1.35);
    vec3 rim = vec3(1.,.116,.008);
    vec3 fire = mix(rim, vec3(1.,.32,.029), smoothstep(.09,.68,hot));
    fire = mix(fire, vec3(1.,.73,.27), smoothstep(.64,1.22,hot));
    float core = mix(4.76,1.69,start) * (.30 + hot * hot);
    fire *= core*mix(1., .62, smoothstep(30.,160.,s))*uHeat / (1. + .047*uVacuum*s);
    fire = mix(fire, vec3(1.8,.26,.055) * (.3 + w), smoothstep(0., .45, uVacuum) * smoothstep(16., 120., s) * .7);
    // Past the five separate cores, the dense near-ground jet saturates
    // toward white. At altitude it expands and loses that bright centre.
    float mixing = smoothstep(13.,33.,s) * (1.-smoothstep(79.,142.,s)) * (1.-smoothstep(.02,.46,uVacuum));
    fire += vec3(5.3,4.27,3.34) * mixing * smoothstep(.32,.94,hot);
    vec3 shroud = mix(vec3(.021,.011,.009),vec3(.124,.041,.014),w)+rim*start*.97;
    // The cool skirt traces the individual exit rims. Fade the dark
    // envelope at low ambient pressure, without adding another ray step.
    fire = mix(shroud*(1.-.66*film),fire,mix(collar,1.,.73*uVacuum));
    // During liftoff a low camera can see into the open engine bells.
    float innerGlow = (1. - smoothstep(.03,.33,s)) * (1. - smoothstep(.86,1.53,jet));
    fire += vec3(5.6,1.56,.22) * innerGlow * (1. + flow*.27);
    float thick = body * mix(1.17, .32, collar) * mix(1., .36, join) * len;
    thick *= 1. - .46 * uVacuum * smoothstep(4.,52.,s);
    float part = 1. - exp(-thick);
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
  const g = new T.CylinderGeometry(1, 1, 1, 18)
  g.translate(0, -.5, 0)
  const m = new T.ShaderMaterial({
    side: T.BackSide, transparent: true, blending: T.AdditiveBlending, depthWrite: false,
    uniforms: {
      uTint: { value: new T.Color(...tint) }, uPower: { value: 0 }, uTime: { value: 0 },
      uShape: { value: new T.Vector4(exit, long, spread, strength) },
    },
    vertexShader: /* glsl */`
uniform vec4 uShape;
varying vec3 vExit, vEye;
void main(){
  float width = (uShape.x+uShape.z)*1.04;
  vExit = position * vec3(width,uShape.y,width);
  vEye = inverse(modelViewMatrix)[3].xyz;
  gl_Position = projectionMatrix*modelViewMatrix*vec4(vExit,1.);
}`,
    fragmentShader: /* glsl */`
uniform vec3 uTint;
uniform float uPower, uTime;
uniform vec4 uShape;
uniform mat4 projectionMatrix, modelViewMatrix;
varying vec3 vExit, vEye;
float hash(vec3 p){
  p = fract(p*.1031);
  p += dot(p,p.yzx+33.33);
  return fract((p.x+p.y)*p.z);
}
float noiseAt(vec3 p){
  vec3 q = floor(p), d = fract(p);
  d = d*d*(3.-2.*d);
  vec3 x = vec3(1.,0.,0.), y = x.zxy, z = x.yzx;
  vec2 one = mix(vec2(hash(q),hash(q+y)), vec2(hash(q+x),hash(q+x+y)),d.x);
  vec2 two = mix(vec2(hash(q+z),hash(q+y+z)),vec2(hash(q+x+z),hash(q+x+y+z)),d.x);
  vec2 a = mix(one,two,d.z);
  return mix(a.x,a.y,d.y);
}
void main(){
  vec3 ray = normalize(vExit-vEye);
  float b = dot(vEye.xz,ray.xz);
  float a = max(.00001,dot(ray.xz,ray.xz));
  float width = (uShape.x+uShape.z)*1.04;
  float h = b*b - a*(dot(vEye.xz,vEye.xz)-width*width);
  if(h<=0.) discard;
  vec2 axial = (vec2(0.,-uShape.y)-vEye.y)/(ray.y+1e-7);
  float at = max(0.,max((-b-sqrt(h))/a,min(axial.x,axial.y)));
  float end = min(length(vExit-vEye),max(axial.x,axial.y));
  if(at>=end) discard;
  float dt = (end-at)/14.;
  float phase = fract(52.982*fract(dot(gl_FragCoord.xy, vec2(.06711056,.00583715))));
  vec3 light = vec3(0.);
  float first = -1.;
  for(int i=0;i<14;i++){
    float t = at + dt*(float(i)+.5+(phase-.5)*.51);
    vec3 p = vEye + ray*t;
    float s = clamp(-p.y/uShape.y,0.,1.);
    float r = uShape.x + pow(s,.78)*uShape.z;
    float ratio = length(p.xz)/r;
    if(ratio>1.1)continue;
    float w = noiseAt(vec3(p.xz*2.05/r, s*16.-uTime*9.));
    float depth = max(0.,ratio+(w-.5)*.25);
    float core = exp(-depth*depth*4.9);
    // The bright throat fades into an optically thin, freely expanding jet.
    float gas = exp(-s*28.)*1.94+exp(-s*7.)*.34 + exp(-s*2.)*.084;
    float emission = core*gas*(1.-smoothstep(.49,1.,s))*(.49+.82*w);
    if(emission<.0002)continue;
    if(first<0.)first=t;
    vec3 tint = mix(uTint,vec3(1.),.28*exp(-s*43.));
    light += tint*emission*dt/r;
  }
  if(first<0.)discard;
  vec4 clip = projectionMatrix*modelViewMatrix*vec4(vEye+ray*first,1.);
  gl_FragDepth = .5+.5*clip.z/clip.w;
  gl_FragColor = vec4(light*uPower*uShape.w,1.);
}`,
  })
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
    this.mesh = new T.Mesh(g, new T.ShaderMaterial({ ...over, depthWrite: false, side: T.FrontSide, uniforms: { uMap: { value: map }, uTime: { value: 0 }, uTint: { value: new T.Color(...tint) }, uSun: { value: vec(0, 1, 0) }, uSunlight: { value: new T.Color(1, 1, 1) }, uSky: { value: new T.Color(0.3, 0.4, 0.55) }, uFade: { value: 1 }, uLoop: { value: 0 } },
      vertexShader: /* glsl */`attribute vec4 aFrom, aPush, aBody, aOdd; uniform float uTime, uLoop; varying vec2 vUv; varying vec4 vLook; varying vec3 vRight, vUp, vAt;
void main() { float age = uTime - aFrom.w; if (uLoop > .5) age = mod(age, aBody.z); float k = aPush.w, on = step(0., age) * step(age, aBody.z); vec3 p = aFrom.xyz + aPush.xyz * (1. - exp(-k * max(age, 0.))) / k; p.y += aOdd.w * max(age, 0.) * smoothstep(0., 3., age);
  float size = (aBody.x + aBody.y * sqrt(max(age, 0.))) * on, turn = aOdd.y + aOdd.z * age, c = cos(turn), s = sin(turn); p.y += size * .14;
  p = (modelMatrix * vec4(p, 1.)).xyz; vec3 r = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), u = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vRight = r * c + u * s; vUp = u * c - r * s;
  vAt = p + (vRight * position.x + vUp * position.y) * size;
  vUv = vec2((aOdd.x + position.x * .5 + .5) / 4., position.y * .5 + .5); vLook = vec4(aBody.w * smoothstep(0., .35, age) * (1. - smoothstep(aBody.z * .45, aBody.z, age)), age, size, length(p - cameraPosition));
  gl_Position = projectionMatrix * viewMatrix * vec4(vAt, 1.); if (on < .5) gl_Position = vec4(2., 2., 2., 1.); }`,
      fragmentShader: /* glsl */`uniform sampler2D uMap; uniform vec3 uTint, uSun, uSunlight, uSky; uniform float uFade; varying vec2 vUv; varying vec4 vLook; varying vec3 vRight, vUp, vAt;
void main() { vec4 m = texture2D(uMap, vUv); float a = m.a * vLook.x * uFade * smoothstep(max(1.2, vLook.z * .55), max(vLook.z * 1.8, 6.), vLook.w); if (a < .004) discard; vec3 back = normalize(cross(vRight, vUp)), l = vec3(dot(uSun, vRight), dot(uSun, vUp), dot(uSun, back)); vec3 w = l * l;
  float sun = w.x * (l.x > 0. ? m.r : 1. - m.r) + w.y * (l.y > 0. ? m.g : 1. - m.g) + w.z * (l.z > 0. ? m.b : .32);
  vec3 c = uTint * (uSunlight * (.05 + sun * sun * 1.45) + uSky * 1.06);
  gl_FragColor = vec4(c * a, a); }` })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 4
  }
  get look() { return this.mesh.material.uniforms }
  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose() }
}

/** For each ice flake cache the position and speed of its release on the
 * same pad trajectory that drives the vehicle. No integration history is
 * needed, even when the visitor scrubs backwards at quarter speed. */
export function fallingIce(count: number) {
  const base = new T.TetrahedronGeometry(1), g = new T.InstancedBufferGeometry(), roll = dice(33)
  const a = new Float32Array(count * 4), b = new Float32Array(count * 4), c = new Float32Array(count * 2)
  g.setAttribute('position', base.attributes.position)
  g.setAttribute('normal', base.attributes.normal)
  for (let i = 0; i < count; i++) {
    const zone = roll(), y = zone < 0.65 ? 26.65 + roll() * 12.92 : zone < 0.86 ? 49.7 + roll() * 13.6 : 74 + roll() * 8
    const radius = y > 70 ? 3.35 : 5.09
    const birth = -.47 + roll() ** 1.81 * 8.45
    a.set([roll() * Math.PI * 2, y + padHeight(birth), radius, birth], i * 4)
    b.set([.031 + .183 * roll() ** 2.94, roll() * 6.28, 0.28 + roll() * 2.1, 2 + roll() * 9], i * 4)
    c.set([padDrift(birth), padSpeed(birth)], i * 2)
  }
  g.setAttribute('aStart', new T.InstancedBufferAttribute(a, 4))
  g.setAttribute('aOwn', new T.InstancedBufferAttribute(b, 4))
  g.setAttribute('aRelease', new T.InstancedBufferAttribute(c, 2))
  g.instanceCount = count
  const m = new T.ShaderMaterial({
    side: T.DoubleSide,
    uniforms: { uTime: { value: 0 }, uSun: { value: vec() }, uFire: { value: 0 } },
    vertexShader: /* glsl */`
attribute vec4 aStart, aOwn;
attribute vec2 aRelease;
uniform float uTime;
varying vec3 vN;
varying float vY;
void main() {
  float age = uTime-aStart.w, t = max(0.,age);
  vec3 way = vec3(sin(aStart.x),0.,cos(aStart.x));
  vec3 p = way * (aStart.z + aOwn.z * (1.-exp(-t*.86))*1.91);
  p.x += aRelease.x - .18*t*t;
  p.y = aStart.y + aRelease.y*t - 4.67*t*t;
  float scale = aOwn.x*step(0.,age)*smoothstep(-1.2,1.4,p.y)*(1.-smoothstep(2.85,4.34,t));
  float c = cos(aOwn.y+t*aOwn.w), n = sin(aOwn.y+t*aOwn.w);
  mat3 spin = mat3(c,0.,n,0.,1.,0.,-n,0.,c)*mat3(1.,0.,0.,0.,c,-n,0.,n,c);
  vN = spin * normal;
  p += spin * (position * vec3(1.34, .73, .21)) * scale;
  vY = p.y;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
}`,
    fragmentShader: /* glsl */`
uniform vec3 uSun;
uniform float uFire;
varying vec3 vN;
varying float vY;
void main() {
  float l = abs(dot(normalize(vN),uSun));
  vec3 glint = vec3(.82,.92,1.) * (.54 + 1.68*l + 1.5*pow(l,14.));
  glint += vec3(1.,.42,.08)*uFire*exp(-max(vY,0.)/16.)*1.6;
  gl_FragColor = vec4(glint,1.);
}`,
  })
  const mesh = new T.Mesh(g, m)
  mesh.frustumCulled = false
  return mesh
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
