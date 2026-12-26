/** The road at night: grass at the end of a summer day, deep snow at minus twenty, and everything in between. */
import * as T from 'three'
import { dice, LIGHT, lightUniforms, MOON, NOISE, shared } from './light'
import { mist, village, woodland } from './winter'

const fract = (v: number) => v - Math.floor(v), mix = (a: number, b: number, t: number) => a + (b - a) * t, step = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t) }
const hash = (x: number, y: number) => { let a = fract(x * 123.34), b = fract(y * 456.21); const d = a * (a + 45.32) + b * (b + 45.32); a += d; b += d; return fract(a * b) }
export const noise = (x: number, y: number) => { const i = Math.floor(x), j = Math.floor(y); let u = x - i, v = y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); return mix(mix(hash(i, j), hash(i + 1, j), u), mix(hash(i, j + 1), hash(i + 1, j + 1), u), v) }
export const hills = (x: number, y: number) => noise(x, y) * 0.5 + noise(x * 2.03 + 7.1, y * 2.03 + 7.1) * 0.27 + noise(x * 4.1 + 3.7, y * 4.1 + 3.7) * 0.15
/** The road runs along x. The car keeps to its lane at z = 0; the other lane is on the viewer's side. */
const LEFT = -5.5, RIGHT = 1.75
export function ground(x: number, z: number) {
  const off = Math.max(LEFT - z, z - RIGHT, 0), away = step(0, 2.2, off), bank = Math.exp(-(((off - 0.9) / 0.55) ** 2)) * (off > 0 ? 0.3 : 0)
  return bank * (0.75 + 0.5 * noise(x * 0.9, z)) + away * ((hills(x * 0.16 + 3, z * 0.16) - 0.42) * 1.25 + 0.1) + step(24, 130, Math.abs(z)) * (1 + 13 * hills(x * 0.017 + 9, z * 0.021 + 2) ** 1.5) * (z > 0 ? 1 : 0.4)
}
function groundGeometry(n: number) {
  const pos = new Float32Array((n + 1) ** 2 * 3), index: number[] = [], bend = (t: number, near: number, far: number) => Math.sign(t) * (Math.abs(t) * near + Math.abs(t) ** 4.2 * far)
  for (let a = 0; a <= n; a++) for (let b = 0; b <= n; b++) { const x = bend((a / n) * 2 - 1, 16, 150), z = bend((b / n) * 2 - 1, 13, b > n / 2 ? 170 : 40) - 1; pos.set([x, ground(x, z), z], (a * (n + 1) + b) * 3) }
  for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) { const k = a * (n + 1) + b; index.push(k, k + 1, k + n + 1, k + 1, k + n + 2, k + n + 1) }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setIndex(index); g.computeVertexNormals(); return g
}
const GROUND = /* glsl */`varying vec3 vPos, vNormal2;
float rut(float z) { float d = min(abs(abs(z) - .78), abs(abs(z + 3.72) - .78)); return smoothstep(.2, .09, d + .05 * cloud(vec2(vPos.x * .7, z * 2.))); }
float relief(vec2 q, float road) { float field = 0., lane = 0.; if (road < .999) field = cloud(q * 1.7) * .16 + (soft(q * 7.) * .6 + soft(q * 15. + 7.1) * .4) * .03; if (road > .001) { float r = rut(q.y); lane = cloud(q * vec2(1.4, 4.)) * .03 - r * .035 * uSnow + r * .012 * soft(vec2(q.x * 14., q.y * 10.)) * uSnow; } return mix(field, lane, road); }
void main() {
  vec3 p = vPos, v = normalize(uEye - p); float road = smoothstep(.1, -.16, max(${LEFT.toFixed(2)} - p.z, p.z - ${RIGHT.toFixed(2)}) + .12 * (soft(p.xz * 1.3) - .5)), far = length(p - uEye), e = .012 + far * .0016;
  vec3 n = normalize(vNormal2); if (far < 60.) { float h = relief(p.xz, road), hx = relief(p.xz + vec2(e, 0.), road), hz = relief(p.xz + vec2(0., e), road); n = normalize(n - vec3(hx - h, 0., hz - h) / e * smoothstep(60., 8., far)); }
  float r = rut(p.z) * road, patchy = cloud(p.xz * .6) * .5 + cloud(p.xz * 3.4) * .5, cover = smoothstep(patchy * .75 + r * .3 * (1. - uSnow * .55), patchy * .75 + .16 + r * .3, uSnow * 1.08);
  // Summer: asphalt with a broken line, dry grass beside it. Winter: snow, pressed blue where wheels go.
  float mark = smoothstep(.075, .06, abs(p.z + 1.86)) * step(.45, fract(p.x * .11 + .2)) + smoothstep(.06, .045, abs(p.z - 1.45)) + smoothstep(.06, .045, abs(p.z + 5.2));
  vec3 grass = mix(vec3(.046, .069, .022), vec3(.2, .15, .05), cloud(p.xz * 2.2)), tar = mix(vec3(.03, .031, .034), vec3(.05, .049, .05), soft(p.xz * 90.)) + mark * vec3(.42, .4, .36) * (1. - .5 * soft(p.xz * 30.));
  vec3 bare = mix(grass, tar, road), snow = mix(vec3(.78, .85, .95), vec3(.42, .51, .66), r * .7); vec3 tint = mix(bare, snow, cover);
  float moon = moonShade(p);
  vec2 body = abs(p.xz)-vec2(1.825,.74);
  float under = smoothstep(-.08,.55, length(max(body,0.)) + min(max(body.x,body.y),0.));
  float rubber = 1.;
  for (int k = 0; k < 4; k++) {
    vec2 w = vec2(k < 2 ? 1.5 : -1.42, k == 0 || k == 2 ? -.78 : .78);
    vec2 contact = (p.xz-w) * vec2(4.1,6.);
    rubber *= 1. - .91*exp(-dot(contact, contact));
  }
  // Fine ridges where tyre blocks have compressed the snow. No marks in front of the parked car.
  float tracks = (1.-smoothstep(1.52,1.64,p.x)) * (1.-smoothstep(1.01,1.24,abs(p.z))) * cover * r;
  float teeth = abs(fract(p.x*11.5 - abs(abs(p.z)-.78)*4.) - .5);
  tint *= 1. - tracks * (.19 + .2 * (1. - smoothstep(.18,.26,teeth)));
  vec3 c = lit(p,n,v,tint,mix(.63,.86,cover),0.,moon);
  c *= mix(.13,1.,under) * rubber;
  vec3 w = hearth(p,n);
  c += w * tint * (1. - under) * .84;
  c += moonColour() * moon * under * pow(clamp(dot(n,normalize(MOON+v)),0.,1.),7.) * .19 * cover * vec3(.8,.92,1.);
  // Nearby houses warm the snow under their windows.
  float village = max(exp(-length((p.xz-vec2(-36.,55.))*vec2(.224,.36))), exp(-length((p.xz-vec2(-27.,63.))*vec2(.235,.35))));
  village += exp(-length((p.xz-vec2(-58.,69.))*vec2(.25,.33)));
  c += vec3(1.,.38,.08)*village*1.18;
  // Single grains catch the moon.
  float grain = hash3(floor(p * 95.)); vec3 g = normalize(vec3(hash3(floor(p * 95.) + 3.) - .5, .55, hash3(floor(p * 95.) + 7.) - .5)); c += (moonColour() * moon * .8 + w * 2.) * step(.93, grain) * pow(clamp(dot(g, normalize(v + MOON)), 0., 1.), 60.) * 9. * cover * smoothstep(16., 3., far);
  gl_FragColor = vec4(fogged(c, p), 1.);
}`
const PLAIN = 'varying vec3 vPos, vNormal2; void main() { vec4 p = modelMatrix * vec4(position, 1.); vPos = p.xyz; vNormal2 = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * p; }'

