/** A sky full of crystals, each one grown on its own. Whoever leaves at the bottom is replaced by a newly grown one. */
import * as T from 'three'
import type { Growers } from './flake'
import { Cells, FORM_SHADER } from './form'
import type { News } from './grower'
import { chance, dice, encodeSky, LIFE, SPAN, type Build, type Sky } from './life'
import { SKY } from './light'
import { Fill, lightTarget } from './stage'

/** Cells from the middle to a tip for these small ones. */
export const SMALL = 110
export type Seed = { sky: Sky; news: News; builds: Build[]; tip: number }
type Body = { x: number; y: number; z: number; fall: number; spin: number; axis: T.Vector3; angle: number; size: number; tile: number; phase: number }

const DEEP = 9
export class Storm {
  readonly scene = new T.Scene()
  readonly seeds: Array<Seed | null> = []
  grown = 0
  private atlas: T.WebGLRenderTarget
  private stamp: Fill
  private cells = new Cells(SMALL)
  private bodies: Body[] = []
  private mesh: T.InstancedMesh
  private look: T.ShaderMaterial
  private roll = dice(20261224)
  private asked = new Set<number>()
  private side: number
  private dust: T.Points
  private dustLook: T.ShaderMaterial
  private number = 1
  /** How far to the sides they fall, in half heights of the picture. */
  private spread = 2.2
  time = 0

