/**
 * A hand held out of the window of a car, on a road by the sea, early in the morning. The seat is on the right, so the wind comes
 * from the left. The hand is the scan "Hand - Realistic" from Blender Studio's Human Base Meshes (CC0); see SOURCE.md.
 * Metres, seen from the seat: x to the right (backwards along the road), y up, -z out of the window.
 */
import * as T from 'three'
import { SUN, SUNLIGHT, skyGlsl } from './sky'
import { Fill } from './stage'

/** Middle of the palm when nothing pushes, and the shoulder. */
const PALM = new T.Vector3(0.0, -0.012, -1), SHOULDER = new T.Vector3(0.30, -0.235, -0.24)
/** Width of the hand from thumb side to little finger, which is one length in the air's own picture. */
const WIDTH = 0.118
const FOV = 22

export async function loadHand(url: string) {
  const answer = await fetch(url); if (!answer.ok) throw new Error(`hand ${answer.status}`)
  const data = await answer.arrayBuffer(), head = new DataView(data), n = head.getUint32(0, true), tris = head.getUint32(4, true), f = (k: number) => head.getFloat32(8 + k * 4, true), lo = [f(0), f(1), f(2)], size = [f(3), f(4), f(5)]
  let at = 32; const pos = new Int16Array(data, at, n * 4); at += n * 8; const nor = new Int8Array(data, at, n * 4); at += n * 4 + n * 4; const extra = new Uint8Array(data, at, n * 4); at += n * 4; const index = new Uint16Array(data.slice(at, at + tris * 6))
  const P = new Float32Array(n * 3), N = new Float32Array(n * 3), E = new Float32Array(n * 2)
  // Turned over: thumb towards the wind, back of the hand up.
  for (let k = 0; k < n; k++) { for (let a = 0; a < 3; a++) { const s = a === 2 ? 1 : -1; P[k * 3 + a] = s * (lo[a] + ((pos[k * 4 + a] + 32767) / 65534) * size[a]); N[k * 3 + a] = (s * nor[k * 4 + a]) / 127 } E[k * 2] = extra[k * 4] / 255; E[k * 2 + 1] = extra[k * 4 + 1] / 255 }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setAttribute('normal', new T.BufferAttribute(N, 3)); g.setAttribute('extra', new T.BufferAttribute(E, 2)); g.setIndex(new T.BufferAttribute(index, 1)); return g
}

