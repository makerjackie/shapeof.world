import * as T from 'three'
import { darkness, lightAt, sunAt } from './day'
import { bound, lerp, smooth } from './model'
import type { P } from './plan'
import { clockwork } from './windows'

const dome = `
varying vec3 vDirection;
uniform vec3 uZenith, uLow, uGround, uSun, uSunColour, uMoon;
uniform float uGlow, uPower, uNight, uRain, uSeconds;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + vec2(1.)), f.x), f.y);
}
float cloud(vec2 p) {
  float v = 0., a = .5;
  for (int i = 0; i < 5; i++) { v += a * noise(p); p = p * 2.03 + 17.3; a *= .5; }
  return v;
}
void main() {
  vec3 d = normalize(vDirection);
  float h = max(d.y, 0.);
  vec3 low = mix(uLow, vec3(.36, .41, .46) * (1. - .86 * uNight), uRain * .84);
  vec3 zenith = mix(uZenith, vec3(.20, .25, .31) * (1. - .86 * uNight), uRain * .88);
  vec3 c = mix(low, zenith, 1. - pow(1. - h, 2.7));
  float s = max(dot(d, uSun), 0.), clear = 1. - uRain;
  float flat_ = pow(1. - h, 4.);
  c += uSunColour * uGlow * clear * (.34 * pow(s, 5.) * flat_ + .5 * pow(s, 60.));
  c += uSunColour * clear * smoothstep(.99955, .99975, s) * min(uPower, 1.) * 9.;
  if (d.y > .015) {
    vec2 at = d.xz / (d.y + .16);
    float fine = cloud(at * 1.15 + vec2(uSeconds * .006, 0.));
    float cover = smoothstep(mix(.52, .30, uRain), mix(.80, .66, uRain), fine) * smoothstep(.015, .16, d.y);
    vec3 lit = mix(mix(uLow, vec3(1.), .45 * (1. - uNight)) + uSunColour * uGlow * .25 * pow(s, 3.), low * .86, uRain * .8);
    c = mix(c, lit, cover * mix(.62, .72, uRain) * (1. - uNight * .55));
    vec2 q = at * 90., cell = floor(q);
    float star = step(.985, hash(cell)) * (1. - smoothstep(.0, .42, length(fract(q) - .5)));
    c += vec3(.75, .82, 1.) * star * uNight * clear * (1. - cover) * smoothstep(.05, .35, d.y) * .8;
    float m = dot(d, uMoon);
    c += vec3(.9, .94, 1.) * uNight * clear * (smoothstep(.99965, .9998, m) * 1.5 + .05 * pow(max(m, 0.), 90.));
  }
#ifdef FLOOR
  c = mix(c, uGround, smoothstep(.0, .14, -d.y));
#endif
  gl_FragColor = vec4(c, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`

const moonAt = new T.Vector3(-.46, .74, .5).normalize()
/** What the shadow map has to cover: a centre and a radius in metres. */
export type Reach = { at: P; radius: number }

/** Real daylight. The sky is the fill light as well as the backdrop, so a pink
 * dawn is pink on the walls too. */
