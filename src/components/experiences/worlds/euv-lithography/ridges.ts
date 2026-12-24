/**
 * A fingerprint, grown the way fingerprints are made for tests: a map of which way the ridges run (one loop with its
 * core and one delta), and noise combed along it again and again until only ridges are left. The forks and the ends
 * come by themselves. The picture is 20 by 30 millimetres; the tip is at the top.
 */
import { BufferAttribute, BufferGeometry, LinearFilter, LinearMipmapLinearFilter, Mesh, OrthographicCamera, Scene, ShaderMaterial, WebGLRenderTarget, type Texture, type WebGLRenderer } from 'three'

export const printed = { wide: 0.02, long: 0.03, /** From one ridge to the next. */ ridge: 4.9e-4 } as const

export function createRidges(gl: WebGLRenderer, detail: number) {
  const width = detail < 1 ? 256 : 400, height = width * 1.5, reach = detail < 1 ? 6 : 9, turns = 8
  const target = (last: boolean) => { const t = new WebGLRenderTarget(width, height, { depthBuffer: false, generateMipmaps: last, minFilter: last ? LinearMipmapLinearFilter : LinearFilter, magFilter: LinearFilter }); t.texture.anisotropy = 8; return t }
  const shape = new BufferGeometry(); shape.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3))
  const comb = new ShaderMaterial({
    depthTest: false, depthWrite: false, uniforms: { uBefore: { value: null as Texture | null }, uFirst: { value: 1 } }, vertexShader: 'void main() { gl_Position = vec4(position, 1.); }',
    fragmentShader: /* glsl */ `uniform sampler2D uBefore; uniform float uFirst;
      float speck(vec2 p) { vec3 q = fract(p.xyx * vec3(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      void main() {
        ivec2 at = ivec2(gl_FragCoord.xy); if (uFirst > .5) { gl_FragColor = vec4(vec3(speck(gl_FragCoord.xy)), 1.); return; }
        // Millimetres from the middle, and down from the tip.
        vec2 p = vec2(gl_FragCoord.x / ${width.toFixed(1)} - .5, gl_FragCoord.y / ${height.toFixed(1)}) * vec2(20., 30.), core = p - vec2(.6, 12.6), delta = p - vec2(-5.4, 19.6);
        float way = .5 * (atan(-core.y, core.x) - atan(-delta.y, delta.x)); way -= .85 * clamp(p.x / 7.5, -1.4, 1.4) * smoothstep(17., 6., p.y);
        vec2 over = vec2(sin(way), cos(way)); float ridge = ${(printed.ridge / printed.wide * width).toFixed(3)} * (1. + .07 * sin(p.x * .9 + p.y * .6)), sum = 0., all = 0., even = 0., blur = ridge * .46;
        for (int y = -${reach}; y <= ${reach}; y++) for (int x = -${reach}; x <= ${reach}; x++) {
          vec2 d = vec2(x, y); float w = exp(-dot(d, d) / (2. * blur * blur)), wave = cos(dot(d, over) / ridge * 6.28318), v = texelFetch(uBefore, clamp(at + ivec2(x, y), ivec2(0), ivec2(${width - 1}, ${height - 1})), 0).r - .5; sum += w * wave * v; even += w * v; all += w; }
        gl_FragColor = vec4(vec3(clamp(.5 + (sum - even * .02) / all * 5.5, 0., 1.)), 1.);
      }`,
  })
  const room = new Scene(), sheet = new Mesh(shape, comb), eye = new OrthographicCamera(); sheet.frustumCulled = false; room.add(sheet)
  const pair = [target(false), target(false)] as const, out = target(true), before = gl.getRenderTarget()
  for (let i = 0; i <= turns; i++) { comb.uniforms.uFirst!.value = i ? 0 : 1; comb.uniforms.uBefore!.value = pair[(i + 1) & 1]!.texture; gl.setRenderTarget(i === turns ? out : pair[i & 1]!); gl.render(room, eye) }
  gl.setRenderTarget(before); shape.dispose(); comb.dispose(); for (const one of pair) one.dispose()
  return { texture: out.texture, dispose: () => out.dispose() }
}
