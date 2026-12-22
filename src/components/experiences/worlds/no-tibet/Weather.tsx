import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import { BufferAttribute, BufferGeometry, DataTexture, FloatType, InstancedBufferAttribute, InstancedBufferGeometry, LinearFilter, LinearMipmapLinearFilter, NearestFilter, PlaneGeometry, RepeatWrapping, RGBAFormat, ShaderMaterial } from 'three'
import { glslGlobe, glslGrid } from './geo'
import type { Live } from './live'
import { GRID, windAt } from './model'

/** A tile of cloud noise that repeats without a seam. */
function noiseTile(size = 256) {
  let seed = 11
  const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 }
  const out = new Float32Array(size * size * 2)
  for (const channel of [0, 1]) {
    let gain = 0.5
    for (let cells = channel ? 8 : 4; cells <= 128; cells *= 2) {
      const lattice = Array.from({ length: cells * cells }, random)
      for (let y = 0; y < size; y += 1) for (let x = 0; x < size; x += 1) {
        const px = x / size * cells, py = y / size * cells, i = Math.floor(px), j = Math.floor(py)
        const s = (t: number) => t * t * t * (t * (t * 6 - 15) + 10), fx = s(px - i), fy = s(py - j)
        const at = (a: number, b: number) => lattice[((b % cells) * cells) + (a % cells)]!
        out[(y * size + x) * 2 + channel] += gain * ((at(i, j) * (1 - fx) + at(i + 1, j) * fx) * (1 - fy) + (at(i, j + 1) * (1 - fx) + at(i + 1, j + 1) * fx) * fy)
      }
      gain *= 0.52
    }
  }
  const px = new Uint8Array(size * size * 4)
  for (const channel of [0, 1]) {
    let low = Infinity, high = -Infinity
    for (let i = channel; i < out.length; i += 2) { low = Math.min(low, out[i]!); high = Math.max(high, out[i]!) }
    for (let i = 0; i < size * size; i += 1) px[i * 4 + channel] = (out[i * 2 + channel]! - low) / (high - low) * 255
  }
  const t = new DataTexture(px, size, size, RGBAFormat)
  t.wrapS = t.wrapT = RepeatWrapping; t.magFilter = LinearFilter; t.minFilter = LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true
  return t
}

const LAYERS = 5
export function Clouds({ live, small, amount }: { live: Live; small: boolean; amount: number }) {
  const noise = useMemo(() => noiseTile(), [])
  const geometry = useMemo(() => {
    const plane = new PlaneGeometry(1, 1, 96, 54), g = new InstancedBufferGeometry()
    g.setAttribute('position', plane.getAttribute('position')); g.setIndex(plane.index)
    const layers = small ? 3 : LAYERS
    g.setAttribute('aLayer', new InstancedBufferAttribute(Float32Array.from({ length: layers }, (_, i) => i / (layers - 1)), 1)); g.instanceCount = layers
    return g
  }, [small])
  const material = useMemo(() => new ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uRain: { value: live.rain }, uNoise: { value: noise }, uTime: { value: 0 }, uTall: { value: 26 }, uAmount: { value: 0 }, uSun: { value: live.sun }, uDense: { value: small ? 1.5 : 1 } },
    vertexShader: /* glsl */`
      ${glslGlobe}
      attribute float aLayer; uniform float uTall; varying vec2 vLonLat; varying float vLayer; varying vec3 vDir;
      void main() {
        vLonLat = vec2(95.0, 25.0) + position.xy * vec2(130.0, 70.0); vLayer = aLayer; vDir = onGlobe(vLonLat);
        gl_Position = projectionMatrix * viewMatrix * vec4(vDir * (R + (6.2 + aLayer * 3.4) * KM * uTall), 1.0);
      }`,
    fragmentShader: /* glsl */`
      ${glslGlobe}
      ${glslGrid}
      uniform sampler2D uRain, uNoise; uniform float uTime, uAmount, uDense; uniform vec3 uSun;
      varying vec2 vLonLat; varying float vLayer; varying vec3 vDir;
      float puff(vec2 p) {
        float a = texture2D(uNoise, p * vec2(.021, .025) + vec2(uTime * -.0016, uTime * .0005)).r;
        float b = texture2D(uNoise, p * vec2(.071, .083) + vec2(uTime * -.0042, -uTime * .001)).g;
        return a * .62 + b * .38;
      }
      void main() {
        vec2 bend = (texture2D(uNoise, vLonLat * .017 + 3.).rg - .5) * 3.4;
        float r = smoothGrid(uRain, vLonLat + bend).r; r *= r * 30.0;
        float cover = 1.0 - exp(-max(0.0, r - .9) / 5.2);
        float n = puff(vLonLat), lit = n - puff(vLonLat + vec2(-.55, .5));
        float dense = cover * .92 + (n - .5) * 1.75 - .46 - vLayer * .30;
        float alpha = smoothstep(0.0, .42, dense) * gridInside(vLonLat) * uAmount;
        if (alpha < .004) discard;
        float glow = clamp(.62 + vLayer * .3 + lit * 2.1 - cover * .12, .32, 1.08);
        vec3 color = mix(vec3(.30, .40, .53), vec3(.98, .985, 1.0), glow) * mix(.05, 1.0, smoothstep(-.1, .4, dot(vDir, uSun)));
        gl_FragColor = vec4(color, min(.9, alpha * .31 * uDense));
        #include <colorspace_fragment>
      }`,
  }), [live, noise, small])
  useEffect(() => () => { geometry.dispose(); material.dispose() }, [geometry, material])
  useEffect(() => () => noise.dispose(), [noise])
  useFrame((_, delta) => {
    const u = material.uniforms
    u.uTime!.value = live.time; u.uTall!.value = live.tall
    u.uAmount!.value += (amount * live.ready - u.uAmount!.value) * (1 - Math.exp(-delta * 3))
  })
  return <mesh geometry={geometry} material={material} frustumCulled={false} renderOrder={4} />
}

