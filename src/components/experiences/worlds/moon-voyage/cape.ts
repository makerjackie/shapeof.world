/** Morning light over the Atlantic. Sky and water share the same view ray, even when
 * looking almost vertically up from a camera at the launch platform. */
import * as T from 'three'
import { cloud3 } from './fire'
import { lookGlsl, lookUniforms, setLook } from './planets'
import { Fill, over } from './stage'
import { vec } from './math'

const cumulus = /* glsl */`
float density(vec3 p) {
  float shape = puff(p * vec3(.59,.88,.59) + 21.);
  float w = puff(p * 2.05) * .48 + puff(p * 4.33) * .24 + puff(p * 9.7) * .16 + puff(p * 21.1) * .12;
  return clamp(4.2 * (shape * .67 + w * .58 - .692 - abs(p.y - 1.62) * .31), 0., 1.);
}
`

const clearSky = /* glsl */`
float n(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f*f*(3. - 2.*f);
  return textureLod(uGrain, (i + f + .5) / 256., 0.).r;
}
float fbm(vec2 p) {
  mat2 turn = mat2(1.62, 1.21, -1.21, 1.62);
  float s = .51 * n(p); p = turn * p + 19.;
  s += .26 * n(p); p = turn * p;
  s += .145 * n(p); return s + .085 * n(turn * p);
}
vec3 sky(vec3 d, vec3 haze, float s) {
  float y = max(d.y, .01);
  vec3 air = mix(haze, vec3(.014,.097,.24), 1. - exp(-6.8 * y));
  air = mix(air, vec3(.004,.033,.093), smoothstep(.22, .93, y) * .88);
  air += vec3(1.,.83,.59) * (.095 * pow(s, 6.) + .34 * pow(s, 62.) + 1.5 * pow(s, 600.));
  vec2 cirrus = d.xz / (y + .04) * vec2(1.35,3.2) + vec2(uTime * .014, 2.61);
  float film = smoothstep(.41,.88,fbm(cirrus + fbm(cirrus * .44) * 1.8)) * .072;
  air += vec3(.49,.57,.61) * film * smoothstep(.008,.14,y);
  return air + vec3(83.,74.,55.) * smoothstep(.99993, .99999, s);
}
`