  constructor(private growers: Growers, readonly count: number, readonly tile: number, light: boolean) {
    this.side = Math.ceil(Math.sqrt(count)); this.atlas = lightTarget(this.side * tile, this.side * tile, { generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter })
    this.stamp = new Fill(FORM_SHADER(!light), { uCells: { value: this.cells.texture }, uAge: { value: LIFE }, uSoft: { value: 0.1 }, uReach: { value: 1 }, uRows: { value: this.cells.rows }, uBlocks: { value: 1 }, uRadius: { value: SMALL }, uWhole: { value: 0 } })
    const quad = new T.PlaneGeometry(2, 2); quad.setAttribute('aTile', new T.InstancedBufferAttribute(new Float32Array(count * 4), 4))
    this.look = new T.ShaderMaterial({
      uniforms: { uSun: { value: new T.Vector3(0.12, -0.06, -1).normalize() }, uDusk: { value: 1 }, uAtlas: { value: this.atlas.texture }, uSide: { value: this.side }, uTile: { value: tile }, uFocus: { value: 4.4 }, uShow: { value: 1 }, uTall: { value: 900 } },
      vertexShader: /* glsl */`attribute vec4 aTile; uniform float uFocus, uTall; varying vec2 vAt; varying vec3 vRay, vX, vY, vZ; varying float vBlur, vShow, vThick; varying vec2 vTile;
void main() {
  mat4 m = modelViewMatrix * instanceMatrix; vec4 c = m * vec4(0., 0., 0., 1.); float z = -c.z, size = length(m[0].xyz); vX = m[0].xyz / size; vY = m[1].xyz / size; vZ = m[2].xyz / size;
  // Out of focus: the square grows by the blur, which is kept as a share of the crystal.
  float blur = abs(1. / z - 1. / uFocus) * .16; vBlur = blur / size * z * .5; float grow = 1.06 + vBlur;
  vec4 p = m * vec4(position.xy * grow, 0., 1.); vAt = position.xy * grow; vRay = p.xyz; vTile = aTile.xy; vShow = aTile.w * smoothstep(1., 1.9, z); vThick = aTile.z; gl_Position = projectionMatrix * p;
}`,
      fragmentShader: /* glsl */`${SKY}
uniform sampler2D uAtlas; uniform float uSide, uTile, uShow; varying vec2 vAt, vTile; varying vec3 vRay, vX, vY, vZ; varying float vBlur, vShow, vThick;
// Crystals sit side by side in one picture: stay half a texel away from the neighbour, whichever size of the picture is read.
vec4 form(vec2 p, float lod) { lod = min(lod, 4.); float edge = .5 * exp2(ceil(lod)) / uTile; vec2 q = abs(p); return textureLod(uAtlas, (floor(vTile + .5) + clamp(q, edge, 1. - edge)) / uSide, lod) * step(max(q.x, q.y), 1.); }
void main() {
  float lod = log2(max(length(fwidth(vAt)) * uTile * .7, 1.)); float wide = vBlur, l2 = max(lod, log2(max(wide * uTile * .5, 1.))); vec4 f = form(vAt, l2); float cover;
  if (wide > .02) { vec2 e = vec2(wide * .42, 0.); vec4 s = f + form(vAt + e.xy, l2) + form(vAt - e.xy, l2) + form(vAt + e.yx, l2) + form(vAt - e.yx, l2); f = s / 5.; }
  float edge = smoothstep(.03, .3, wide); cover = mix(smoothstep(.38, .62, f.g), f.g, edge); if (cover < .004) discard;
  float h = 1.6 * exp2(lod) / uTile; vec2 g = vec2(form(vAt + vec2(h, 0.), lod + .6).r - form(vAt - vec2(h, 0.), lod + .6).r, form(vAt + vec2(0., h), lod + .6).r - form(vAt - vec2(0., h), lod + .6).r) / (2. * h) * vThick;
  vec3 rd = normalize(vRay), n = normalize(vZ) * (dot(vZ, rd) > 0. ? -1. : 1.); vec3 bent = vX * g.x + vY * g.y; bent = bent / (1. + length(bent) * .6);
  vec3 d = normalize(rd - bent * .62), m = normalize(n - bent * .8), back = reflect(rd, m); float c = clamp(-dot(rd, m), 0., 1.), f1 = .02 + .98 * pow(clamp(1. - c, 0., 1.), 5.);
  vec3 light = (sky(d) + sun(d, .07)) * 1.08 + f1 * sky(back) * 1.4; light += .05 * sky(reflect(rd, n)) + .035 * vec3(.6, .75, 1.);
  float a = cover * vShow * uShow / (1. + wide * 1.4); gl_FragColor = vec4(min(light, vec3(20.)) * a, a);
}`, transparent: true, blending: T.CustomBlending, blendEquation: T.AddEquation, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, depthTest: false, depthWrite: false, side: T.DoubleSide,
    })
    this.mesh = new T.InstancedMesh(quad, this.look, count); this.mesh.frustumCulled = false; this.scene.add(this.mesh)
    for (let k = 0; k < count; k++) { this.seeds.push(null); this.bodies.push(this.place(k, true)) }
    // Farther away the shapes can no longer be told apart; those are only specks.
    const n = light ? 1400 : 3600, at = new Float32Array(n * 3), geo = new T.BufferGeometry(); for (let k = 0; k < n; k++) { at[k * 3] = (this.roll() - 0.5) * 2; at[k * 3 + 1] = this.roll(); at[k * 3 + 2] = this.roll() }
    geo.setAttribute('position', new T.BufferAttribute(at, 3))
    this.dustLook = new T.ShaderMaterial({ uniforms: { uTime: { value: 0 }, uTall: { value: 900 }, uShow: { value: 1 }, uAspect: { value: 1.6 }, uSun: this.look.uniforms.uSun, uDusk: this.look.uniforms.uDusk },
      vertexShader: /* glsl */`uniform float uTime, uTall, uAspect; varying float vA; varying vec3 vRay; void main() { float z = 9. + position.z * 34., half_ = z * .42; vec3 p = vec3((position.x + sin(uTime * .25 + position.z * 40.) * .02) * half_ * uAspect, (fract(position.y - uTime * .34 / half_ * (.8 + .4 * fract(position.z * 91.))) * 2. - 1.) * half_, -z); vec4 v = viewMatrix * vec4(p, 1.); vRay = v.xyz; gl_Position = projectionMatrix * v; float s = uTall * .05 / z; vA = min(1., s * s * .25); gl_PointSize = clamp(s, 1.6, 9.); }`,
      fragmentShader: /* glsl */`${SKY}
varying float vA; varying vec3 vRay; uniform float uShow; void main() { float d = length(gl_PointCoord - .5) * 2.; float a = smoothstep(1., .4, d) * (.18 + .6 * vA) * uShow; if (a < .01) discard; gl_FragColor = vec4((sky(normalize(vRay + vec3(0., 6., 0.))) * 1.5 + vec3(.16, .2, .3)) * a, a); }`, transparent: true, blending: T.CustomBlending, blendEquation: T.AddEquation, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, depthTest: false, depthWrite: false })
    this.dust = new T.Points(geo, this.dustLook); this.dust.frustumCulled = false; this.dust.renderOrder = -1; this.scene.add(this.dust)
  }
  private place(tile: number, anywhere: boolean): Body {
    const r = this.roll, z = 2 + DEEP * r() ** 0.75, half = z * 0.36
    return { x: (r() - 0.5) * 2 * half * this.spread, y: anywhere ? (r() - 0.5) * 2 * half * 1.3 : half * 1.35 + 0.3, z: -z, fall: 0.17 + r() * 0.12, spin: (r() - 0.5) * 1.1, axis: new T.Vector3(r() - 0.5, r() - 0.5, (r() - 0.5) * 0.7).normalize(), angle: r() * 6.28, size: 0.21, tile, phase: r() * 6.28 }
  }
  /** Orders a new crystal for a place in the picture. */
  private order(tile: number) {
    if (this.asked.has(tile)) return; this.asked.add(tile); const seed = this.number++ * 7919 + 13, r = dice(seed), sky = chance(seed, -14.8 + (r() - 0.5) * 3.4, 1.4 + r() * 2.4)
    this.growers.grow([encodeSky(sky)], SMALL, LIFE, news => { this.waiting.push({ tile, seed: { sky, news, builds: news.builds, tip: (news.builds.at(-1)?.tip ?? 1) * (SMALL / SPAN) } }) }, false, true)
  }
  private waiting: Array<{ tile: number; seed: Seed }> = []
  /** Asks for the first ones, so that they are ready when the visitor gets there. */
  prepare() { for (let k = 0; k < this.count; k++) if (!this.seeds[k]) this.order(k) }

