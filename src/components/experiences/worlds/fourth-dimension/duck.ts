/** The duck in the safe, the flat duck on paper, and the candle. */
import * as T from 'three'
import { drawDuck } from './ink'
import { CANDLE, lightGlsl, type Light } from './light'
import { multiply } from './glass'

const lit = /* glsl */`vec3 lit(vec3 p, vec3 n, vec3 v, vec3 base, float rough) { float sun = windowLight(p) * uDay * uSunIn; vec3 near = uCandleAt - p; float d2 = max(dot(near, near), .003);
  return base * (ambient(n) * uFill + uSunColour * sun * max(dot(n, -uSunWay), 0.) * .31 + uCandleColour * uCandle * max(dot(n, normalize(near)), 0.) / d2 * .055) + around(p, reflect(v, n), rough * 6.) * (.04 + .5 * grazing(n, v)) * uFill + uSunColour * sun * min(shiny(n, v, -uSunWay, rough), 20.) * .04; }`
export class Duck {
  readonly group = new T.Group()
  readonly shade: T.Mesh
  private u
  private solid: T.Mesh
  private ghost: T.Mesh
  constructor(light: Light, geometry: T.BufferGeometry, skin: T.Texture) {
    this.u = { ...light.uniforms, uSkin: { value: skin }, uSize: { value: 1 }, uAt: { value: new T.Vector3() }, uGhost: { value: 0 }, uFill: { value: 1 }, uSunIn: { value: 1 }, uTime: { value: 0 } }
    const vertex = (size: string) => `attribute vec4 aNormal; attribute vec2 aUv; uniform float uSize; uniform vec3 uAt; varying vec3 vP, vN; varying vec2 vUv; void main() { vP = (position * 8. - 4.) * ${size} + uAt; vN = aNormal.xyz; vUv = aUv; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }`
    this.solid = new T.Mesh(geometry, new T.ShaderMaterial({ uniforms: this.u, vertexShader: vertex('uSize'), fragmentShader: `uniform sampler2D uSkin; uniform float uFill, uSunIn; varying vec3 vP, vN; varying vec2 vUv;${lightGlsl}${lit}
void main() { vec3 c = texture2D(uSkin, vUv).rgb; c *= c * (c * .305 + .682) + .0125; gl_FragColor = vec4(lit(vP, normalize(vN), normalize(vP - cameraPosition), c, .3), 1.); }` }))
    // Only a mark for the visitor: once it has left, nothing of it is in the room.
    this.ghost = new T.Mesh(geometry, new T.ShaderMaterial({ uniforms: this.u, vertexShader: vertex('1.'), transparent: true, depthTest: false, depthWrite: false, blending: T.AdditiveBlending, fragmentShader: `uniform float uGhost, uTime; varying vec3 vP, vN; void main() { vec3 v = normalize(vP - cameraPosition); float k = 1. - abs(dot(normalize(vN), v)); k = pow(k, 2.2) * (.75 + .25 * sin(vP.y * 260. - uTime * 3.)); gl_FragColor = vec4(vec3(1., .80, .42) * k * uGhost * 1.5, 1.); }` }))
    this.shade = new T.Mesh(geometry, new T.ShaderMaterial({ uniforms: this.u, vertexShader: vertex('uSize'), ...multiply, side: T.FrontSide, fragmentShader: 'void main() { gl_FragColor = vec4(.04, .04, .04, 1.); }' }))
    this.ghost.renderOrder = 9; for (const m of [this.solid, this.ghost, this.shade]) m.frustumCulled = false; this.group.add(this.solid, this.ghost)
  }
  /** `size` is what is left of the duck in our room, `ghost` how clearly its place is marked. `fill` dims it inside the safe. */
  set(at: readonly number[], size: number, ghost: number, fill: number, sun: number, time: number) { const u = this.u; u.uAt.value.set(at[0], at[1], at[2]); u.uSize.value = Math.max(size, 1e-4); u.uGhost.value = ghost; u.uFill.value = fill; u.uSunIn.value = sun; u.uTime.value = time; this.solid.visible = this.shade.visible = size > 0.01; this.ghost.visible = ghost > 0.01 }
  dispose() { for (const m of [this.solid, this.ghost, this.shade]) (m.material as T.Material).dispose() }
}