export class Drive {
  readonly camera = new T.PerspectiveCamera(FOV, 1.6, 0.05, 40)
  /** Tilt of the hand in radians, thumb side up; how far the wind has moved it, in metres (up, back). */
  tilt = 0
  up = 0
  back = 0
  calm = false
  private car = new T.Group()
  private arm = new T.Group()
  private mirror = new T.Group()
  private scene = new T.Scene()
  private skin: T.MeshStandardMaterial
  private cloth: T.MeshStandardMaterial
  private metal: T.MeshStandardMaterial[] = []
  private uniforms = { uTime: { value: 0 }, uLift: { value: 0 }, uTilt: { value: 0 } }
  private view: Fill
  /** The road behind, seen in the mirror: the side of the car, the road, grass and the sea. */
  private glass = new T.ShaderMaterial({ uniforms: { uGone: { value: 0 } }, vertexShader: 'varying vec2 vUv; void main() { vUv = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: /* glsl */`varying vec2 vUv; uniform float uGone;
float hash(float n) { return fract(sin(n * 91.7) * 437.5); }
void main() { vec2 p = vUv - vec2(-.42, .10); vec3 c = mix(vec3(.80, .60, .60), vec3(.20, .31, .52), smoothstep(-.02, .75, p.y)); c = mix(c, vec3(.42, .38, .50), smoothstep(.01, -.01, p.y - .05 * smoothstep(.0, -.6, p.x - .1) - .012));
  if (p.y < 0.) { float s = p.x / -p.y, z = 1. / -p.y, w = z * z * .02 + .02, run = uGone * .35 + z * 1.6; vec3 road = vec3(.26, .24, .26), grass = mix(vec3(.15, .16, .08), vec3(.34, .28, .12), hash(floor(run * .5))), sea = mix(vec3(.10, .24, .30), vec3(.55, .48, .52), exp(p.y * 3.));
    c = mix(road, vec3(.85, .82, .76), smoothstep(.05 + w, .05, abs(s - 1.15)) * step(.4, fract(run * .5))); c = mix(c, grass, smoothstep(1.5, 1.5 + w, s)); c = mix(c, sea, smoothstep(2.9, 2.9 + w * 2., s)); c = mix(c, vec3(.72, .60, .60), exp(-z * -.0) * smoothstep(9., 60., z)); c = mix(c, vec3(.03, .11, .14) + vec3(.35, .22, .14) * smoothstep(.55, .75, s / .3 + .3), smoothstep(.27, .25, s)); }
  c *= 1. - .35 * smoothstep(.75, 1., length(vUv)); gl_FragColor = vec4(c, 1.); }` })
  private sun = new T.DirectionalLight(SUNLIGHT, 4.6)

  constructor(hand: T.BufferGeometry) {
    const u = this.uniforms
    // The hand turns about its own length while the forearm in the sleeve stays put, and the wrist is bent up a little so that the back of the hand can be seen.
    const bend = /* glsl */`uniform float uLift, uTime, uTilt;
void bend(inout vec3 p, inout vec3 n) { float far = clamp((-p.z - .06) / .15, 0., 1.); p.y += far * far * (uLift * .016 + sin(uTime * 31. + p.x * 60.) * .0007 * abs(uLift));
  float w = smoothstep(.05, -.035, p.z), a = -uTilt * w, b = .25 * w; vec2 r = vec2(cos(a), sin(a)), q = vec2(cos(b), sin(b)); p.xy = vec2(p.x * r.x - p.y * r.y, p.x * r.y + p.y * r.x); n.xy = vec2(n.x * r.x - n.y * r.y, n.x * r.y + n.y * r.x); p.yz = vec2(p.y * q.x - p.z * q.y, p.y * q.y + p.z * q.x); n.yz = vec2(n.y * q.x - n.z * q.y, n.y * q.y + n.z * q.x); }`
    this.skin = new T.MeshStandardMaterial({ color: '#dd9f7c', roughness: 0.5, envMapIntensity: 1.35 })
    this.skin.onBeforeCompile = s => {
      Object.assign(s.uniforms, u)
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec2 extra; varying vec2 vExtra; varying vec3 vRaw;\n${bend}`)
        .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normal, bent = position; bend(bent, objectNormal);')
        .replace('#include <begin_vertex>', 'vec3 transformed = bent; vExtra = extra; vRaw = position;')
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vExtra; varying vec3 vRaw;`)
        .replace('#include <color_fragment>', `diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.74, .33, .24), .26 * smoothstep(.08, .2, -vRaw.z) + .2 * vExtra.y); diffuseColor.rgb *= mix(.68, 1., vExtra.x);`)
        // Light goes a little way into skin and comes out red: soft edge of the shadow, glowing rims.
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
#if NUM_DIR_LIGHTS > 0
{ vec3 L = directionalLights[0].direction; float d = dot(normal, L); vec3 wrap = max(vec3(0.), (vec3(d) + vec3(.42, .16, .09)) / (1. + vec3(.42, .16, .09))) - max(d, 0.); reflectedLight.directDiffuse += wrap * directionalLights[0].color * diffuseColor.rgb * .3183 * vExtra.x;
  float through = pow(max(dot(-normalize(vViewPosition), -L) * .5 + .5, 0.), 3.) * vExtra.y; reflectedLight.directDiffuse += directionalLights[0].color * vec3(.95, .24, .10) * through * .34; }
#endif`)
    }
    const depth = new T.MeshDepthMaterial(); depth.onBeforeCompile = s => { Object.assign(s.uniforms, u); s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${bend}`).replace('#include <begin_vertex>', 'vec3 transformed = position, side_ = vec3(0., 1., 0.); bend(transformed, side_);') }
    const mesh = new T.Mesh(hand, this.skin); mesh.customDepthMaterial = depth; mesh.position.z = 0.075; mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; this.arm.add(mesh)
    // Sleeve: striped cotton that flaps on the side away from the wind.
    this.cloth = new T.MeshStandardMaterial({ roughness: 0.9, side: T.DoubleSide })
    this.cloth.onBeforeCompile = s => {
      Object.assign(s.uniforms, u)
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nuniform float uTime; varying vec3 vRaw;
vec3 cloth(vec2 q) { float a = q.x * 6.2831853, z = q.y, end = smoothstep(.0, .06, z), lee = smoothstep(-.6, 1., cos(a)), t = uTime;
  float fold = sin(a * 5. + z * 38. + sin(a * 2. + 1.) * 2.) * .0022 + sin(a * 3. - z * 61. + 2.) * .0020, flap = (sin(z * 44. - t * 27. + a) * .0042 + sin(z * 83. - t * 41. + a * 2.) * .0022) * lee * (1.2 - .7 * smoothstep(0., .4, z));
  float r = mix(.0365, .056, smoothstep(0., .5, z)) + .003 * (1. - end) + fold * end + flap + .010 * lee * smoothstep(0., .15, z); return vec3(cos(a) * r * 1.12, sin(a) * r * .92, z + .004 * sin(a * 2. + 1.)); }`)
        .replace('#include <beginnormal_vertex>', 'vec3 c0 = cloth(uv), c1 = cloth(uv + vec2(.004, 0.)), c2 = cloth(uv + vec2(0., .004)); vec3 objectNormal = normalize(cross(c1 - c0, c2 - c0));')
        .replace('#include <begin_vertex>', 'vec3 transformed = c0; vRaw = vec3(uv, 0.);')
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vRaw;')
        .replace('#include <color_fragment>', 'float w = fwidth(vRaw.y) + 1e-5, k = abs(fract(vRaw.y / .034) - .5) * .034; diffuseColor.rgb = mix(vec3(.86, .80, .70), vec3(.045, .13, .23), clamp(.5 + (.0072 - k) / w, 0., 1.)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.86, .80, .70), smoothstep(.019, .017, vRaw.y)); diffuseColor.rgb *= 1. - .35 * smoothstep(.0012, .0, abs(vRaw.y - .017)); if (!gl_FrontFacing) diffuseColor.rgb *= .35;')
    }
    const sleeve = new T.PlaneGeometry(1, 0.8, 72, 90); { const uv = sleeve.getAttribute('uv') as T.BufferAttribute; for (let k = 0; k < uv.count; k++) uv.setY(k, uv.getY(k) * 0.8) }
    const tube = new T.Mesh(sleeve, this.cloth); tube.position.z = 0.112; tube.frustumCulled = false; tube.receiveShadow = true; this.arm.add(tube)

    // The door: a painted sill with a rubber lip and a strip of chrome, and a round mirror.
    const paint = new T.MeshPhysicalMaterial({ color: '#1f5a66', roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.06 }), chrome = new T.MeshStandardMaterial({ color: '#f2efe8', roughness: 0.09, metalness: 1 }), rubber = new T.MeshStandardMaterial({ color: '#0b0d10', roughness: 0.75 }); this.metal.push(paint, chrome, rubber)
    const along = (profile: [number, number][], m: T.Material) => { const s = new T.Shape(profile.map(([z, y]) => new T.Vector2(z, y))), g = new T.ExtrudeGeometry(s, { depth: 3, bevelEnabled: false, curveSegments: 1 }); g.rotateY(Math.PI / 2); g.translate(-1.5, 0, 0); g.computeVertexNormals(); const q = new T.Mesh(g, m); q.receiveShadow = true; this.car.add(q); return q }
    const round = (z: number, y: number, a: number, b: number): [number, number][] => Array.from({ length: 28 }, (_, k) => { const t = (k / 28) * Math.PI * 2; return [z + Math.cos(t) * a, y + Math.sin(t) * b] })
    along(round(0.70, -0.192, 0.05, 0.072), paint); along(round(0.655, -0.166, 0.007, 0.0055), chrome); along(round(0.75, -0.128, 0.007, 0.010), rubber)
    // The mirror sits in front, turned to the driver's side; it shows the sky behind the car.
    const bowl = new T.SphereGeometry(0.062, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2); bowl.scale(1, 0.62, 1)
    const back = new T.Mesh(bowl, chrome), face = new T.Mesh(new T.CircleGeometry(0.0575, 48), this.glass), rim = new T.Mesh(new T.TorusGeometry(0.0598, 0.0028, 12, 60), chrome), foot = new T.Mesh(new T.CylinderGeometry(0.006, 0.009, 0.16, 16), chrome)
    back.rotation.x = -Math.PI / 2; foot.position.set(0.012, -0.1, -0.02); foot.rotation.z = 0.12; this.mirror.add(back, face, rim, foot); this.mirror.position.set(-0.34, -0.078, -0.86); this.mirror.rotation.set(-0.04, 0.62, 0); this.mirror.scale.setScalar(0.62)

    this.sun.castShadow = true; this.sun.shadow.mapSize.set(1024, 1024); this.sun.shadow.bias = -0.0008; this.sun.shadow.normalBias = 0.002; const c = this.sun.shadow.camera; c.left = c.bottom = -0.42; c.right = c.top = 0.42; c.near = 0.2; c.far = 4
    this.car.add(this.arm, this.mirror, this.camera, this.sun.target); this.sun.target.position.copy(PALM); this.scene.add(this.car, this.sun)

    this.view = new Fill(/* glsl */`uniform vec3 uSun; uniform mat3 uBasis; uniform vec2 uLens; uniform float uTime, uGone, uPitch; uniform vec2 uAside; out vec4 o; ${skyGlsl}
float fbm(vec2 p) { return skyNoise(p) * .55 + skyNoise(p * 2.13 + 5.) * .28 + skyNoise(p * 4.31 + 9.) * .17; }
void main() {
  vec2 q = (vUv * 2. - 1. - uAside) * uLens; vec3 v = normalize(vec3(q, -1.)); float cp = cos(uPitch), sp = sin(uPitch); v = vec3(v.x, v.y * cp - v.z * sp, v.y * sp + v.z * cp);
  vec3 d = uBasis * v; float lie = v.x / -v.z; vec3 c = skyFull(vec3(d.x, max(d.y, .0), d.z), uSun, uTime);
  // A plane far away, drawing its line across the morning.
  { vec2 a = vec2(lie, v.y / -v.z), s = vec2(.05 - uTime * .0009, .205), e = normalize(vec2(-1., .16)); float l = dot(a - s, -e), w = dot(a - s, vec2(-e.y, e.x)), wide = .0009 + max(l, 0.) * .010; if (l > 0.) c += SUNLIGHT * .62 * exp(-w * w / (wide * wide)) * exp(-l * 3.6) * smoothstep(0., .006, l); c += vec3(1.) * smoothstep(.0021, .0008, length((a - s) * vec2(1., 1.6))); }
  // Two headlands in the haze.
  for (float k = 0.; k < 2.; k++) { float x = lie * (3.2 - k * .8) + k * 7. - uGone * (.00016 + k * .00022), rise = (.030 - .010 * k) * smoothstep(-.12, -.62 + k * .1, lie - .1 * k) * (.55 + .8 * fbm(vec2(x * 2.2, 3. + k))); float y = v.y / -v.z; vec3 hill = mix(vec3(.40, .34, .44), skyClear(normalize(vec3(d.x, .012, d.z)), uSun), .62 - .24 * k); c = mix(c, hill, smoothstep(.0012, -.0012, y - rise) * step(.0005, rise)); }
  if (v.y < 0.) {
    float t = 9.5 / -v.y; vec2 w = vec2(v.x * t + uGone, v.z * t); float far = length(vec2(v.x, v.z)) * t, soft = clamp(1. - far / 2600., .0, 1.);
    vec2 r = mat2(.86, -.5, .5, .86) * w; vec2 g = vec2(0.); { float e = .35 + far * .004; vec2 m = vec2(uTime * .9, uTime * .5); float h0 = fbm(r * vec2(.12, .28) + m * .25) * 3.2 + fbm(r * vec2(.6, 1.3) + m) * .8, hx = fbm((r + vec2(e, 0.)) * vec2(.12, .28) + m * .25) * 3.2 + fbm((r + vec2(e, 0.)) * vec2(.6, 1.3) + m) * .8, hy = fbm((r + vec2(0., e)) * vec2(.12, .28) + m * .25) * 3.2 + fbm((r + vec2(0., e)) * vec2(.6, 1.3) + m) * .8; g = vec2(hx - h0, hy - h0) / e * mix(.17, .10, smoothstep(60., 900., far)); }
    vec3 n = normalize(vec3(-g.x, 1., -g.y)); vec3 rr = reflect(v, n); rr.y = abs(rr.y) + .015; vec3 up = uBasis * rr; float fres = .03 + .97 * pow(clamp(1. - max(dot(n, -v), 0.), 0., 1.), 5.); fres = min(fres, .82);
    vec3 sea = mix(vec3(.020, .085, .115), vec3(.05, .19, .21), smoothstep(400., 20., far)) + vec3(.10, .07, .05) * smoothstep(.5, 1., dot(normalize(d.xz), normalize(uSun.xz))); vec3 mirrored = skyClear(up, uSun); sea = mix(sea, mirrored, fres);
    float glint = pow(max(dot(up, uSun), 0.), 260.); sea += SUNLIGHT * glint * 7.;
    // White edges of small waves.
    sea = mix(sea, vec3(.9, .82, .76), smoothstep(.70, .80, fbm(r * vec2(.10, .34) + uTime * .12)) * smoothstep(900., 60., far) * .30);
    sea = mix(sea, skyClear(normalize(vec3(d.x, .008, d.z)), uSun), 1. - exp(-far / 2400.)); c = mix(sea, c, smoothstep(-.0010, 0., v.y));
    // The grass beside the road goes by in streaks.
    float s = 1.28 / -v.y; vec2 z = vec2(v.x * s + uGone, -v.z * s); float edge = 6.3 + (skyNoise(vec2(z.x * .22, 1.)) - .5) * 1.1 + (skyNoise(vec2(z.x * .9, 4.)) - .5) * .3;
    float in_ = smoothstep(edge + .16, edge - .22, z.y); if (in_ > 0.) { float b = skyNoise(vec2(z.x * .5, z.y * 34.)) * .5 + skyNoise(vec2(z.x * 1.1, z.y * 90.)) * .5, patch_ = skyNoise(z * vec2(.16, .8) + 3.); vec3 grass = mix(vec3(.085, .10, .045), vec3(.42, .30, .11), b * .55 + patch_ * .3); grass += SUNLIGHT * .34 * smoothstep(edge - .8, edge, z.y) * (.5 + .7 * b); grass = mix(grass, vec3(.95, .74, .60), smoothstep(.80, .9, skyNoise(vec2(z.x * .8, z.y * 21. + 7.))) * .34); c = mix(c, grass, in_); }
  }
  // White posts, smeared by their own speed.
  { float lane = 5.1, x = lie * lane + uGone, y = v.y / -v.z * lane, k = abs(fract(x / 16.) - .5) * 16., a = smoothstep(.34, .10, k) * smoothstep(-.36, -.40, y) * step(-1.35, y) * .42; vec3 post = mix(vec3(.85, .78, .72), vec3(.75, .16, .10), smoothstep(-.60, -.62, y) * smoothstep(-.76, -.74, y)); c = mix(c, post, a); }
  o = vec4(c, 1.); }`, { uSun: { value: SUN }, uBasis: { value: new T.Matrix3() }, uLens: { value: new T.Vector2() }, uTime: { value: 0 }, uGone: { value: 0 }, uPitch: { value: 0 }, uAside: { value: new T.Vector2() } })
  }
  set env(t: T.Texture) { for (const m of [this.skin, this.cloth, ...this.metal]) { m.envMap = t; m.needsUpdate = true } }
  /** Turns the car so that the sun stands inside the picture on the left. */
  resize(aspect: number) {
    const c = this.camera, tall = aspect < 0.8; c.aspect = aspect; c.fov = tall ? 31 : aspect > 1.9 ? 19 : FOV; c.updateProjectionMatrix()
    const half = Math.atan(Math.tan((c.fov * Math.PI) / 360) * aspect), aside = half * (tall ? 0.5 : 0.36), s = new T.Vector3(SUN.x, 0, SUN.z).normalize(), up = new T.Vector3(0, 1, 0), r = new T.Vector3().crossVectors(s, up), out = s.clone().multiplyScalar(Math.cos(aside)).addScaledVector(r, Math.sin(aside)), right = new T.Vector3().crossVectors(out, up), m = new T.Matrix4().makeBasis(right, up, out.clone().negate())
    this.car.quaternion.setFromRotationMatrix(m); this.car.updateMatrixWorld(true); this.view.u.uBasis.value.setFromMatrix4(m); this.view.u.uLens.value.set(Math.tan((c.fov * Math.PI) / 360) * aspect, Math.tan((c.fov * Math.PI) / 360)); c.rotation.x = -0.012; this.mirror.visible = aspect > 1.1 && aspect < 2; this.mirror.position.x = -0.86 * Math.tan(half) * 0.9
  }
  /** Where the hand is on the screen (0 to 1 from the lower left) and how many hand widths fit across. */
  where(): { at: [number, number]; wide: number } { this.camera.updateWorldMatrix(true, false); this.camera.matrixWorldInverse.copy(this.camera.matrixWorld).invert(); const p = this.arm.getWorldPosition(new T.Vector3()); const view = this.car.worldToLocal(p.clone()).sub(this.camera.position), dist = Math.abs(view.z), across = 2 * dist * Math.tan((this.camera.fov * Math.PI) / 360) * this.camera.aspect; p.project(this.camera); return { at: [p.x * 0.5 + 0.5, p.y * 0.5 + 0.5], wide: across / WIDTH } }
  pose(time: number) {
    const shake = this.calm ? 0 : 0.0011 + Math.abs(this.up) * 0.012, p = this.arm.position.copy(PALM); p.y += this.up + Math.sin(time * 9.1) * shake * 0.6 + Math.sin(time * 23.7) * shake * 0.3; p.x += this.back + Math.sin(time * 13.3) * shake * 0.4
    const z = SHOULDER.clone().sub(p).normalize(), x = new T.Vector3(0, 1, 0).cross(z).normalize(), y = new T.Vector3().crossVectors(z, x); this.arm.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(x, y, z))
  }
  warm(gl: T.WebGLRenderer) { return Promise.all([this.view.warm(gl), gl.compileAsync(this.scene, this.camera)]) }
  /** `aside` moves the picture to the right, to leave room for the words. */
  drawBack(gl: T.WebGLRenderer, target: T.WebGLRenderTarget, time: number, gone: number, aside = 0, raise = 0) {
    this.pose(time); this.car.updateMatrixWorld(true); const c = this.camera; c.updateProjectionMatrix(); c.projectionMatrix.elements[8] = -aside; c.projectionMatrix.elements[9] = -raise; c.projectionMatrixInverse.copy(c.projectionMatrix).invert(); c.updateMatrixWorld(true); const u = this.view.u; u.uAside.value.set(aside, raise); u.uTime.value = time; u.uGone.value = gone; this.glass.uniforms.uGone.value = gone % 4000; u.uPitch.value = this.camera.rotation.x; this.view.draw(gl, target)
  }
  drawFront(gl: T.WebGLRenderer, target: T.WebGLRenderTarget, time: number) {
    const u = this.uniforms; u.uTime.value = time; u.uTilt.value = this.tilt; u.uLift.value = Math.max(-1, Math.min(1.4, this.up / 0.05)); this.sun.target.getWorldPosition(this.sun.position).addScaledVector(SUN, 2); gl.setRenderTarget(target); gl.clearDepth(); gl.render(this.scene, this.camera)
  }
  dispose() { this.scene.traverse(o => { const m = o as T.Mesh; m.geometry?.dispose(); (m.material as T.Material | undefined)?.dispose?.() }); this.view.dispose(); this.glass.dispose(); this.sun.dispose() }
}
