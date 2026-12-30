import * as T from 'three'
import { GROUP_MM, type Frame } from './layout'
import { clamp, mix, PI, random, smooth } from './model'

/** Surface in mm. Give the edge larger shoulders where the bees climb over
 * the limb, then let the lower half hang from the shoulder like a beard. */
const radii = [104, 126, 137, 142, 141, 134, 125, 116, 106, 94, 82, 68, 53, 36, 0]
export function radius(t: number) {
  const k = clamp(t) * (radii.length - 1), i = Math.min(Math.floor(k), radii.length - 2)
  return i === radii.length - 2 ? radii[i] * Math.sqrt(1 - (k - i)) : mix(radii[i], radii[i + 1], k - i)
}
const centre = (t: number) => 10 * Math.sin(4.7 * t - .36) - 3.2 * t + 6 * Math.sin(t * 11.7)
function lump(t: number, a: number) {
  return 6 * Math.sin(7 * a + t * 3.7) + 3.6 * Math.sin(18 * t + 4 * a + .9) +
    3.5 * Math.cos(16.3 * a - 27 * t) + 2.3 * Math.sin(48 * t + a * 26) + 1.7 * Math.cos(93 * t + a * 17)
}

export type Bee = {
  x: number; y: number; z: number; turn: number; size: number; tile: number
  seed: number; shade: number; rim: number; layer: number
}

/** Only the visible mantle needs geometry. Lower layers are offset, shuffled
 * and subdued, so opening the surface reveals more workers instead of a hole. */
export function mantle(mobile: boolean) {
  const rng = random(734290), bees: Bee[] = []
  const gap = mobile ? 1.085 : 1
  for (let layer = 0; layer < 3; layer++) {
    const stride = (layer === 0 ? 9.65 : 10.6) * gap
    const inset = [0, 6, 11][layer]
    let arc = 0
    for (let down = 2 + inset; down < GROUP_MM - inset; down += stride) {
      const t = down / GROUP_MM, r = radius(t) - inset
      if (r < 1) break
      const count = Math.ceil(2.6 * r / ((layer === 0 ? 5.56 : 5.3) * gap))
      arc += rng()
      for (let k = 0; k < count; k++) {
        const u = (k + (arc % 1) + .47 * (rng() - .5)) / count
        const a = (u - .5) * PI * 1.068
        const wave = 4.4 * Math.sin(a * 8 + t * 7) + 2.9 * Math.sin(a * 17 - t * 20)
        const f = clamp((down + wave + (rng() - .5) * 9) / GROUP_MM)
        const noise = lump(f, a)
        const R = radius(f) - inset + noise * (.5 + .5 * Math.sin(PI * f)) + 5.5 * (rng() - .5)
        const nx = Math.sin(a), nz = Math.cos(a)
        const x = centre(f) + nx * R, y = -f * GROUP_MM - .023 * x
        const z = nz * R * .66 + noise + (rng() - .5) * 8 - layer * 8
        const slope = rng() + .66 * Math.abs(nx)
        const aspect = slope < .7 ? 0 : slope < 1.4 ? (a + (rng() - .5) * .52 < 0 ? 1 : 2) : 3
        const facing = (rng() < .14 ? (rng() - .5) * PI * 2 : (rng() - .5) * 1.05) +
          .33 * Math.sin(9.5 * a + 21 * f) + layer * .73 * Math.sin(4 * a + f * 6)
        const light = clamp(.38 - nx * .65 - f * .28 + .08 * Math.cos(7 * f + a), 0, 1.15)
        const lit = .43 + .65 * light + .09 * Math.cos(a * 8 + t * 17) + noise * .007
        const rim = smooth((Math.abs(nx) - .78) * 4.8) * (nx < 0 ? 1 : .18)
        const shade = lit * (.70 + rng() * .61) * (.77 + .23 * smooth((down + 10) / 57)) * [1, .58, .31][layer]
        const tile = 4 * aspect + (rng() < .56 ? 0 : rng() < .83 ? 1 : 2)
        bees.push({ x, y, z, layer, shade, turn: facing, size: (.92 + rng() * .24) * gap, seed: rng(), tile, rim })
      }
    }
  }
  // A broken crest spreads onto the front of the bark; there is no flat seam.
  for (let i = 0; i < (mobile ? 388 : 524); i++) {
    const x = (rng() - .5) * 303
    const hump = 22 + 12 * Math.cos(.028 * x) + 9 * Math.sin(.046 * x + .4) + 5 * Math.cos(x * .115)
    const y = -18 + .023 * x + Math.max(13, hump + 22 * rng()) * Math.sqrt(rng())
    bees.push({ x, y, z: 28 + rng() * 39, turn: (rng() - .5) * 3, size: .93 + rng() * .21,
      layer: 0, tile: 4 * Math.floor(rng() * 3) + Math.floor(rng() * 2.06), seed: rng(),
      shade: .48 + .41 * rng() - x * .0019, rim: smooth((y - 15) / 22) })
  }
  return bees.sort((a, b) => b.layer - a.layer || a.z - b.z)
}

