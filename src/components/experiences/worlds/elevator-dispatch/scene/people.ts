/** Everybody in the building: 12 characters from Microsoft's Rocketbox library (MIT, see SOURCE.md), posed on the CPU, skinned and drawn in instances on the GPU. */
import * as T from 'three'
import type { Actor } from '../cast'
import { dice } from '../cast'
import type { ClipName, PeopleData } from './data'
import { lightGLSL, toneGLSL, type Uniforms } from './light'

const MOST = 260, BONES = 20
type Clip = { frames: number; fps: number; stride: number; q: Float32Array; root: Float32Array }

/** Unpacked once, shared by both buildings. */
export class Wardrobe {
  readonly clips = new Map<string, Clip>()
  readonly shapes: { hi: T.BufferGeometry; lo: T.BufferGeometry; sex: 'm' | 'f'; rest: Float32Array; leg: number }[]
  constructor(readonly data: PeopleData) {
    for (const c of data.clips) {
      const q = new Float32Array(c.frames * BONES * 4), root = Float32Array.from(c.root, v => v / 8192)
      for (let i = 0; i < c.frames * BONES; i++) { const x = c.q[i * 3] / 32767, y = c.q[i * 3 + 1] / 32767, z = c.q[i * 3 + 2] / 32767; q.set([x, y, z, Math.sqrt(Math.max(0, 1 - x * x - y * y - z * z))], i * 4) }
      this.clips.set(c.sex + c.name, { frames: c.frames, fps: c.fps, stride: c.stride, q, root })
    }
    this.shapes = data.characters.map(c => {
      const pos = new T.BufferAttribute(Float32Array.from(c.position, v => v / 8192), 3), n = new Float32Array(c.verts * 3)
      for (let i = 0; i < c.verts; i++) { let x = c.normal[i * 2] / 127, y = c.normal[i * 2 + 1] / 127; const z = 1 - Math.abs(x) - Math.abs(y); if (z < 0) { const a = x; x = (1 - Math.abs(y)) * (a >= 0 ? 1 : -1); y = (1 - Math.abs(a)) * (y >= 0 ? 1 : -1) } const l = Math.hypot(x, y, z) || 1; n.set([x / l, y / l, z / l], i * 3) }
      const nor = new T.BufferAttribute(n, 3), col = new T.BufferAttribute(c.color, 4, true), skin = new T.BufferAttribute(c.skin, 4)
      const make = (from: number, count: number) => { const g = new T.InstancedBufferGeometry(); g.setAttribute('position', pos); g.setAttribute('normal', nor); g.setAttribute('tone', col); g.setAttribute('skin', skin); g.setIndex(new T.BufferAttribute(c.index.slice(from, from + count), 1)); return g }
      return { hi: make(0, c.hi), lo: make(c.hi, c.lo), sex: c.sex, rest: Float32Array.from(c.joints), leg: c.joints[1] }
    })
  }
  dispose() { this.shapes.forEach(s => { s.hi.dispose(); s.lo.dispose() }) }
}

/** What someone was doing a moment ago, so that one movement runs into the next. */
type Mood = { clip: ClipName; before: ClipName; mix: number; phase: number; old: number; yaw: number; x: number; z: number; seen: number }

const vertexGLSL = /* glsl */`
uniform sampler2D uPose; attribute vec4 tone, skin; attribute vec4 spot, look; attribute vec4 shade;
mat3 turn(float a) { float s = sin(a), c = cos(a); return mat3(c, 0., -s, 0., 1., 0., s, 0., c); }
vec3 rot(vec4 q, vec3 v) { return v + 2. * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
void pose(in vec3 p, in vec3 n, out vec3 at, out vec3 facing) {
  int row = int(look.x + .5); vec3 a = vec3(0.), m = vec3(0.);
  for (int i = 0; i < 2; i++) {
    int b = int((i == 0 ? skin.x : skin.y) + .5); float w = i == 0 ? skin.z / 255. : 1. - skin.z / 255.; if (w <= 0.) continue;
    vec4 q = texelFetch(uPose, ivec2(b * 2, row), 0); vec3 t = texelFetch(uPose, ivec2(b * 2 + 1, row), 0).xyz;
    a += w * (rot(q, p) + t); m += w * rot(q, n);
  }
  mat3 r = turn(spot.w); at = r * (a * look.y) + spot.xyz; facing = r * m;
}`