export function Rain({ live, small, amount }: { live: Live; small: boolean; amount: number }) {
  const geometry = useMemo(() => {
    const count = small ? 9000 : 26000, at = new Float32Array(count * 6), seed = new Float32Array(count * 2)
    let s = 5
    const random = () => { s = (s * 16807) % 2147483647; return s / 2147483647 }
    for (let i = 0; i < count; i += 1) {
      const lon = 32 + random() * 126, lat = -8 + random() * 66
      at.set([lon, lat, 0, lon, lat, 1], i * 6); const value = random(); seed.set([value, value], i * 2)
    }
    const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(at, 3)); g.setAttribute('aSeed', new BufferAttribute(seed, 1)); return g
  }, [small])
  const material = useMemo(() => new ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uRain: { value: live.rain }, uTime: { value: 0 }, uTall: { value: 26 }, uAmount: { value: 0 }, uFull: { value: small ? 9 : 12 } },
    vertexShader: /* glsl */`
      ${glslGlobe}
      ${glslGrid}
      attribute float aSeed; uniform sampler2D uRain; uniform float uTime, uTall, uAmount, uFull; varying float vAlpha;
      void main() {
        float r = texture2D(uRain, gridUv(position.xy)).r; r *= r * 30.0;
        float chance = fract(aSeed * 91.7), on = step(chance, max(0.0, r - 1.4) / uFull);
        float fall = fract(aSeed * 13.3 - uTime * (.55 + .3 * aSeed));
        float km = mix(.1, 6.6, clamp(fall + position.z * .2, 0.0, 1.0));
        vAlpha = on * uAmount * gridInside(position.xy) * mix(.12, .75, position.z);
        vec3 dir = onGlobe(position.xy); vAlpha *= smoothstep(.12, .5, dot(dir, normalize(cameraPosition - dir * R)));
        gl_Position = on < .5 ? vec4(2., 2., 2., 1.) : projectionMatrix * viewMatrix * vec4(onGlobe(position.xy) * (R + km * KM * uTall), 1.0);
      }`,
    fragmentShader: 'varying float vAlpha; void main() { gl_FragColor = vec4(.60, .85, 1.0, vAlpha); }',
  }), [live, small])
  useEffect(() => () => { geometry.dispose(); material.dispose() }, [geometry, material])
  useFrame((_, delta) => {
    const u = material.uniforms
    u.uTime!.value = live.time; u.uTall!.value = live.tall
    u.uAmount!.value += (amount * live.ready - u.uAmount!.value) * (1 - Math.exp(-delta * 3))
  })
  return <lineSegments geometry={geometry} material={material} frustumCulled={false} renderOrder={3} />
}