export function sprites(bees: Bee[]) {
  const geo = new T.InstancedBufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute([-1,-1,0, 1,-1,0, 1,1,0, -1,1,0],3))
  geo.setIndex([0,1,2,0,2,3])
  const a = [], b = [], c = []
  for (const item of bees) {
    a.push(item.x, item.y, item.z, item.turn)
    b.push(item.size, item.seed, item.shade, item.rim)
    c.push(item.tile, item.layer)
  }
  geo.setAttribute('seat', new T.InstancedBufferAttribute(new Float32Array(a),4))
  geo.setAttribute('look', new T.InstancedBufferAttribute(new Float32Array(b),4))
  geo.setAttribute('slot', new T.InstancedBufferAttribute(new Float32Array(c),2))
  geo.instanceCount = bees.length
  return geo
}

export const spriteBase = /* glsl */`
attribute vec4 seat, look;
attribute vec2 slot;
uniform vec2 viewSize;
uniform float time, opacity;
varying vec2 coords;
varying vec4 tint;
varying float lift;
mat2 rotate2(float a) { float c=cos(a),s=sin(a);return mat2(c,s,-s,c); }
void place(vec2 p, float tile) {
  vec2 cell = vec2(mod(tile,4.),floor(tile*.25));
  coords = (cell + .5 + position.xy * vec2(.49,-.49)) * .25;
  gl_Position = vec4(2. * p / viewSize,0.,1.);
}
`

const clusterVertex = spriteBase + /* glsl */`
uniform vec4 focus, hand;
uniform float stir, launch;
void main() {
  vec2 p=seat.xy;
  float age = look.y * 912.321;
  float down = -p.y / 385.;
  float wave = sin(time * 1.46 + p.x * .009 + down * 2.);
  p *= 1. + vec2(.006,.0024) * wave * smoothstep(0.,.24,down);
  float beat = sin(time * (.6 + 1.2 * look.y) + age);
  float awake = smoothstep(.94,1., sin(age + time * .92));
  p += vec2(.38 * beat, .20 * cos(age + time * 2.1)) + awake * vec2(sin(age + time * 3.1),2.9 * beat);
  float turn = seat.w + beat * .028 + .18 * awake * sin(age * 2. + time * 4.);
  // Returning scouts pipe. The mantle loosens before any worker takes off.
  float restless = stir * (.33 + .67 * smoothstep(-.83,.86,sin(age+2.12*time)));
  p += restless * vec2(3.86*sin(time*6.+age),4.47*sin(5.3*time+age));
  p *= 1. + vec2(.067,.025)*stir*smoothstep(.01,.44,down);
  turn += restless * .39 * cos(5.6*time+age);
  vec2 delta = p - hand.xy;
  float d = length(delta / vec2(1.,1.20));
  float distanceToHand = d / hand.w;
  float touch = hand.z * (1. - smoothstep(.22, 1., distanceToHand));
  float separation = touch * (1.-step(.5,slot.y));
  float side = sign(delta.x);
  p += separation * vec2(side * hand.w * .664, .28 * delta.y);
  turn += side * separation * .71;
  float inside = step(.5,slot.y);
  // The inner workers stay in place. Light only reaches them from the
  // left shoulder of the opening; the opposite side remains in occlusion.
  float penumbra = smoothstep(-.7,.5,delta.x / hand.w);
  float lit = look.z * (1. - touch * inside * (.17 + .38 * penumbra)) * (1. - .16 * separation);
  // A narrow shaft reaches the next row only after the outer feet separate.
  float gap = inside * touch * (1. - smoothstep(.19,.60,distanceToHand));
  lit += gap * (.21 - .105 * penumbra) * (.6 + .56 * look.y);
  float edge = separation * (.76 - .48 * penumbra) * (.6 + .4 * look.y);
  vec3 pigment = mix(vec3(.76,.72,.74),vec3(1.10,1.02,.93),look.y);
  float glint = .28 * pow(max(0.,sin(time * 2.38 + age)),48.) * awake;
  pigment += restless * vec3(.228,.124,.015);
  pigment += stir * vec3(.124,.046,.003);
  tint = vec4(pigment * lit, opacity);
  lift = (look.w * (.88 + .87 * look.y) + glint + edge) * (slot.y < .5 ? 1. : .2) + .098 * gap * look.y;
  float tile = slot.x;
  if(restless>.929 && slot.y<.5)tile=floor(slot.x*.25)*4.+3.;
  float scale = 10. * look.x;
  if (launch > .0) {
    float margin = clamp(abs(p.x/145.)+pow(max(0.,down),2.)*.84,0.,1.);
    float release = .09 + (1.-margin)*.305 + .13*slot.y + .16*look.y;
    float t = clamp((launch-release)*2.87,0.,1.);
    float beat = age + 9.*t;
    float dir = mix(4.17*cos(age*4.),-.966+.89*sin(age*6.6),smoothstep(.04,.94,t));
    float dist = 775.*t*t*(.59+.78*look.y);
    p += dist*vec2(-sin(dir),cos(dir)) + t*vec2(63.*sin(beat),62.*cos(beat));
    turn = mix(turn,dir,smoothstep(.0,.28,t));
    if (t>.041) tile = floor(slot.x*.25)*4.+3.;
    tint.rgb = mix(tint.rgb,vec3(1.,.88,.684)*(.58+.63*look.y),smoothstep(0.,.25,t));
    tint.a *= 1.-smoothstep(.64,1.,t);
    vec2 frame = (focus.xy+p*focus.z)/viewSize+.5;
    float title = viewSize.x < viewSize.y*.9
      ? smoothstep(.715,.793,frame.y)
      : (1.-smoothstep(.392,.503,frame.x))*smoothstep(.26,.47,frame.y);
    tint.a *= 1.-title*smoothstep(.014,.157,t);
    scale *= 1.+t*(.67+1.91*cos(age*33.));
  }
  p += rotate2(turn)*position.xy * max(.96,scale);
  p = focus.xy+p*focus.z;
  place(p,tile);
}
`
const clusterFragment = /* glsl */`
uniform sampler2D workers;
varying vec2 coords;
varying vec4 tint;
varying float lift;
void main() {
  vec4 tex = texture2D(workers, coords);
  float opacity = smoothstep(.095,.81,tex.a);
  vec3 c = tex.rgb * tint.rgb * (.88 + .32 * tex.r);
  c += lift * (.09 + tex.r * tex.r * .87) * vec3(1.,.69,.31);
  gl_FragColor = vec4(c, opacity * tint.a);
}
`