  draw(gl: T.WebGLRenderer, camera: T.PerspectiveCamera, tall: number, delta: number, show: number, focus: number, hide = -1) {
    this.time += delta; let room = 6; const page = gl.getRenderTarget()
    while (this.waiting.length && room--) {
      const { tile, seed } = this.waiting.shift()!, u = this.stamp.material.uniforms, p = seed.news.parts[0], x = (tile % this.side) * this.tile, y = Math.floor(tile / this.side) * this.tile
      this.cells.clear(); this.cells.add(p.cells, p.ice, p.born); u.uReach.value = Math.max(6, seed.tip) * 1.06; const t = this.atlas; t.scissorTest = true; t.scissor.set(x, y, this.tile, this.tile); t.viewport.set(x, y, this.tile, this.tile); gl.setRenderTarget(t); this.stamp.draw(gl)
      t.scissorTest = false; t.viewport.set(0, 0, t.width, t.height); this.seeds[tile] = seed; this.asked.delete(tile); this.grown++
    }
    gl.setRenderTarget(page)
    const spread = Math.max(0.72, camera.aspect * 1.3); if (Math.abs(spread - this.spread) > 0.01) { for (const b of this.bodies) b.x *= spread / this.spread; this.spread = spread }
    const m = new T.Matrix4(), q = new T.Quaternion(), s = new T.Vector3(), v = new T.Vector3(), tiles = this.mesh.geometry.getAttribute('aTile') as T.InstancedBufferAttribute, order = this.bodies.map((_, k) => k).sort((a, b) => this.bodies[a].z - this.bodies[b].z)
    order.forEach((k, slot) => {
      const b = this.bodies[k], seed = this.seeds[k], wind = Math.sin(this.time * 0.21 + b.z) * 0.05 + 0.05; b.y -= b.fall * delta; b.x += (wind + Math.sin(this.time * 0.9 + b.phase) * 0.05) * delta; b.angle += b.spin * delta
      const half = -b.z * 0.36; if (b.y < -half * 1.35 - 0.3) { this.bodies[k] = this.place(k, false); this.seeds[k] = null; this.order(k) } const side = half * spread * 1.09; if (b.x > side) b.x -= side * 2
      const size = seed ? b.size * Math.max(0.16, Math.min(1, (seed.tip * 1.06) / SMALL)) : 0
      q.setFromAxisAngle(b.axis, b.angle); m.compose(v.set(b.x, b.y, b.z), q, s.setScalar(Math.max(size, 1e-5))); this.mesh.setMatrixAt(slot, m); tiles.setXYZW(slot, k % this.side, Math.floor(k / this.side), 0.05 * (SMALL / Math.max(30, seed?.tip ?? 30)), seed && k !== hide ? 1 : 0)
    })
    this.mesh.instanceMatrix.needsUpdate = true; tiles.needsUpdate = true
    const u = this.look.uniforms; u.uShow.value = show; u.uTall.value = tall; u.uFocus.value = focus; const d = this.dustLook.uniforms; d.uTime.value = this.time; d.uTall.value = tall; d.uShow.value = show; d.uAspect.value = camera.aspect
    gl.render(this.scene, camera)
  }
  /** The crystal nearest to a point on the screen (-1 to 1), if one is close enough to be meant. */
  pick(camera: T.PerspectiveCamera, x: number, y: number) {
    const v = new T.Vector3(); let best = -1, near = 1
    this.bodies.forEach((b, k) => { const seed = this.seeds[k]; if (!seed || -b.z > 7.5 || -b.z < 1.8) return; v.set(b.x, b.y, b.z).applyMatrix4(camera.matrixWorldInverse); const z = -v.z; v.applyMatrix4(camera.projectionMatrix); const r = (b.size * 0.9) / z / Math.tan((camera.fov * Math.PI) / 360) + 0.035, d = Math.hypot((v.x - x) * camera.aspect, v.y - y) / r; if (d < near) { near = d; best = k } })
    return best
  }
  /** One that is near, large and in view. */
  nearest(camera: T.PerspectiveCamera) { const v = new T.Vector3(); let best = -1, top = 0; this.bodies.forEach((b, k) => { const seed = this.seeds[k]; if (!seed) return; v.set(b.x, b.y, b.z).applyMatrix4(camera.matrixWorldInverse).applyMatrix4(camera.projectionMatrix); if (Math.abs(v.x) > 0.8 || Math.abs(v.y) > 0.7) return; const s = seed.tip / -b.z; if (s > top) { top = s; best = k } }); return best }
  dispose() { this.atlas.dispose(); this.stamp.dispose(); this.cells.dispose(); this.mesh.geometry.dispose(); this.look.dispose(); this.mesh.dispose(); this.dust.geometry.dispose(); this.dustLook.dispose() }
}