/** Threads of air at 1.5 km that follow the simulated wind. */
const TRAIL = 26
export function Wind({ live, small, amount }: { live: Live; small: boolean; amount: number }) {
  const count = small ? 900 : 2200
  const state = useMemo(() => {
    const trail = new Float32Array(count * TRAIL * 4)
    const texture = new DataTexture(trail, count, TRAIL, RGBAFormat, FloatType)
    texture.minFilter = texture.magFilter = NearestFilter; texture.needsUpdate = true
    const lon = new Float32Array(count), lat = new Float32Array(count), age = new Float32Array(count)
    for (let i = 0; i < count; i += 1) { lon[i] = 32 + Math.random() * 126; lat[i] = -8 + Math.random() * 66; age[i] = Math.random() * 5 }
    return { trail, texture, lon, lat, age, head: 0, clock: 0 }
  }, [count])
  const geometry = useMemo(() => {
    const at = new Float32Array(count * (TRAIL - 1) * 6)
    let k = 0
    for (let i = 0; i < count; i += 1) for (let s = 0; s < TRAIL - 1; s += 1) for (const end of [0, 1]) { at[k] = i; at[k + 1] = s; at[k + 2] = end; k += 3 }
    const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(at, 3)); return g
  }, [count])
  const material = useMemo(() => new ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uTrail: { value: state.texture }, uHead: { value: 0 }, uTall: { value: 26 }, uAmount: { value: 0 }, uPress: { value: 0 } },
    vertexShader: /* glsl */`
      ${glslGlobe}
      uniform sampler2D uTrail; uniform float uHead, uTall, uAmount; varying float vAlpha; varying float vSouth;
      vec4 at(float back) { return texelFetch(uTrail, ivec2(int(position.x), int(mod(uHead - back + ${TRAIL}.0, ${TRAIL}.0))), 0); }
      void main() {
        vec4 a = at(position.y), b = at(position.y + 1.0), p = position.z < .5 ? a : b;
        float whole = step(abs(a.x - b.x) + abs(a.y - b.y), 3.0) * a.z * b.z;
        float back = (position.y + position.z) / ${(TRAIL - 1).toFixed(1)};
        vAlpha = whole * pow(1.0 - back, 1.5) * uAmount; vSouth = p.w;
        gl_Position = whole < .001 ? vec4(2., 2., 2., 1.) : projectionMatrix * viewMatrix * vec4(onGlobe(p.xy) * (R + 1.7 * KM * uTall), 1.0);
      }`,
    fragmentShader: /* glsl */`
      varying float vAlpha; varying float vSouth;
      void main() { gl_FragColor = vec4(mix(vec3(.80, .87, .96), vec3(1.0, .80, .46), smoothstep(.5, 5.0, vSouth)), vAlpha); }`,
  }), [state])
  useEffect(() => () => { geometry.dispose(); material.dispose(); state.texture.dispose() }, [geometry, material, state])

  useFrame((_, delta) => {
    const u = material.uniforms, s = state
    u.uTall!.value = live.tall
    u.uAmount!.value += (amount * live.ready - u.uAmount!.value) * (1 - Math.exp(-delta * 3))
    s.clock += Math.min(delta, .1)
    if (s.clock < 1 / 40) return
    const dt = Math.min(s.clock, .06); s.clock = 0
    s.head = (s.head + 1) % TRAIL
    const row = s.head * count * 4
    for (let i = 0; i < count; i += 1) {
      s.age[i]! -= dt
      let wind = s.age[i]! > 0 ? windAt(live.weather, s.lon[i]!, s.lat[i]!) : null, fresh = 0
      if (!wind) {
        s.lon[i] = GRID.west + 2 + Math.random() * 126; s.lat[i] = GRID.south + 2 + Math.random() * 66; s.age[i] = 2.5 + Math.random() * 3.5
        wind = [0, 0]; fresh = 1
      }
      s.lon[i]! += wind[0] * dt * .62 / Math.max(.35, Math.cos(s.lat[i]! * Math.PI / 180)); s.lat[i]! += wind[1] * dt * .62
      const speed = Math.hypot(wind[0], wind[1])
      s.trail[row + i * 4] = s.lon[i]!; s.trail[row + i * 4 + 1] = s.lat[i]!
      s.trail[row + i * 4 + 2] = fresh ? 0 : Math.min(1, .25 + speed / 9) * Math.min(1, s.age[i]! / .6); s.trail[row + i * 4 + 3] = wind[1]
    }
    s.texture.needsUpdate = true; u.uHead!.value = s.head
  })
  return <lineSegments geometry={geometry} material={material} frustumCulled={false} renderOrder={5} />
}