// The dark interior is wholly occluded except through gaps between feet.
// Keep it a little inside the mantle so the outer silhouette is all workers.
function core() {
  const vertices: number[] = [], indices: number[] = []
  for (let i = 0; i <= 96; i++) {
    const t = i / 96 * .967
    for (const sign of [-1, 1]) {
      const a = sign * PI * .5
      const x = centre(t) + sign * (radius(t) - 12 + lump(t,a) * .56)
      vertices.push(x, -t * GROUP_MM - .023 * x, 0)
    }
    const j = i * 2
    if (i) indices.push(j-2,j-1,j,j,j-1,j+1)
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  geo.setIndex(indices)
  return geo
}

export class Cluster {
  private data: T.InstancedBufferGeometry
  private uniforms = {
    viewSize: { value: new T.Vector2() }, workers: { value: null as T.Texture | null },
    focus: { value: new T.Vector4() }, hand: { value: new T.Vector4(0,0,0,46) },
    time: { value: 0 }, opacity: { value: 1 }, stir:{ value:0 }, launch:{value:0},
  }
  private material = new T.ShaderMaterial({ uniforms: this.uniforms, vertexShader: clusterVertex, fragmentShader: clusterFragment,
    transparent: true, depthWrite: false, depthTest: false })
  readonly inside = new T.Mesh(core(), new T.ShaderMaterial({
    uniforms: this.uniforms, transparent: true, depthTest: false, depthWrite: false, side: T.DoubleSide,
    vertexShader: 'uniform vec2 viewSize;uniform float launch;uniform vec4 focus;void main(){vec2 p=position.xy*vec2(1.-smoothstep(.15,.69,launch),1.-smoothstep(.13,.71,launch));gl_Position=vec4(2.*(focus.xy+p*focus.z)/viewSize,0.,1.);}',
    fragmentShader: 'uniform float opacity,launch; void main(){gl_FragColor=vec4(.067,.035,.016,opacity*(1.-smoothstep(.16,.55,launch)));}',
  }))
  readonly mesh: T.Mesh
  constructor(workers: T.Texture, mobile: boolean) {
    this.inside.frustumCulled = false
    this.inside.material.forceSinglePass = true
    this.data = sprites(mantle(mobile))
    this.uniforms.workers.value = workers
    this.mesh = new T.Mesh(this.data, this.material)
    this.mesh.frustumCulled = false
  }
  set(frame: Frame, seconds: number, zoom: number, alpha: number, x: number, y: number, press: number, stir = 0, launch = 0) {
    const { width, height, mm, anchorX, anchorY } = frame, u = this.uniforms
    this.inside.visible = this.mesh.visible = alpha > .001
    if (!this.mesh.visible) return
    u.viewSize.value.set(width,height)
    u.focus.value.set(anchorX - width / 2, height / 2 - anchorY + (zoom - 1) * mm * 155, mm * zoom,0)
    u.hand.value.set((x - anchorX) / mm,(anchorY - y) / mm, press, frame.portrait ? 62 : 70)
    u.time.value = seconds; u.opacity.value = alpha; u.stir.value = stir; u.launch.value = launch
  }
  dispose() {
    this.inside.geometry.dispose(); this.inside.material.dispose()
    this.data.dispose(); this.material.dispose()
  }
}