export function daylight(gl: T.WebGLRenderer, scene: T.Scene, small: boolean) {
  gl.toneMapping = T.NeutralToneMapping
  gl.shadowMap.enabled = true
  gl.shadowMap.type = T.PCFShadowMap
  gl.shadowMap.autoUpdate = false
  const u = {
    uZenith: { value: new T.Color() }, uLow: { value: new T.Color() }, uGround: { value: new T.Color() },
    uSun: { value: new T.Vector3(1, .1, .4) }, uSunColour: { value: new T.Color() }, uMoon: { value: moonAt },
    uGlow: { value: 0 }, uPower: { value: 0 }, uNight: { value: 0 }, uRain: { value: 0 }, uSeconds: { value: 0 },
  }
  // Only the reflections need a floor. What the eye sees under the horizon is the same haze the streets fade into.
  const paint = (defines = {}) => new T.ShaderMaterial({
    side: T.BackSide, depthWrite: false, uniforms: u, fragmentShader: dome, defines,
    vertexShader: `varying vec3 vDirection;
void main() { vDirection = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
  })
  const ball = new T.SphereGeometry(1, 48, 32)
  const seen = paint(), mirrored = paint({ FLOOR: 1 })
  const sky = new T.Mesh(ball, seen)
  sky.scale.setScalar(1500)
  sky.frustumCulled = false
  sky.renderOrder = -200
  sky.raycast = () => {}
  scene.add(sky)
  // A second copy of the sky feeds the reflections.
  const room = new T.Scene(), copy = new T.Mesh(ball, mirrored)
  copy.scale.setScalar(50)
  room.add(copy)
  const filter = new T.PMREMGenerator(gl)
  let env: T.WebGLRenderTarget | undefined
  const sun = new T.DirectionalLight(0xffffff, 2), bounce = new T.HemisphereLight(0xffffff, 0x8a8070, .3)
  const map = small ? 1536 : 3072
  sun.castShadow = true
  sun.shadow.mapSize.set(map, map)
  sun.shadow.bias = -.0004
  // Two lamps for the home and the garage. They stay in the scene at zero strength,
  // because taking a light away would compile every material again.
  const lamp = new T.PointLight(0xffc27c, 0, 7, 1.6), warm = new T.PointLight(0xffc389, 0, 7, 1.5)
  scene.add(sun, sun.target, bounce, lamp, warm)
  const fog = new T.Fog(0xffffff, 200, 1200)
  scene.fog = fog
  const direction = new T.Vector3(), c = new T.Color(), grey = new T.Color(0x9aa6b0)
  let envKey = '', envAt = -1, shadowKey = '', shadowAt = -1

  return {
    lamp, warm, sun,
    /** Where shadows on the ground fall, for figures too small for the shadow map. */
    direction,
    update(hour: number, rain: number, seconds: number, eye: T.Vector3, reach: Reach, inside: boolean, moved: boolean) {
      const l = lightAt(hour), night = darkness(hour), wet = bound(rain / 120)
      const h = (hour % 24 + 24) % 24
      clockwork.hour.value = h
      clockwork.dark.value = Math.max(night, wet * .35)
      clockwork.seconds.value = seconds
      const dawn = smooth(h, 4.4, 5.6) * (1 - smooth(h, 7.4, 9.6)), dusk = smooth(h, 16.8, 18.2) * (1 - smooth(h, 19, 20.4))
      clockwork.haze.value = Math.min(.88, .36 + .46 * dawn + .2 * dusk + .16 * night + .2 * wet)
      u.uZenith.value.setRGB(...l.zenith)
      u.uLow.value.setRGB(...l.low)
      u.uGround.value.setRGB(...l.ground)
      u.uSunColour.value.setRGB(...l.sun)
      u.uSun.value.set(...sunAt(h))
      u.uGlow.value = l.glow; u.uPower.value = h > 5.7 && h < 19 ? l.power : 0
      u.uNight.value = night; u.uRain.value = wet; u.uSeconds.value = seconds
      sky.position.copy(eye)
      gl.toneMappingExposure = l.exposure
      const day = h > 5.7 && h < 19.05
      direction.set(...sunAt(h))
      if (!day) direction.copy(moonAt)
      else direction.y = Math.max(direction.y, .085)
      direction.normalize()
      sun.color.setRGB(...l.sun)
      sun.intensity = l.power * .86 * (1 - wet * .86)
      bounce.color.copy(u.uLow.value); bounce.groundColor.copy(u.uGround.value)
      bounce.intensity = lerp(.52, .5, night) * l.sky * (inside ? 1.25 : 1)
      scene.environmentIntensity = l.sky * lerp(.86, 1.05, night)
      fog.color.copy(u.uLow.value).lerp(grey.setRGB(.36, .41, .46).multiplyScalar(1 - .86 * night), wet * .84)
      const thick = lerp(1, .52, wet)
      // By day the fog begins behind the compound, however far back an upright screen has to stand.
      const off = Math.hypot(eye.x - reach.at[0], eye.y - reach.at[1], eye.z - reach.at[2]), clear = Math.max(210, off + 45)
      fog.near = lerp(clear, 130, night) * thick; fog.far = lerp(1150, 720, night) * thick
      // Reflections: a fresh cube at most twice a second while the light is changing.
      const key = [Math.round(h * 7), Math.round(wet * 5)].join()
      if (key !== envKey && (seconds - envAt > .45 || seconds < envAt || !env)) {
        envKey = key; envAt = seconds
        const stars = u.uNight.value, disc = u.uPower.value
        u.uPower.value = 0
        const next = filter.fromScene(room, 0, .1, 100, { size: 64 })
        u.uPower.value = disc; u.uNight.value = stars
        env?.dispose()
        env = next
        scene.environment = env.texture
      }
      const angle = Math.round(Math.atan2(direction.x, direction.z) * 90) + ':' + Math.round(direction.y * 90)
      const place = reach.at.map(v => Math.round(v * 4 / Math.max(1, reach.radius * .1))).join() + ':' + Math.round(reach.radius * 2)
      const stamp = angle + '|' + place
      if (stamp !== shadowKey || moved) {
        if (seconds - shadowAt > (small ? .1 : .06) || seconds < shadowAt || !shadowKey) {
          shadowKey = stamp; shadowAt = seconds
          const r = reach.radius, cam = sun.shadow.camera
          sun.target.position.fromArray(reach.at)
          sun.position.copy(sun.target.position).addScaledVector(direction, r * 2.4 + 60)
          sun.target.updateMatrixWorld()
          cam.left = cam.bottom = -r; cam.right = cam.top = r
          cam.near = 1; cam.far = r * 5 + 120
          cam.updateProjectionMatrix()
          sun.shadow.normalBias = bound(r / map * 1.7, .004, .16)
          sun.shadow.radius = small ? 1.6 : lerp(3.2, 2.1, smooth(r, 12, 90))
          gl.shadowMap.needsUpdate = true
        }
      }
      c.copy(sun.color)
    },
    dispose() {
      env?.dispose(); filter.dispose(); sun.shadow.dispose(); seen.dispose(); mirrored.dispose(); ball.dispose()
    },
  }
}
