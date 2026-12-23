/** Lines of a steady width in pixels, soft at the edges. */
import * as T from 'three'

export type RibbonLook = { colour: T.ColorRepresentation; width: number; alpha: number; /** Dash length along the line, 0 for solid. */ dash?: number }

export class Ribbon {
  readonly mesh: T.Mesh<T.BufferGeometry, T.ShaderMaterial>
  constructor(points: readonly (readonly [number, number, number] | T.Vector3)[], look: RibbonLook) {
    const n = points.length, at = new Float32Array(n * 6), ahead = new Float32Array(n * 6), behind = new Float32Array(n * 6), along = new Float32Array(n * 4), index: number[] = []
    const xyz = points.map(p => p instanceof T.Vector3 ? p.toArray() : [...p] as [number, number, number])
    xyz.forEach((p, i) => {
      const a = xyz[Math.min(n - 1, i + 1)], b = xyz[Math.max(0, i - 1)]
      for (let k = 0; k < 2; k++) { at.set(p, i * 6 + k * 3); ahead.set(a, i * 6 + k * 3); behind.set(b, i * 6 + k * 3); along.set([k * 2 - 1, i / Math.max(1, n - 1)], i * 4 + k * 2) }
      if (i) index.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2)
    })
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.BufferAttribute(at, 3)); g.setAttribute('ahead', new T.BufferAttribute(ahead, 3)); g.setAttribute('behind', new T.BufferAttribute(behind, 3)); g.setAttribute('along', new T.BufferAttribute(along, 2)); g.setIndex(index)
    this.mesh = new T.Mesh(g, new T.ShaderMaterial({
      transparent: true, depthWrite: false, side: T.DoubleSide,
      uniforms: { uColour: { value: new T.Color(look.colour) }, uWidth: { value: look.width }, uAlpha: { value: look.alpha }, uDash: { value: look.dash ?? 0 }, uPane: { value: new T.Vector2(1, 1) }, uFrom: { value: 0 }, uTo: { value: 1 } },
      vertexShader: /* glsl */`
attribute vec3 ahead, behind; attribute vec2 along; uniform vec2 uPane; uniform float uWidth; varying vec2 vAlong;
void main() {
  mat4 m = projectionMatrix * modelViewMatrix; vec4 c = m * vec4(position, 1.), a = m * vec4(ahead, 1.), b = m * vec4(behind, 1.);
  vec2 d = (a.xy / max(a.w, 1e-3) - b.xy / max(b.w, 1e-3)) * uPane; d = length(d) > 1e-5 ? normalize(d) : vec2(1., 0.);
  c.xy += vec2(-d.y, d.x) * along.x * (uWidth + 1.5) / uPane * c.w; vAlong = along; gl_Position = c;
}`,
      fragmentShader: /* glsl */`
uniform vec3 uColour; uniform float uAlpha, uDash, uWidth, uFrom, uTo; varying vec2 vAlong;
void main() {
  float a = clamp((1. - abs(vAlong.x)) * (uWidth + 1.5) / 1.5, 0., 1.) * uAlpha * step(uFrom, vAlong.y) * step(vAlong.y, uTo);
  if (uDash > 0.) a *= smoothstep(.4, .5, abs(fract(vAlong.y * uDash) - .5) * 2.);
  if (a < .002) discard;
  gl_FragColor = vec4(uColour, a);
}` }))
    this.mesh.frustumCulled = false
  }
  set pane(size: T.Vector2) { this.mesh.material.uniforms.uPane.value.copy(size) }
  look(change: Partial<{ alpha: number; width: number; from: number; to: number; colour: T.ColorRepresentation }>) {
    const u = this.mesh.material.uniforms
    if (change.alpha !== undefined) { u.uAlpha.value = change.alpha; this.mesh.visible = change.alpha > .002 }
    if (change.width !== undefined) u.uWidth.value = change.width
    if (change.from !== undefined) u.uFrom.value = change.from
    if (change.to !== undefined) u.uTo.value = change.to
    if (change.colour !== undefined) u.uColour.value.set(change.colour)
  }
  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose() }
}