/** A spruce: rings of drooping branches with ragged ends. */
export function spruce(rings: number, seed: number) {
  const pos: number[] = [], rim2: number[] = [], roll = dice(seed), N = 13
  for (let k = 0; k < rings; k++) {
    const t = k / rings, y = 0.1 + t * 0.86, wide = 0.3 * (1 - t) ** 0.85 + 0.016, tall = 0.26 * (1 - t) + 0.08, twist = roll() * 6, rim = Array.from({ length: N * 2 }, (_, a) => { const g = twist + (a / N) * Math.PI, r = wide * (a % 2 ? 0.62 : 0.9 + 0.35 * roll()); return [Math.cos(g) * r, y - wide * (a % 2 ? 0.16 : 0.42 + 0.2 * roll()), Math.sin(g) * r] })
    for (let a = 0; a < N * 2; a++) { const b = (a + 1) % (N * 2); pos.push(0, y + tall, 0, ...rim[b], ...rim[a]); rim2.push(0, 1, 1) }
  }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('aRim', new T.Float32BufferAttribute(rim2, 1)); g.computeVertexNormals(); return g
}
const TREE = /* glsl */`varying vec3 vPos, vNormal2, vSeat; varying float vRim;
void main() { vec3 v = normalize(uEye - vPos), n = normalize(vNormal2); if (n.y < 0.) n.y *= -.4; n = normalize(n * .5 + normalize(vec3(vSeat.x, .09, vSeat.z)) + (vec3(soft(vPos.xy * 5.), soft(vPos.zy * 5.), soft(vPos.xz * 5. + vPos.y * 3.)) - .5) * .9); float lump = soft(vPos.xy * 3.1 + vPos.z * 2.) * .6 + soft(vPos.zy * 7. + vPos.x * 5.) * .4;
  if (vRim > .53 + lump * .81) discard;
  float heap = smoothstep(1.14 - uSnow * .95, 1.25 - uSnow * .95, lump + .35 * smoothstep(1.02, .55, vRim)) * (1. - .85 * smoothstep(.86, .97, vRim)) * uSnow; vec3 tint = mix(mix(vec3(.02, .035, .03), vec3(.05, .06, .02), 1. - uCold), vec3(.7, .78, .88), heap);
  vec3 c = lit(vPos, n, v, tint * mix(.16, 1., smoothstep(.3, .85, vRim)), .9, 0., 1.); gl_FragColor = vec4(fogged(c, vPos), 1.); }`

