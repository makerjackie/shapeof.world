import * as T from 'three'
import { COMMON, type Look } from './paint'

const full = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }'
/** Turns the lit scene into ink on silk: outlines where shapes meet, mist as bare silk, and a soft glow round the lamps. */
export class Press {
  readonly target: T.WebGLRenderTarget; private glow: [T.WebGLRenderTarget, T.WebGLRenderTarget]; private quad: T.Mesh; private scene = new T.Scene(); private eye = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  private lift: T.ShaderMaterial; private blur: T.ShaderMaterial; readonly mix: T.ShaderMaterial
  /** `packed`: colour in 32 bits instead of 64, for machines that can draw to it. */
  constructor(look: Look, samples: number, packed = false) {
    this.target = new T.WebGLRenderTarget(4, 4, { count: 2, samples, ...(packed ? { type: T.UnsignedInt101111Type, format: T.RGBFormat } : { type: T.HalfFloatType }), depthTexture: new T.DepthTexture(4, 4, T.UnsignedIntType) })
    const info = this.target.textures[1]!; info.type = T.UnsignedByteType; info.format = T.RGBAFormat; info.minFilter = info.magFilter = T.NearestFilter
    const small = () => new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, depthBuffer: false }); this.glow = [small(), small()]
    this.lift = new T.ShaderMaterial({ uniforms: { uMap: { value: null }, uStep: { value: new T.Vector2() }, uCut: { value: 0.95 } }, vertexShader: full, depthTest: false, fragmentShader: `varying vec2 vUv; uniform sampler2D uMap; uniform vec2 uStep; uniform float uCut; void main() { vec3 c = vec3(0.); for (int i = 0; i < 4; i++) { vec2 o = vec2(float(i & 1) - .5, float(i >> 1) - .5) * uStep; vec3 s = min(texture2D(uMap, vUv + o).rgb, vec3(4.)); c += s * smoothstep(uCut, uCut + .5, max(s.r, s.g)); } gl_FragColor = vec4(c * .25, 1.); }` })
    this.blur = new T.ShaderMaterial({ uniforms: { uMap: { value: null }, uStep: { value: new T.Vector2() } }, vertexShader: full, depthTest: false, fragmentShader: `varying vec2 vUv; uniform sampler2D uMap; uniform vec2 uStep; void main() { vec3 c = texture2D(uMap, vUv).rgb * .2; float w[4] = float[4](.17, .12, .075, .035); for (int i = 0; i < 4; i++) { vec2 o = uStep * (float(i) * 1.7 + 1.2); c += (texture2D(uMap, vUv + o).rgb + texture2D(uMap, vUv - o).rgb) * w[i]; } gl_FragColor = vec4(c, 1.); }` })
    this.mix = new T.ShaderMaterial({
      uniforms: { ...look, uMap: { value: this.target.textures[0] }, uInfo: { value: info }, uDepth: { value: this.target.depthTexture }, uGlow: { value: this.glow[0].texture }, uPixel: { value: new T.Vector2() }, uLine: { value: 1 }, uBack: { value: new T.Matrix4() }, uEye: { value: new T.Vector3() }, uSpan: { value: new T.Vector2(1, 1000) }, uMoon: { value: 0 }, uAir: { value: 1 } },
      vertexShader: full, depthTest: false,
      fragmentShader: `${COMMON} varying vec2 vUv; uniform sampler2D uMap, uInfo, uDepth, uGlow; uniform vec2 uPixel, uSpan; uniform float uLine, uMoon, uAir; uniform mat4 uBack; uniform vec3 uEye;
      float far(vec2 p) { float z = texture2D(uDepth, p).r; return uSpan.x * uSpan.y / (uSpan.y - z * (uSpan.y - uSpan.x)); }
      vec3 place(vec2 p) { float z = texture2D(uDepth, p).r; vec4 w = uBack * vec4(vec3(p, z) * 2. - 1., 1.); return w.xyz / w.w; }
      void main() {
        float d = far(vUv), sky = step(uSpan.y * .985, d); vec3 w = place(vUv), ray = normalize(w - uEye); vec4 info = texture2D(uInfo, vUv); vec3 c = texture2D(uMap, vUv).rgb;
        // The hand is not a ruler: outlines wander a little and thin out.
        vec2 key = sky > .5 ? vUv * 4. : w.xz * .31 + w.y * .43; float hand = grain(key) - .5, press = cloudy(key * .6 + .3);
        vec2 o = uPixel * uLine * (.62 + .5 * press), j = uPixel * hand * 1.4 * uLine; float edge = 0., crease = 0.;
        vec3 n = info.rgb * 2. - 1.; bool leafy = info.a > .985;
        for (int i = 0; i < 4; i++) {
          vec2 s = vec2(i < 2 ? 1. : -1., (i & 1) == 0 ? 1. : -1.) * .72; vec2 p = vUv + j + s * o; vec4 q = texture2D(uInfo, p); float e = far(p);
          bool twig = leafy || q.a > .985; float step_ = abs(e - d) / min(e, d);
          edge = max(edge, smoothstep(.035, .1, step_) * (twig ? .25 : 1.)); if (!twig) { crease = max(crease, smoothstep(.006, .016, abs(q.a - info.a)) * .85); crease = max(crease, smoothstep(.35, .8, 1. - dot(n, q.rgb * 2. - 1.)) * .5); }
        }
        float live = sky > .5 ? 0. : alive(w), air = sky > .5 ? 1. : 1. - exp(-pow(max(0., d - 12.) / uFar, 1.45) * uMist * uAir * mix(.55, 1.25, exp(-max(0., w.y) * .06)));
        air = max(air, smoothstep(-300., -335., w.x) * (1. - sky)); air = max(air, smoothstep(250., 285., w.x) * (1. - sky)); air = max(air, smoothstep(-95., -165., w.z + cloudy(w.xz * .01) * 26.) * (1. - sky)); air = max(air, smoothstep(96., 140., w.z) * (1. - sky));
        float line = max(edge, crease) * mix(.94, .72, live) * (1. - smoothstep(30., 260., d) * .62) * (.72 + .5 * press);
        vec3 back = skyAt(ray);
        if (uMoon > .01) { vec3 m = normalize(uSun); float a = dot(ray, m); back = mix(back, uSunColor * 1.5, smoothstep(.99962, .99972, a) * uMoon); back += uSunColor * .16 * pow(max(0., a), 160.) * uMoon; } else { back = mix(back, mix(back, uSunColor * 1.25, .7), smoothstep(.9993, .99955, dot(ray, uSun)) * step(0., uSun.y)); }
        // Before the colour comes in, everything is a thin wash.
        vec3 silk = mix(uSilk, uHigh, .22), base = sky > .5 ? back : c; float lum = dot(c, vec3(.3, .55, .15)); vec3 wash = silk * mix(.5, 1.04, smoothstep(.02, .62, lum)); wash = mix(wash, wash * (c / max(lum, .02)), .3);
        base = sky > .5 ? mix(silk, back, smoothstep(0., 1., clamp(uSpread.z * .012, 0., 1.))) : mix(wash, base, live);
        base = mix(base, uInk, clamp(line, 0., 1.) * (sky > .5 ? .8 : 1.));
        vec3 veil = mix(silk, mix(uSilk, back, .5), clamp(uSpread.z * .012, 0., 1.)); base = mix(base, veil, air * (1. - sky));
        base += texture2D(uGlow, vUv).rgb * mix(.22, .8, uNight);
        // Woven silk, old stains, and darker edges.
        vec2 px = vUv / uPixel / uLine; float weave = (sin(px.x * 1.9) * sin(px.y * 1.9) * .5 + (grain(px * .004) - .5)) * .022, stain = cloudy(vUv * vec2(1.7, 1.)) - .5; base *= 1. + weave * mix(1.8, .8, live) + stain * .07 * mix(1.4, .7, live);
        vec2 v = vUv - .5; base *= 1. - dot(v, v) * .42;
        float top = max(base.r, max(base.g, base.b)); base *= top > .7 ? (.7 + (1. - exp(-(top - .7) * 1.3)) * .42) / top : 1.;
        base *= 1.16; base = base * (1. + base * .16) / (1. + base * .3); base = mix(base, base * base * (3. - 2. * min(base, vec3(1.))), .34); float g = dot(base, vec3(.3, .55, .15)); base = mix(vec3(g), base, 1.04);
        gl_FragColor = vec4(pow(max(base, 0.), vec3(1. / 2.2)), 1.);
      }`,
    })
    this.quad = new T.Mesh(new T.PlaneGeometry(2, 2), this.mix); this.quad.frustumCulled = false; this.scene.add(this.quad)
  }
  size(w: number, h: number, ratio: number): void {
    const W = Math.max(2, Math.round(w * ratio)), H = Math.max(2, Math.round(h * ratio)); this.target.setSize(W, H); this.glow.forEach(g => g.setSize(Math.max(2, W >> 2), Math.max(2, H >> 2)))
    ;(this.mix.uniforms.uPixel!.value as T.Vector2).set(1 / W, 1 / H); this.mix.uniforms.uLine!.value = Math.max(0.85, Math.min(2.2, H / 1080))
  }
  private pass(r: T.WebGLRenderer, m: T.ShaderMaterial, to: T.WebGLRenderTarget | null): void { this.quad.material = m; r.setRenderTarget(to); r.render(this.scene, this.eye) }
  render(r: T.WebGLRenderer, scene: T.Scene, camera: T.PerspectiveCamera, night: number): void {
    r.setRenderTarget(this.target); r.setClearColor(0, 1); r.clear(); r.render(scene, camera)
    this.lift.uniforms.uMap!.value = this.target.textures[0]; this.lift.uniforms.uCut!.value = T.MathUtils.lerp(1.5, 0.62, night); (this.lift.uniforms.uStep!.value as T.Vector2).set(2 / this.target.width, 2 / this.target.height); this.pass(r, this.lift, this.glow[0])
    const s = this.blur.uniforms.uStep!.value as T.Vector2; for (let i = 0; i < 2; i++) for (const k of [0, 1]) { this.blur.uniforms.uMap!.value = this.glow[k]!.texture; s.set(k ? 0 : (1 + i * 1.6) / this.glow[0].width, k ? (1 + i * 1.6) / this.glow[0].height : 0); this.pass(r, this.blur, this.glow[1 - k]!) }
    const u = this.mix.uniforms; (u.uBack!.value as T.Matrix4).copy(camera.projectionMatrix).multiply(camera.matrixWorldInverse).invert(); (u.uEye!.value as T.Vector3).copy(camera.position); (u.uSpan!.value as T.Vector2).set(camera.near, camera.far); this.pass(r, this.mix, null)
  }
  dispose(): void { this.target.depthTexture?.dispose(); this.target.dispose(); this.glow.forEach(g => g.dispose()); [this.lift, this.blur, this.mix].forEach(m => m.dispose()); this.quad.geometry.dispose() }
}