const cape = /* glsl */`
precision highp float;
varying vec2 vUv;
${lookGlsl}
uniform vec3 uSun, uEye;
uniform sampler2D uGrain;
uniform float uTime, uFire;
${clearSky}
vec3 water(vec2 p, vec3 d) {
  float glare = max(dot(reflect(d, vec3(0.,1.,0.)), uSun), 0.);
  float chop = fbm(p * vec2(.21, .75) + uTime * .22);
  return vec3(.045, .125, .15) * (.5 + chop) + vec3(2., 1.55, .96) * pow(glare,.82 * 64.) * (chop * chop + .1);
}
vec3 ground(vec3 d, vec3 haze) {
  float dist = (uEye.y + 14.62) / max(.00001, -d.y);
  vec2 p = uEye.xz + d.xz * dist;
  float r = length(p), rough = fbm(p * .038);
  vec2 direction = normalize(-uSun.xz);
  float detail = 1.-smoothstep(490.,1270.,dist);
  float twig = n(p*.85);
  float scrub = rough*.7+fbm(p*.13)*.3;
  float pond = fbm(p * .00192) + .145 * scrub + .35 * smoothstep(900., 2300., p.y);
  vec3 grass = mix(vec3(.018,.032,.012), vec3(.118,.127,.052), smoothstep(.18,.86,scrub));
  grass *= 1. + detail*(.27*(twig-.5)+.061*cos(p.y*.93));
  float shore = smoothstep(.524,.563,pond)*smoothstep(241.,338.,r);
  vec3 color = mix(grass, water(p,d), shore);
  color += vec3(.056,.042,.024)*shore*(1.-shore);
  // The octagonal concrete apron and its darker, gravelled perimeter path.
  vec2 q = abs(p-vec2(6.,0.));
  float yard = max(max(q.x-94.,q.y-90.),(q.x+q.y-157.)*.707);
  float apron = 1.-smoothstep(-.4,.21,yard);
  float ditch = abs(r - 221.) - 2.;
  float road = min(abs(r-236.)-4.5, max(min(abs(p.y-39.),abs(p.x-66.))-4.,r-237.));
  road = min(road,max(abs(p.y-37.)-14.,-p.x));
  road = min(road,max(abs(p.x+38.)-3.2,max(p.y+55.,-p.y-185.)));
  road = min(road,max(abs(p.y+167.)-2.7,max(p.x+35.,-p.x-165.)));
  road = min(road,max(abs(p.y-115.)-3.5,max(p.x+14.,-p.x-133.)));
  road = min(road,max(abs(p.x+130.)-3.5,abs(p.y-74.)-53.));
  color *= .53+.47*smoothstep(-1.,1.4,ditch);
  color *= .55+.45*smoothstep(3.,11.,yard);
  color = mix(color,vec3(.083,.078,.066)*(.61+scrub),1.-smoothstep(.18,1.4,road));
  color = mix(color,vec3(.19,.177,.152)*(.63+rough*.64),1.-smoothstep(-.44,.46,road));
  color *= 1.-.31*detail*(1.-smoothstep(.06,.49,abs(road+1.36)));
  color += vec3(.12,.13,.105)*detail*(1.-smoothstep(.16,.55,abs(road+.36)));
  // Each slab has its own weathering. Avoid repeating a high-frequency grid
  // in the distance by filtering the seams by projected texel size.
  vec2 tile = p*vec2(.125,.16);
  vec2 seam = abs(fract(tile)-.5);
  float join = smoothstep(.476,.5,max(seam.x,seam.y))*detail;
  float pools = smoothstep(.48,.79,fbm(p*.17));
  vec3 slab = vec3(.276,.262,.223)*(.49+.24*rough+.35*n(floor(tile)*.87)+.12*twig-.23*join);
  slab *= 1.-.19*pools;
  float trench = max(abs(p.x)-8.7,abs(p.y)-78.);
  float tire = abs(abs(p.x-2.)-15.);
  float path = max(abs(p.y)-90.,tire);
  slab *= 1.-.39*(1.-smoothstep(1.2,1.72,path))*(.37+rough);
  slab *= 1.-.46*(1.-smoothstep(.22,.41,abs(yard+5.)));
  slab *= mix(.044,1.,smoothstep(-.23,.46,trench))*(.32+.68*smoothstep(18.,36.,r));
  slab += vec3(.25,.23,.185)*detail*(1.-smoothstep(.08,.29,abs(trench-5.)));
  color = mix(color,slab,apron);
  // Contact at the pad base and the long shadows from the legs and mast.
  float t = clamp(dot(p-vec2(18.3,0.),direction),0.,164.);
  vec2 b = p-vec2(18.3,0.)-direction*t;
  float shadow = length(b);
  float lattice = .45+.55*smoothstep(.22,.28,abs(fract((t+shadow*1.1)*.149)-.5));
  color *= 1.-.74*lattice*(1.-smoothstep(6.,10.,shadow));
  color *= .61+.39*smoothstep(0.,9.,max(abs(p.x-12.)-30.,abs(p.y-3.)-21.));
  color += vec3(1.,.41,.11) * uFire * exp(-r * .024) * .32;
  return mix(color, haze, 1. - exp(-dist * .00038));
}
void main() {
  vec3 d = rayAt(vUv);
  float s = max(0., dot(d,uSun));
  vec3 haze = mix(vec3(.316,.475,.63), vec3(.83,.686,.497), pow(s, 4.));
  vec3 c = d.y > 0. ? sky(d,haze,s) : ground(d,haze);
  gl_FragColor = vec4(c,1.);
}`

export class Cape {
  private look = lookUniforms()
  private sky: Fill
  private layer: LowClouds
  // Tower side is west. The vapour pass and the free-flight atmosphere
  // both expect an east/up/south basis, expressed in kilometres.
  private frame = new T.Matrix3().set(-1,0,0, 0,1,0, 0,0,-1)
  constructor(sun: T.Vector3, noise: T.Texture, light: boolean) {
    this.layer = new LowClouds(noise, light)
    this.sky = new Fill(cape, {
      ...this.look, uSun: { value: sun }, uGrain: { value: noise }, uEye: { value: vec() },
      uTime: { value: 0 }, uFire: { value: 0 },
    })
  }
  draw(gl: T.WebGLRenderer, camera: T.PerspectiveCamera, shift: T.Vector2, time: number, power: number) {
    setLook(this.look, camera, shift)
    const u = this.sky.material.uniforms
    u.uTime.value = time; u.uFire.value = power; u.uEye.value.copy(camera.position)
    this.sky.draw(gl)
    this.layer.draw(gl, camera, shift, this.frame, u.uSun.value, windAt(time-16,.01455))
  }
  dispose() { this.sky.dispose(); this.layer.dispose() }
}

/** A single slab of advecting cumulus on both sides of the camera cut at T+15.
 * The final two parameters are horizontal displacement from the pad in km. */
export function windAt(t: number, height: number, east = 0, south = 0) {
  return vec(.279+east+.006*(t-15),height,.124+south+.003*(t-15))
}

/** Nearby air that a global cloud map cannot resolve. Sample the same low cumulus
 * layer from below, within it, then from above, in an east/up/south frame (km). */