const FLAKE_VERTEX = /* glsl */`attribute vec4 aSeed; uniform float uTall, uSnowfall; varying vec3 vC; varying float vA, vSoft;
void main() {
  float k = aSeed.w;
  vec3 box = vec3(27.,12.,24.), p = aSeed.xyz * box;
  float speed = .54 + .76 * k;
  float slide = uTime * (.26 + .31*k);
  float wave = p.z*.75 + p.x*.28 + k*32.;
  p.y -= uTime * speed + .078*sin(wave + uTime*1.18);
  p.x += slide + .25*sin(wave + uTime*(.64+k)) + .61*sin(uTime*.44+p.z*.23);
  p.z += .39*cos(uTime*(.52+k) + wave);
  p = mod(p - uEye + box*.5,box) - box*.5 + uEye;
  vec4 q = viewMatrix * vec4(p,1.);
  float away = -q.z;
  gl_Position = projectionMatrix * q;
  float size = (.004 + .014*fract(k*7.3)) * projectionMatrix[1][1] * uTall / max(away,.1);
  vSoft = 1. - smoothstep(.3,3.6,away);
  gl_PointSize = clamp(size * (1. + 1.85*vSoft),1.4,58.);
  vA = min(1.,size/1.7) * (1. - vSoft*.88) * smoothstep(.16,.7,away) * smoothstep(.0,.24,p.y) * step(fract(k*13.7),uSnowfall);
  vec3 l = sky(vec3(0.,.5,.5))*.65 + moonColour()*.26 + hearth(p,normalize(uEye - p))*.75 + lamps(p,normalize(uEye - p + vec3(0.,0.,.001)))*1.3;
  vC = l * vec3(.89,.95,1.) * 3.35;
  if (vA < .003) gl_Position = vec4(2.,2.,2.,1.);
}`

