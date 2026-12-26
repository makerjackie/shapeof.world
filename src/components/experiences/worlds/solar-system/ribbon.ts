import * as T from 'three'

/**
 * Antialiased ribbons in screen pixels. WebGL hairlines become nearly
 * invisible at high pixel ratios. The same strip serves a closed orbit, a
 * fading tail, and a pulse across the Earth–Moon baseline.
 */
export function ribbon(count: number, colour: T.Color, kind: 'orbit' | 'tail' | 'light') {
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
    opacity: { value: 1 }, pulse: { value: 0 },
  }
  const material = new T.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, side: T.DoubleSide, forceSinglePass: true, toneMapped: false,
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
      #ifdef LIGHT_STRIP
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
    uniform float pulse, opacity;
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
      gl_FragColor = vec4(c, a * opacity);
      #include <colorspace_fragment>
    }`,
  })
  const mesh = new T.Mesh(geometry, material)
  mesh.frustumCulled = false
  mesh.renderOrder = kind === 'light' ? 3 : loop ? 0 : 1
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