export class People {
  readonly group = new T.Group(); readonly shadows = new T.Group(); readonly feet: T.Mesh
  private pose = new Float32Array(MOST * BONES * 2 * 4); private texture: T.DataTexture
  private sets: { mesh: T.Mesh; shadow: T.Mesh; geometry: T.InstancedBufferGeometry; low: T.InstancedBufferGeometry; spot: T.InstancedBufferAttribute; look: T.InstancedBufferAttribute; shade: T.InstancedBufferAttribute }[] = []
  private moods = new Map<number, Mood>(); private material: T.ShaderMaterial; private depth: T.ShaderMaterial; private ground: T.InstancedBufferAttribute; private clock = 0
  private qa = new Float32Array(BONES * 4); private qb = new Float32Array(BONES * 4); private ra = new Float32Array(3); private rb = new Float32Array(3); private pos = new Float32Array(BONES * 3)
  fine = true
  constructor(private wardrobe: Wardrobe, shared: Uniforms) {
    this.texture = new T.DataTexture(this.pose, BONES * 2, MOST, T.RGBAFormat, T.FloatType); this.texture.minFilter = this.texture.magFilter = T.NearestFilter
    const uniforms = { ...shared, uPose: { value: this.texture }, uGroup: { value: 0 } }
    // People come and go through their edges: a share of the samples of each pixel, never a sieve of dots.
    this.material = new T.ShaderMaterial({ glslVersion: T.GLSL3, uniforms, alphaToCoverage: true, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.ZeroFactor, blendSrcAlpha: T.OneFactor, blendDstAlpha: T.OneFactor, vertexShader: /* glsl */`${vertexGLSL}
      out vec3 vP, vN, vC; out vec3 vS;
      void main() {
        pose(position, normal, vP, vN); vec3 c = pow(tone.rgb, vec3(2.2)); float g = dot(c, vec3(.3, .6, .1));
        // Clothes are quiet until their owner has waited too long. Then the shirt or jacket turns red; trousers only take a hint of it.
        vec3 dress = mix(vec3(g), c, .62) * mix(vec3(1.), shade.rgb, .8); vec3 warm = vec3(.86, .125, .045) * (g * 1.0 + .30);
        vC = tone.a > .5 ? mix(dress, warm, look.z * mix(.16, 1., smoothstep(.84, 1., position.y))) : c; vS = vec3(look.w, shade.a, spot.y);
        gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.);
      }`, fragmentShader: /* glsl */`precision highp float; precision highp int; ${lightGLSL} ${toneGLSL}
      in vec3 vP, vN, vC; in vec3 vS; out vec4 pixel;
      void main() {
        vec3 n = normalize(vN), v = normalize(cameraPosition - vP); if (!gl_FrontFacing) n = -n;
        if (vS.x < .04) discard;
        int f = 0; float y = vS.z + .1; if (y > 4.9) f = int((y - 5.) / 3.6 + 1.001);
        float foot = clamp((vP.y - vS.z) / 1.1, 0., 1.);
        vec3 light;
        if (vS.y > -.5) { // in a lift, under its lamp
          light = CAR * (1.15 + .75 * n.y + .55 * max(n.z, 0.)) * (.35 + .65 * foot);
        } else {
          float in_ = smoothstep(-13.5, -11., vP.x);
          vec3 sky = mix(vec3(.62, .80, .92), vec3(1., .86, .70), .5 - .5 * n.y);
          light = sky * (.42 + .22 * n.z + .16 * n.y) * mix(1.35, .92, in_) * (.55 + .45 * foot);
          light += LAMP * lampsAt(vP.x, f) * (.34 + .30 * n.y + .10 * n.z) * in_ * (.5 + .5 * foot);
          float d = dot(n, uSunAt); if (d > 0.) light += uSunLight * d * sunlit(vP, n);
          light += spill(vP, n);
          float rim = pow(1. - max(0., dot(n, v)), 3.) * max(0., .5 - n.x * .6 + n.y * .3); light += vec3(1., .82, .62) * rim * .55;
        }
        pixel = vec4(develop(vC * light), vS.x);
      }` })
    this.depth = new T.ShaderMaterial({ glslVersion: T.GLSL3, uniforms, side: T.DoubleSide, vertexShader: `${vertexGLSL} void main() { vec3 a, b; pose(position, normal, a, b); gl_Position = projectionMatrix * viewMatrix * vec4(a, 1.); if (look.w < .5) gl_Position = vec4(2., 2., 2., 1.); }`, fragmentShader: 'precision highp float; out vec4 pixel; void main() { pixel = vec4(1.); }' })
    for (const shape of wardrobe.shapes) {
      const spot = new T.InstancedBufferAttribute(new Float32Array(MOST * 4), 4).setUsage(T.DynamicDrawUsage), look = new T.InstancedBufferAttribute(new Float32Array(MOST * 4), 4).setUsage(T.DynamicDrawUsage), shade = new T.InstancedBufferAttribute(new Float32Array(MOST * 4), 4).setUsage(T.DynamicDrawUsage)
      const own = (g: T.InstancedBufferGeometry) => { const c = new T.InstancedBufferGeometry(); for (const k of ['position', 'normal', 'tone', 'skin']) c.setAttribute(k, g.getAttribute(k)); c.setIndex(g.getIndex()); c.setAttribute('spot', spot); c.setAttribute('look', look); c.setAttribute('shade', shade); c.instanceCount = 0; return c }
      const geometry = own(shape.hi as T.InstancedBufferGeometry), low = own(shape.lo as T.InstancedBufferGeometry), mesh = new T.Mesh(geometry, this.material), shadow = new T.Mesh(low, this.depth)
      mesh.frustumCulled = shadow.frustumCulled = false; this.group.add(mesh); this.shadows.add(shadow); this.sets.push({ mesh, shadow, geometry, low, spot, look, shade })
    }
    // The dark patch under everybody's shoes.
    const disc = new T.InstancedBufferGeometry(); disc.setAttribute('position', new T.BufferAttribute(new Float32Array([-1, 0, 1, 1, 0, 1, 1, 0, -1, -1, 0, -1]), 3)); disc.setIndex([0, 1, 2, 0, 2, 3]); this.ground = new T.InstancedBufferAttribute(new Float32Array(MOST * 4), 4).setUsage(T.DynamicDrawUsage); disc.setAttribute('spot', this.ground); disc.instanceCount = 0
    this.feet = new T.Mesh(disc, new T.ShaderMaterial({ transparent: true, depthWrite: false, vertexShader: 'attribute vec4 spot; varying vec2 vU; varying float vA; void main() { vU = position.xz; vA = spot.w; gl_Position = projectionMatrix * viewMatrix * vec4(spot.xyz + vec3(position.x * .40, .014, position.z * .34), 1.); }', fragmentShader: 'varying vec2 vU; varying float vA; void main() { float r = length(vU); gl_FragColor = vec4(.10, .07, .05, vA * .62 * pow(max(0., 1. - r), 1.4)); }' })); this.feet.frustumCulled = false; this.feet.renderOrder = 2
  }