export class Night {
  readonly scene = new T.Scene()
  readonly snowfall = { value: 0 }
  private tall = { value: 900 }
  private shadeTarget: T.WebGLRenderTarget
  private shadeCamera = new T.OrthographicCamera(-4.4, 4.4, 2.6, -2.6, 1, 16)
  private flat = new T.ShaderMaterial({ vertexShader: 'void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'void main() { gl_FragColor = vec4(1.); }', side: T.DoubleSide })
  private drawn = false
  constructor(light: boolean) {
    const make = (vertexShader: string, body: string, extra: Partial<T.ShaderMaterialParameters> = {}) => new T.ShaderMaterial({ uniforms: { ...lightUniforms(), uTall: this.tall, uSnowfall: this.snowfall }, vertexShader, fragmentShader: `${NOISE}${LIGHT}${body}`, ...extra }), scene = this.scene, roll = dice(11)
    const dome = new T.Mesh(new T.SphereGeometry(400, 32, 20), make(PLAIN, /* glsl */`varying vec3 vPos; void main() { vec3 d = normalize(vPos - uEye); vec3 c = sky(d);
      // Stars: one in some cells of a fine net over the sky, more of them on a clear winter night.
      vec2 g = vec2(atan(d.z, d.x) * 60., asin(clamp(d.y, -1., 1.)) * 62.), i = floor(g); float s = hash1(i); vec2 o = vec2(hash1(i + 4.), hash1(i + 9.)) * .6 + .2; float r = length((fract(g) - o) * vec2(cos(asin(clamp(d.y, -1., 1.))), 1.)); c += step(.72, s) * smoothstep(.055, .0, r) * pow(fract(s * 91.7), 3.) * vec3(.8, .9, 1.) * 1.6 * smoothstep(.05, .35, d.y) * mix(.25, 1., uCold);
      // Long ridges. The upper slopes reflect twilight and the lower valleys fade into the haze.
      vec2 h = normalize(d.xz+1e-6);
      vec2 flatDir = vec2(h.x*.74-h.y*.63,h.y*.74+h.x*.63);
      float ridges = cloud(flatDir*6.2) + .4*cloud(flatDir*16.3+7.1) + .17*cloud(flatDir*41.4);
      float height = .057 + .135*ridges;
      float ridge = 1. - smoothstep(height-.0004,height+.002,d.y);
      vec3 mistColour = sky(normalize(vec3(d.x,.032,d.z)));
      float relief = cloud(flatDir*26.3 + d.y * vec2(8.,-35.));
      float granite = smoothstep(.59,.82,relief + .21 * (1. - smoothstep(.0,.038,height-d.y)));
      vec3 mountain = mix(vec3(.008,.019,.039),vec3(.026,.068,.137),relief);
      mountain += (.043 + .12*uSnow)*granite*moonColour();
      c = mix(c,mix(mistColour,mountain,.57*smoothstep(.006,.149,d.y)),ridge);
      float near = .048 + .075*cloud(flatDir*8.5+3.);
      c = mix(c,mistColour*.44, .64 * (1.-smoothstep(near-.002,near+.002,d.y)));
      vec2 g2 = flatDir * 2.8 + vec2(uTime*.0028,0.);
      float veil = cloud(g2 + d.y*vec2(2.7,11.5));
      float layer = cloud(g2*2. + d.y*vec2(4.8,44.));
      c *= 1. + (veil-.5)*.52 + (layer-.5)*.13;
      c += mistColour*vec3(.34,.45,.6)*smoothstep(.49,.82,veil+layer*.26)*.68;
      gl_FragColor = vec4(c,1.); }`, { side: T.BackSide, depthWrite: false })); dome.frustumCulled = false; dome.renderOrder = 2; scene.add(dome)
    const land = new T.Mesh(groundGeometry(light ? 150 : 230), make(PLAIN, GROUND)); land.frustumCulled = false; land.renderOrder = 1; scene.add(land)
    // Woods on the far side, thicker to the edges of the picture so that the car stands against the sky.
    const wood = light ? 90 : 170; for (const kind of [0, 1]) {
      const m = new T.InstancedMesh(spruce(light ? 9 : 13, 3 + kind), new T.ShaderMaterial({ uniforms: lightUniforms(), vertexShader: 'attribute float aRim; varying vec3 vPos, vNormal2, vSeat; varying float vRim; void main() { vRim = aRim; vSeat = position; vec4 p = modelMatrix * instanceMatrix * vec4(position, 1.); vPos = p.xyz; vNormal2 = normalize(mat3(instanceMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * p; }', fragmentShader: `${NOISE}${LIGHT}${TREE}`, side: T.DoubleSide }), wood); const o = new T.Object3D()
      for (let k = 0; k < wood; k++) { const x = (roll() * 2 - 1) * 105, z = 48 + roll() ** .8 * 70, h = 2.1 + roll() ** 2 * 5; if ( [[-37, 58], [-27, 66], [-58, 72], [26, 74], [40, 66]].some(([a, b]) => z < b + 2 && z > b - 30 && Math.abs(x - a - (b - z) * 0.5) < 5)) { m.setMatrixAt(k, new T.Matrix4().makeScale(0, 0, 0)); continue } o.position.set(x, ground(x, z) - 0.15, z); o.scale.set(h * (0.75 + roll() * 0.3), h, h * (0.75 + roll() * 0.3)); o.rotation.set((roll() - 0.5) * 0.05, roll() * 6.3, (roll() - 0.5) * 0.05); o.updateMatrix(); m.setMatrixAt(k, o.matrix) }
      m.frustumCulled = false; scene.add(m)
    }
    woodland(scene, ground, light)
    village(scene, ground)
    mist(scene)
    // Tufts of grass that the snow buries.
    const blades = light ? 2600 : 7000, tuft: number[] = []; for (let b = 0; b < 5; b++) { const a = b * 1.26, x = Math.cos(a), z = Math.sin(a), w = 0.012; tuft.push(-z * w, 0, x * w, z * w, 0, -x * w, x * (0.09 + 0.03 * b), 0.3 + 0.07 * (b % 3), z * (0.09 + 0.03 * b)) }
    const g = new T.InstancedBufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(tuft, 3)); const at = new Float32Array(blades * 4); for (let k = 0; k < blades; k++) { const near = roll() < 0.35, x = near ? 7 - roll() * 9 : (roll() * 2 - 1) * 21, z = near ? LEFT - 0.25 - roll() * 1.4 : RIGHT + 0.2 + roll() ** 1.6 * 13; at.set([x, ground(x, z), z, 0.5 + roll()], k * 4) } g.setAttribute('aAt', new T.InstancedBufferAttribute(at, 4)); g.instanceCount = blades
    const grass = new T.Mesh(g, make('attribute vec4 aAt; uniform float uSnow, uTime; varying vec3 vPos; varying float vUp; void main() { float c = cos(aAt.w * 40.), s = sin(aAt.w * 40.); vec3 q = position; q.xz = mat2(c, s, -s, c) * q.xz; q *= aAt.w * mix(1., .33, uSnow); q.x += q.y * q.y * .5 * sin(uTime * 1.4 + aAt.x); vec3 p = q + aAt.xyz; p.y -= uSnow * .107; vPos = p; vUp = position.y / .4; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }',
      'varying vec3 vPos; varying float vUp; void main() { vec3 v = normalize(uEye - vPos), tint = mix(mix(vec3(.05, .05, .015), vec3(.4, .28, .08), vUp), vec3(.62, .7, .8), smoothstep(.2, .9, uSnow) * .8); gl_FragColor = vec4(fogged(lit(vPos, normalize(vec3(0., 1., -.25)), v, tint * (.35 + vUp), .9, 0., 1.), vPos), 1.); }', { side: T.DoubleSide })); grass.frustumCulled = false; scene.add(grass)
    const many = light ? 5500 : 10200, f = new T.BufferGeometry(), seeds = new Float32Array(many * 4).map(() => roll()); f.setAttribute('position', new T.BufferAttribute(new Float32Array(many * 3), 3)); f.setAttribute('aSeed', new T.BufferAttribute(seeds, 4))
    const flakes = new T.Points(f, make(`${NOISE}${LIGHT}${FLAKE_VERTEX}`, 'varying vec3 vC; varying float vA, vSoft; void main() { vec2 st = (gl_PointCoord-.5)*2.; float r=length(vec2(st.x + st.y*(.24-.2*vSoft),st.y)*vec2(1.45-.45*vSoft,1.)); float a=(1.-smoothstep(mix(.16,.63,vSoft),1.,r))*vA*.86; gl_FragColor = vec4(vC * a, a * .5); }', { transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor })); flakes.frustumCulled = false; flakes.renderOrder = 9; scene.add(flakes)
    this.shadeTarget = new T.WebGLRenderTarget(light ? 512 : 1024, light ? 512 : 1024, { depthTexture: new T.DepthTexture(1, 1, T.UnsignedIntType), minFilter: T.NearestFilter, magFilter: T.NearestFilter }); shared.uShade.value = this.shadeTarget.depthTexture
    this.shadeCamera.position.copy(MOON).multiplyScalar(8); this.shadeCamera.lookAt(0, 0.4, 0); this.shadeCamera.updateMatrixWorld(); this.shadeCamera.updateProjectionMatrix(); shared.uShadeView.value.multiplyMatrices(this.shadeCamera.projectionMatrix, this.shadeCamera.matrixWorldInverse)
  }
  /** The shadow of the car under the moon; the car stands still in the picture, so once is enough. */
  shade(gl: T.WebGLRenderer, car: T.Object3D) {
    if (this.drawn) return; this.drawn = true; const s = new T.Scene(), parent = car.parent; s.overrideMaterial = this.flat; s.add(car); gl.setRenderTarget(this.shadeTarget); gl.clear(); gl.render(s, this.shadeCamera); if (parent) parent.add(car)
  }
  draw(gl: T.WebGLRenderer, camera: T.Camera, tall: number) { this.tall.value = tall; gl.render(this.scene, camera) }
  dispose() { this.scene.traverse(o => { if (o instanceof T.InstancedMesh) o.dispose(); if (o instanceof T.Mesh || o instanceof T.Points) { o.geometry.dispose(); (o.material as T.Material).dispose() } }); this.shadeTarget.dispose(); this.flat.dispose(); shared.uShade.value = null }
}