export class LowClouds {
  private look = lookUniforms()
  private layer: Fill
  private reduced = new T.WebGLRenderTarget(1, 1, {
    depthBuffer: false, type: T.HalfFloatType, minFilter: T.LinearFilter, magFilter: T.LinearFilter,
  })
  private step = new T.Vector2()
  private composite = new Fill(/* glsl */`
uniform sampler2D uAir;
uniform vec2 uStep;
varying vec2 vUv;
void main() {
  vec2 a = uStep * vec2(1., 1.), b = uStep * vec2(-1., 1.);
  gl_FragColor = texture2D(uAir, vUv) * .28 +
    (texture2D(uAir, vUv + a) + texture2D(uAir, vUv - a) +
     texture2D(uAir, vUv + b) + texture2D(uAir, vUv - b)) * .18;
}`, { uAir: { value: this.reduced.texture }, uStep: { value: this.step } }, over)
  constructor(noise: T.Texture, light: boolean) {
    // Cloud edges are soft. Use the saved pixels for finer sampling along the
    // view ray, leaving the vehicle, Earth and horizon at full resolution.
    const steps = light ? 14 : 24
    this.layer = new Fill(/* glsl */`
precision highp float;
varying vec2 vUv;
${lookGlsl}
${cloud3}
${cumulus}
uniform vec3 uSun, uEye;
uniform float uTime, uBridge;
${clearSky}
void main() {
  vec3 d = rayAt(vUv);
  float vertical = abs(d.y) > 1e-6 ? d.y : 1e-6;
  vec2 hits = (vec2(1., 2.4) - uEye.y) / vertical;
  float a = max(min(hits.x, hits.y), 0.), b = min(max(hits.x, hits.y), 120.);
  if (a >= b) { gl_FragColor = vec4(0.); return; }
  float stride = min((b-a) / float(${steps}), .89);
  // Stagger the samples across neighbouring pixels. Fixed depths leave bright
  // horizontal slices when the camera flies through the top of a cloud.
  float jitter = textureLod(uGrain, gl_FragCoord.xy / 256., 0.).r;
  vec3 sum = vec3(0.);
  float clear = 1.;
  for (int i = 0; i < ${steps}; ++i) {
    float phase = fract(jitter + float(i) * .618034);
    float r = a + (float(i) + phase) * stride;
    vec3 p = uEye + d * r;
    float f = density(p); if (f < .015) continue;
    float lit = clamp(.55 + (f - density(p + .175 * uSun)) * 1.36, 0., 1.);
    float opacity = (1. - exp(-f * stride * 3.35)) * (1. - smoothstep(25., 116., r));
    vec3 c = mix(vec3(.14,.209,.29), vec3(1.24,1.22,1.18), lit * lit * smoothstep(.95,1.88,p.y));
    c = mix(c, vec3(.28,.39,.57), 1. - exp(-r * .014));
    sum += c * clear * opacity;
    clear *= 1. - opacity;
    if (clear < .04) break;
  }
  float opacity = mix(.36,1.,smoothstep(.12,1.32,uEye.y))*(1.-smoothstep(15.,40.,uEye.y));
  vec4 layer = vec4(sum, 1. - clear) * opacity;
  // At first the lens is still in the launch-site atmosphere. Fade its haze
  // and high cirrus into the orbital scattering calculation as the camera rises.
  if (uBridge > .001 && d.y > .01) {
    float s = max(0.,dot(d,uSun));
    vec3 haze = mix(vec3(.316,.475,.63),vec3(.83,.686,.497),pow(s,4.));
    vec3 sameSky = sky(vec3(-d.x,d.y,-d.z),haze,s);
    layer += vec4(sameSky,1.)*(1.-layer.a)*uBridge*smoothstep(.01,.13,d.y);
  }
  gl_FragColor = layer;
}`, { ...this.look, uTime: { value: 0 }, uBridge: { value: 0 }, uSun: { value: vec() }, uEye: { value: vec() }, uGrain: { value: noise } })
  }
  draw(gl: T.WebGLRenderer, camera: T.PerspectiveCamera, shift: T.Vector2, frame: T.Matrix3, sun: T.Vector3, offset: T.Vector3, bridge = 0, time = 0) {
    if (offset.y >= 40) return
    const u = this.layer.material.uniforms
    u.uTime.value = time
    u.uBridge.value = bridge
    setLook(this.look, camera, shift)
    for (const v of [u.uRight, u.uOver, u.uAhead]) v.value.applyMatrix3(frame)
    u.uSun.value.copy(sun).applyMatrix3(frame)
    u.uEye.value.copy(camera.position).applyMatrix3(frame).multiplyScalar(0.001).add(offset)
    const target = gl.getRenderTarget()
    this.resize(target?.width ?? gl.domElement.width, target?.height ?? gl.domElement.height)
    gl.setRenderTarget(this.reduced)
    this.layer.draw(gl)
    gl.setRenderTarget(target)
    this.composite.draw(gl)
  }
  private resize(width: number, height: number) {
    const w = Math.ceil(width * .43), h = Math.ceil(height * .43)
    this.reduced.setSize(w, h)
    this.step.set(1.12 / w, 1.12 / h)
  }
  prepare(gl: T.WebGLRenderer, target: T.WebGLRenderTarget) {
    this.layer.compile(gl)
    this.composite.compile(gl)
    this.resize(target.width, target.height)
    gl.initRenderTarget(this.reduced)
  }
  dispose() { this.layer.dispose(); this.composite.dispose(); this.reduced.dispose() }
}