/** A thin token lying on the sheet: a few layers make its edge. */
export class Token {
  readonly group = new T.Group()
  readonly shade: T.Mesh
  private g = new T.PlaneGeometry(0.1, 0.1)
  private map = new T.CanvasTexture(drawDuck())
  private made: T.ShaderMaterial[] = []
  constructor(light: Light) {
    this.map.colorSpace = T.NoColorSpace; this.map.anisotropy = 8; const u = { ...light.uniforms, uMap: { value: this.map }, uFill: { value: 1 }, uSunIn: { value: 1 } }
    const vertexShader = 'varying vec3 vP; varying vec2 vUv; void main() { vUv = uv; vP = (modelMatrix * vec4(position, 1.)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }'
    for (let i = 0; i < 7; i++) {
      const m = new T.ShaderMaterial({ uniforms: u, vertexShader, side: T.DoubleSide, defines: i < 6 ? { EDGE: 1 } : {}, fragmentShader: `uniform sampler2D uMap; uniform float uFill, uSunIn; varying vec3 vP; varying vec2 vUv;${lightGlsl}${lit}
void main() { vec4 t = texture2D(uMap, vUv); if (t.a < .5) discard; vec3 c = t.rgb / max(t.a, .01); c *= c;
#ifdef EDGE
  c = vec3(.80, .62, .36);
#endif
  gl_FragColor = vec4(lit(vP, vec3(0., 0., gl_FrontFacing ? 1. : -1.), normalize(vP - cameraPosition), c, .6), 1.); }` })
      const mesh = new T.Mesh(this.g, m); mesh.position.z = 0.0007 * i; this.group.add(mesh); this.made.push(m)
    }
    const s = new T.ShaderMaterial({ uniforms: u, vertexShader, ...multiply, fragmentShader: 'uniform sampler2D uMap; varying vec2 vUv; void main() { if (texture2D(uMap, vUv).a < .5) discard; gl_FragColor = vec4(.05, .05, .05, 1.); }' }); this.shade = new T.Mesh(this.g, s); this.made.push(s)
  }
  set(x: number, y: number, z: number) { this.group.position.set(x, y, z); this.shade.position.copy(this.group.position) }
  dispose() { this.g.dispose(); this.map.dispose(); this.made.forEach(m => m.dispose()) }
}

export class Candle {
  readonly group = new T.Group()
  private made: { dispose: () => void }[] = []
  private flame: T.ShaderMaterial
  constructor(light: Light, foot: number) {
    const lathe = (p: [number, number][]) => { const g = new T.LatheGeometry(p.map(([x, y]) => new T.Vector2(x, y)), 48); this.made.push(g); return g }, top = CANDLE.y - 0.032 - foot
    const holder = lathe([[0, 0], [0.052, 0], [0.056, 0.004], [0.050, 0.010], [0.022, 0.014], [0.009, 0.026], [0.007, 0.06], [0.011, 0.068], [0.007, 0.078], [0.007, top - 0.158], [0.014, top - 0.150], [0.022, top - 0.146], [0.0225, top - 0.142], [0.013, top - 0.140], [0.013, top - 0.128], [0.011, top - 0.128]]), wax = lathe([[0, top - 0.004], [0.007, top - 0.003], [0.0098, top], [0.0106, top - 0.004], [0.0106, top - 0.135]])
    const material = (extra: string, defines = {}) => { const m = new T.ShaderMaterial({ uniforms: light.uniforms, defines, vertexShader: 'varying vec3 vP, vN; void main() { vP = (modelMatrix * vec4(position, 1.)).xyz; vN = normal; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }', side: T.DoubleSide, fragmentShader: `varying vec3 vP, vN;${lightGlsl} void main() { vec3 n = normalize(vN), v = normalize(vP - cameraPosition), near = uCandleAt - vP; if (dot(n, v) > 0.) n = -n; float d2 = max(dot(near, near), .002), l = max(dot(n, normalize(near)), 0.); vec3 c; ${extra} gl_FragColor = vec4(c, 1.); }` }); this.made.push(m); return m }
    this.group.add(new T.Mesh(holder, material('vec3 f = vec3(.93, .66, .31); c = around(vP, reflect(v, n), 2.) * f + ambient(n) * f * .5 + uCandleColour * uCandle * f * l / d2 * .012;')))
    this.group.add(new T.Mesh(wax, material('vec3 b = vec3(.86, .74, .55); c = b * ambient(n) + uCandleColour * uCandle * b * (l / d2 * .004 + 1.9 * exp(-(uCandleAt.y - vP.y - .02) * 20.));')))
    this.flame = new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { ...light.uniforms, uTime: { value: 0 } }, vertexShader: 'varying vec2 vQ; void main() { vQ = position.xy; vec4 p = viewMatrix * modelMatrix * vec4(0., 0., 0., 1.); p.xy += position.xy * vec2(.055, .075); gl_Position = projectionMatrix * p; }', fragmentShader: `uniform float uCandle, uTime; varying vec2 vQ; void main() { vec2 q = vQ * vec2(.055, .075); q.x += sin(uTime * 5. + q.y * 90.) * .0006 * max(0., q.y * 60. + 1.); float y = (q.y + .012) / .046, w = .0074 * sqrt(max(y, 0.)) * (1. - y) * 2.1; float body = smoothstep(0., .0025, w - abs(q.x)) * step(0., y) * step(y, 1.); vec3 c = mix(vec3(1.2, 2., 4.), vec3(18., 10.5, 4.), smoothstep(.0, .35, y)) * body; c += vec3(1.9, .95, .33) * exp(-length(q) * 74.) * smoothstep(1., .55, length(vQ)); gl_FragColor = vec4(c * uCandle, 1.); }` })
    const g = new T.PlaneGeometry(2, 2), flame = new T.Mesh(g, this.flame); flame.position.set(0, CANDLE.y - foot, 0); flame.renderOrder = 8; flame.frustumCulled = false; this.group.add(flame); this.made.push(g, this.flame); this.group.position.set(CANDLE.x, foot, CANDLE.z)
  }
  tick(time: number) { this.flame.uniforms.uTime.value = time }
  dispose() { this.made.forEach(m => m.dispose()) }
}
