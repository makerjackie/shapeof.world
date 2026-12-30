import * as T from 'three'
import { type Bee, spriteBase, sprites } from './cluster'
import type { Frame } from './layout'
import { PI, random } from './model'

/** The last shot is a composition study of an airborne cloud. The velocity
 * field gives a few fast passes towards the upper right, not a navigation model. */
function air(mobile: boolean, far: boolean) {
  const rng = random(far ? 561 : 9835), bees: Bee[] = []
  const count = far ? mobile ? 4100 : 7100 : mobile ? 14 : 21
  for (let i = 0; i < count; i++) {
    const t = rng(), a = 2 * PI * rng(), radius = Math.sqrt(rng())
    const core = rng() > .29
    const x = core ? (rng() + rng() + rng() - 1.5) * .662 + .2 : 2.08 * rng() - 1.12
    const r = (core ? radius ** 1.42 : radius) * Math.sqrt(Math.max(.07, 1 - x * x))
    const stray = rng() < .036 ? 1.48 : 1
    const layer = i > count * .994 ? 1 : 0
    const z = r * Math.cos(a)
    const y = r * Math.sin(a) * stray * (.84 + .23 * Math.sin(4.7 * x)) + .50 * x + .083 * Math.cos(x * 6)
    const size = (.72 + .49 * rng()) * (.87 + .36 * z) * (far && rng() < .025 ? 1.51 : 1)
    if (far) {
      bees.push({ x: x * stray, y, z, turn: rng() * 6.28, layer, size, tile: (Math.floor(rng() * 4) * 4) + 3,
        seed: t, shade: .04 + .16 * rng(), rim: 0 })
    } else {
      const wide = (i % 3 ? 1 : -1) * (118 + (i % 3 ? 151 : 91) * rng())
      bees.push({ x: wide, y: -39 - 304 * rng(), z, turn: a, size: size * (.86 + .47 * t), tile: (i % 4) * 4 + 3,
        seed: t, shade: .53 + .46 * rng(), rim: .07, layer })
    }
  }
  return sprites(bees)
}

const vertex = spriteBase + /* glsl */`
uniform vec4 field;
uniform float scale;
varying float blur;
void main() {
  float t = look.y * 123.33 + time * (1.2 + look.y);
  float angle = seat.w;
  vec2 p;
  float streak = 0.;
  #ifdef CLOUD
    vec2 here = seat.xy;
    float a = t + seat.w;
    vec2 wave = vec2(.079 * cos(a) + .023 * sin(a * 2.4), .104 * sin(a) + .045 * cos(t * 3.));
    wave.y += .075 * sin(here.x * 4.6 + time*.64) + .036 * cos(here.x * 7. - time);
    here += wave;
    angle = atan(sin(a) * field.z,cos(a) * field.w);
    float pass = slot.y, fade = 1.;
    if (pass > .5) {
      float progress = fract(time * (.23 + .15 * look.y) + look.y * 179.16);
      here = vec2(progress * 1.91 - .93, .29 + .34 * seat.y + progress * .887);
      fade = smoothstep(0.,.13,min(progress,1.-progress));
      angle = atan(-1.91 * field.z,.887 * field.w);
      streak = .56 + .64 * look.y;
    }
    p = field.xy + here * field.zw;
    float sharp = smoothstep(.89,1.23,look.x);
    float h = max(1.51, scale * look.x) * (1.+.68*pass);
    blur = pass * .026;
    vec2 quad = position.xy * vec2(h * (.78 + .12 * sin(105. * t)),h * (1. + .63*streak));
    p += rotate2(angle) * quad;
    vec2 screen = p/viewSize + .5;
    float clear = smoothstep(.77,.90,screen.y) * (1. - smoothstep(.3,.48,screen.x));
    tint = vec4(vec3(look.z),opacity * fade * (.65 + .35 * sharp) * (1. - clear));
    lift = min(3.45,log2(42./h));
  #else
    vec2 path = vec2(37. * sin(t * .69) + 19. * sin(t * 1.4), 43. * cos(t * .76) + 11. * sin(t * 1.63));
    vec2 dir = vec2(25.5 * cos(t * .69) + 26.6 * cos(t * 1.4),-32.7 * sin(t * .76) + 18. * cos(t * 1.63));
    angle = atan(-dir.x,dir.y);
    p = field.xy + (seat.xy + path + rotate2(angle) * position.xy * vec2(.76 + .21 * sin(97. * t), 1.) * (10. * look.x)) * scale;
    tint = vec4(look.z * vec3(1.,.94,.83),opacity);
    lift = look.w;
  #endif
  place(p,slot.x);
}
`
const fragment = /* glsl */`
uniform sampler2D workers;
varying vec2 coords;
varying vec4 tint;
varying float lift, blur;
void main() {
  #ifdef CLOUD
    vec4 tex = textureLod(workers,coords,lift);
    if (blur > 0.) {
      tex = .56 * tex + .29 * textureLod(workers,coords + vec2(0.,blur),lift)
        + .15 * textureLod(workers,coords - vec2(0.,blur),lift);
    }
    float a = .35 * tex.a + .65 * smoothstep(.106,.613,tex.a);
    gl_FragColor = vec4(vec3(.079,.041,.019) + tex.rgb * tint.rgb,a * tint.a);
  #else
    vec4 tex = texture2D(workers,coords);
    gl_FragColor = vec4(tex.rgb * tint.rgb + vec3(lift,lift*.74,lift*.33), smoothstep(.09,.85,tex.a) * tint.a);
  #endif
}
`

export class Air {
  private uniforms = {
    workers: { value: null as T.Texture | null }, time: { value: 0 }, opacity: { value: 1 },
    field: { value: new T.Vector4() }, scale: { value: 1 }, viewSize: { value: new T.Vector2() },
  }
  readonly mesh: T.Mesh<T.InstancedBufferGeometry,T.ShaderMaterial>
  constructor(workers: T.Texture, mobile: boolean, private far: boolean) {
    this.uniforms.workers.value = workers
    const material = new T.ShaderMaterial({
      uniforms: this.uniforms, vertexShader: vertex, fragmentShader: fragment, transparent: true,
      depthWrite: false, depthTest: false, defines: far ? { CLOUD: 1 } : {},
    })
    this.mesh = new T.Mesh(air(mobile, far), material)
    this.mesh.frustumCulled = false
  }
  set(frame: Frame, time: number, alpha: number, zoom: number) {
    const u = this.uniforms, { width, height, portrait, anchorX, anchorY, mm } = frame
    this.mesh.visible = alpha > .001
    if (!this.mesh.visible) return
    u.viewSize.value.set(width, height)
    u.time.value = time; u.opacity.value = alpha
    if (this.far) {
      const w = Math.min(width * (portrait ? .398 : .315), height * .544)
      const aspect = portrait ? .82 : .4
      u.field.value.set(width * (portrait ? .005 : frame.low ? .078 : .038), height * (portrait ? -.004 : .023), w * zoom, w * aspect * zoom)
      u.scale.value = (portrait ? 2.22 : Math.max(2.18, height * .00458)) * zoom
    } else {
      u.field.value.set(anchorX - width / 2,height / 2 - anchorY + (zoom - 1) * mm * 155,0,0)
      u.scale.value = mm * zoom
    }
  }
  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose() }
}