  private sample(clip: Clip, time: number, loop: boolean, q: Float32Array, root: Float32Array) {
    let f: number
    if (loop) f = ((time * clip.frames) % clip.frames + clip.frames) % clip.frames
    else { const n = clip.frames - 1, m = ((time * clip.fps) % (2 * n) + 2 * n) % (2 * n); f = m > n ? 2 * n - m : m }
    const a = Math.min(clip.frames - 1, Math.floor(f)), b = loop ? (a + 1) % clip.frames : Math.min(clip.frames - 1, a + 1), k = f - a, A = a * BONES * 4, B = b * BONES * 4
    for (let i = 0; i < BONES * 4; i += 4) {
      const d = clip.q[A + i] * clip.q[B + i] + clip.q[A + i + 1] * clip.q[B + i + 1] + clip.q[A + i + 2] * clip.q[B + i + 2] + clip.q[A + i + 3] * clip.q[B + i + 3], s = d < 0 ? -k : k
      for (let j = 0; j < 4; j++) q[i + j] = clip.q[A + i + j] * (1 - k) + clip.q[B + i + j] * s
    }
    for (let j = 0; j < 3; j++) root[j] = clip.root[a * 3 + j] * (1 - k) + clip.root[b * 3 + j] * k
  }

  /** `dt`: seconds on the screen since the last picture. A jump in time cuts instead of blending. */
  update(actors: readonly Actor[], dt: number, jump: boolean) {
    this.clock += dt; const { clips, shapes, data } = this.wardrobe, counts = this.sets.map(() => 0), { qa, qb, ra, rb, pos, pose } = this; let row = 0
    for (const a of actors) {
      if (row >= MOST) break
      const id = a.track.dice, who = Math.floor(dice(id, 20) * shapes.length), shape = shapes[who], sex = shape.sex, key = a.track.id
      let m = this.moods.get(key)
      if (!m) this.moods.set(key, m = { clip: a.clip, before: a.clip, mix: 1, phase: dice(id, 21), old: 0, yaw: Number.isNaN(a.yaw) ? 0 : a.yaw, x: a.x, z: a.z, seen: this.clock })
      const cut = jump || this.clock - m.seen > .5; m.seen = this.clock
      if (a.clip !== m.clip) { m.before = m.clip; m.clip = a.clip; m.mix = cut ? 1 : 0 }
      m.mix = Math.min(1, m.mix + dt / .28)
      const step = Math.hypot(a.x - m.x, a.z - m.z), walk = clips.get(sex + 'walk')!; m.x = a.x; m.z = a.z
      // Feet follow the ground covered, within what legs can do.
      if (!cut) m.phase += Math.min(step / walk.stride, dt * 1.9)
      if (!Number.isNaN(a.yaw)) { let d = a.yaw - m.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); m.yaw += cut ? d : d * (1 - Math.exp(-dt * 9)) }
      const beat = this.clock * (.85 + dice(id, 22) * .3) + dice(id, 23) * 40, take = (name: ClipName, q: Float32Array, root: Float32Array) => { const c = clips.get(sex + name)!; if (name === 'walk') this.sample(c, m!.phase, true, q, root); else this.sample(c, beat, false, q, root) }
      take(m.clip, qa, ra)
      if (m.mix < 1) { take(m.before, qb, rb); const k = m.mix * m.mix * (3 - 2 * m.mix); for (let i = 0; i < BONES * 4; i += 4) { const s = qa[i] * qb[i] + qa[i + 1] * qb[i + 1] + qa[i + 2] * qb[i + 2] + qa[i + 3] * qb[i + 3] < 0 ? -1 : 1; for (let j = 0; j < 4; j++) qa[i + j] = qb[i + j] * s * (1 - k) + qa[i + j] * k } for (let j = 0; j < 3; j++) ra[j] = rb[j] * (1 - k) + ra[j] * k }
      const rest = shape.rest, o = row * BONES * 8
      for (let b = 0; b < BONES; b++) {
        const i = b * 4, l = 1 / Math.hypot(qa[i], qa[i + 1], qa[i + 2], qa[i + 3]), x = qa[i] *= l, y = qa[i + 1] *= l, z = qa[i + 2] *= l, w = qa[i + 3] *= l, p = data.parents[b]
        let vx: number, vy: number, vz: number
        if (p < 0) { vx = rest[0] + ra[0]; vy = rest[1] + ra[1] * (shape.leg / .95); vz = rest[2] + ra[2] }
        else { const j = p * 4, dx = rest[b * 3] - rest[p * 3], dy = rest[b * 3 + 1] - rest[p * 3 + 1], dz = rest[b * 3 + 2] - rest[p * 3 + 2], X = qa[j], Y = qa[j + 1], Z = qa[j + 2], W = qa[j + 3], cx = Y * dz - Z * dy + W * dx, cy = Z * dx - X * dz + W * dy, cz = X * dy - Y * dx + W * dz; vx = pos[p * 3] + dx + 2 * (Y * cz - Z * cy); vy = pos[p * 3 + 1] + dy + 2 * (Z * cx - X * cz); vz = pos[p * 3 + 2] + dz + 2 * (X * cy - Y * cx) }
        pos[b * 3] = vx; pos[b * 3 + 1] = vy; pos[b * 3 + 2] = vz
        const rx = rest[b * 3], ry = rest[b * 3 + 1], rz = rest[b * 3 + 2], cx = y * rz - z * ry + w * rx, cy = z * rx - x * rz + w * ry, cz = x * ry - y * rx + w * rz, at = o + b * 8
        pose[at] = x; pose[at + 1] = y; pose[at + 2] = z; pose[at + 3] = w
        pose[at + 4] = vx - (rx + 2 * (y * cz - z * cy)); pose[at + 5] = vy - (ry + 2 * (z * cx - x * cz)); pose[at + 6] = vz - (rz + 2 * (x * cy - y * cx))
      }
      const set = this.sets[who], n = counts[who]++, warm = dice(id, 24), light = .72 + dice(id, 25) * .75
      set.spot.setXYZW(n, a.x, a.y, a.z, m.yaw); set.look.setXYZW(n, row, .95 + dice(id, 26) * .09, a.heat, a.alpha)
      set.shade.setXYZW(n, light * (warm < .33 ? 1.12 : warm < .66 ? .95 : 1), light * (warm < .33 ? 1 : warm < .66 ? 1.02 : .96), light * (warm < .33 ? .82 : warm < .66 ? .92 : 1.1), a.riding)
      this.ground.setXYZW(row, a.x, a.y, a.z, a.seated ? 0 : a.alpha * (a.riding >= 0 ? .7 : 1)); row++
    }
    if (this.moods.size > 700) for (const [k, m] of this.moods) if (this.clock - m.seen > 3) this.moods.delete(k)
    this.texture.needsUpdate = true; this.ground.needsUpdate = true; (this.feet.geometry as T.InstancedBufferGeometry).instanceCount = row
    this.sets.forEach((s, i) => { s.geometry.instanceCount = s.low.instanceCount = counts[i]; s.mesh.visible = s.shadow.visible = counts[i] > 0; if (s.mesh.geometry !== (this.fine ? s.geometry : s.low)) s.mesh.geometry = this.fine ? s.geometry : s.low; for (const a of [s.spot, s.look, s.shade]) { a.clearUpdateRanges(); a.addUpdateRange(0, counts[i] * 4); a.needsUpdate = true } })
  }
  dispose() { this.texture.dispose(); this.material.dispose(); this.depth.dispose(); this.sets.forEach(s => { s.geometry.dispose(); s.low.dispose() }); this.feet.geometry.dispose(); (this.feet.material as T.Material).dispose() }
}
