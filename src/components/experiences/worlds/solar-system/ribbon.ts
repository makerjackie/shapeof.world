import * as T from 'three'

/**
 * Antialiased ribbons in screen pixels. WebGL hairlines become nearly
 * invisible at high pixel ratios. The same strip serves a closed orbit, a
 * fading tail, and a pulse across the Earth–Moon baseline.
 */
export function ribbon(count: number, colour: T.Color, kind: 'orbit' | 'tail' | 'light' | 'measure') {
  const loop = kind === 'orbit', n = loop ? count + 1 : count
  const geometry = new T.BufferGeometry()
  const attr = (size: number) => new T.BufferAttribute(new Float32Array(n * 2 * size), size)
  const at = attr(3), tangent = attr(3), along = attr(2), source = new Float32Array(count * 3)
  const index: number[] = []
  if (!loop) { at.setUsage(T.DynamicDrawUsage); tangent.setUsage(T.DynamicDrawUsage) }
  for (let i = 0; i < n; i++) {
    const j = 2 * i
    along.setXY(j, i / (n - 1), -1); along.setXY(j + 1, i / (n - 1), 1)
    if (i) index.push(j - 2, j - 1, j, j - 1, j, j + 1)
  }
  geometry.setAttribute('position', at)
  geometry.setAttribute('around', tangent)
  geometry.setAttribute('along', along)
  geometry.setIndex(index)
  const uniforms = {
    size: { value: new T.Vector2(1, 1) }, tint: { value: colour },
    opacity: { value: 1 }, pulse: { value: 0 }, estimate: { value: 0 }, arrival: { value: 1 }, origin: { value: 0 }, ratio: { value: 1 },
  }
  const material = new T.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, depthTest: kind !== 'measure', side: T.DoubleSide, forceSinglePass: true, toneMapped: false,
    defines: { [kind.toUpperCase() + '_STRIP']: 1 },
    vertexShader: /* glsl */`
    #include <common>
    #include <logdepthbuf_pars_vertex>
    uniform vec2 size;
    attribute vec3 around;
    attribute vec2 along;
    varying vec2 v;
    void main() {
      vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      vec4 q = projectionMatrix * modelViewMatrix * vec4(around, 0.);
      vec2 dir = size * (q.xy * p.w - p.xy * q.w);
      dir /= max(length(dir), .000001);
      #ifdef MEASURE_STRIP
        float radius = 12.;
      #elif defined(LIGHT_STRIP)
        float radius = 6.;
      #else
        float radius = 2.7;
      #endif
      p.xy += vec2(-dir.y, dir.x) * along.y * radius * 2. / size * p.w;
      gl_Position = p;
      #include <logdepthbuf_vertex>
      v = vec2(along.x, along.y * radius);
    }`,
    fragmentShader: /* glsl */`
    #include <common>
    #include <logdepthbuf_pars_fragment>
    uniform vec3 tint;
    uniform float pulse, opacity, estimate, arrival, origin, ratio;
    varying vec2 v;
    void main() {
      #include <logdepthbuf_fragment>
      float offset = abs(v.y);
      float a = .76 * (1. - smoothstep(.0, 1.05, offset)) + .16 * exp(-offset * 1.13);
      vec3 c = tint;
      #ifdef TAIL_STRIP
        a = (1. - smoothstep(.0, 1.38, offset) + .33 * exp(-offset * .98)) * pow(1. - v.x, 1.45);
      #endif
      #ifdef LIGHT_STRIP
        float px = max(fwidth(v.x), .0001);
        float dist = (pulse - v.x) / px;
        float r = length(vec2(dist, v.y));
        float trail = smoothstep(-1., 2., dist) * exp(-max(0., dist) * px * 8.);
        float flash = exp(-r * .54) + 1. - smoothstep(1., 2.2, r);
        c = mix(c, vec3(1.), min(1., flash));
        a = min(1., a * (.24 + 1.45 * trail) + flash);
      #endif
      #ifdef MEASURE_STRIP
        // A blue flash runs up to the Moon. Gold is where light would
        // have reached at the guessed time, including late predictions.
        // v.y uses CSS pixels. Match it along the ray even when the
        // adaptive renderer changes resolution or the phone rotates.
        float px = max(length(vec2(dFdx(v.x), dFdy(v.x))) * ratio, .0001);
        float ahead = (v.x - pulse) / px;
        float start = smoothstep(-1., 0., (v.x - origin) / px);
        float beam = start * (1. - smoothstep(0., 1., (v.x - arrival) / px));
        float past = 1. - smoothstep(-1., 1., ahead);
        float trail = exp(min(0., ahead) * .05) * past * beam;
        a *= beam * (.41 + .38 * past);
        a += .4 * trail * exp(-offset * .5);
        float flash = length(vec2(ahead, v.y));
        float ring = smoothstep(1.5, 2.5, flash) * (1. - smoothstep(2.5, 4., flash));
        float glow = (ring + exp(-flash * .24)) * step(.0001, pulse);
        c = mix(c, vec3(1.), min(1., glow));
        a += glow;
        float miss = (v.x - estimate) / px;
        float over = start * step(arrival, v.x) * step(v.x, estimate);
        float dash = smoothstep(-.25, .25, sin(miss * .65));
        float extra = over * dash * (1. - smoothstep(.1, 1.3, offset));
        a += .75 * extra;
        c = mix(c, vec3(1., .48, .08), extra);
        float marker = length(vec2(miss, v.y));
        float gold = (1. - smoothstep(1., 2., abs(marker - 7.))) + .65 * exp(-marker * .3);
        gold += (1. - smoothstep(.4, 1.5, abs(miss))) * smoothstep(5., 7., offset);
        c = mix(c, vec3(1., .48, .08), min(1., gold * 1.5));
        a = min(1., a + gold);
      #endif
      gl_FragColor = vec4(c, a * opacity);
      #include <colorspace_fragment>
    }`,
  })
  const mesh = new T.Mesh(geometry, material)
  mesh.frustumCulled = false
  mesh.renderOrder = kind === 'measure' ? 4 : kind === 'light' ? 3 : loop ? 0 : 1
  const commit = () => {
    for (let i = 0; i < n; i++) {
      const a = 3 * (i % count)
      const prev = 3 * (i ? i - 1 : loop ? count - 1 : 0)
      const next = 3 * (loop ? (i + 1) % count : Math.min(i + 1, count - 1))
      for (let k = 0; k < 3; k++) {
        at.array[i * 6 + k] = at.array[i * 6 + k + 3] = source[a + k]
        tangent.array[i * 6 + k] = tangent.array[i * 6 + k + 3] = source[next + k] - source[prev + k]
      }
    }
    at.needsUpdate = tangent.needsUpdate = true
  }
  return {
    mesh, source, uniforms, commit,
    set(width: number, height: number, opacity: number) { uniforms.size.value.set(width, height); uniforms.opacity.value = opacity },
    dispose() { geometry.dispose(); material.dispose() },
  }
}
