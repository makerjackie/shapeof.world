import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { BackSide, BufferAttribute, BufferGeometry, Color, ShaderMaterial, SphereGeometry, Vector3, type Mesh, type PointsMaterial } from 'three'
import globeUrl from './data/globe.webp?url'
import jiangnanUrl from './data/jiangnan.webp?url'
import { glslGlobe, glslGrid, onGlobe, R } from './geo'
import { useHeights, usePicture, type Live } from './live'
import { insideExperiment } from './model'

const vertex = /* glsl */`
  ${glslGlobe}
  uniform sampler2D uHeight; uniform float uPress, uTall, uBare;
  attribute float aCap; attribute vec2 aLonLat;
  varying vec2 vLonLat; varying vec3 vDir; varying vec3 vWorld; varying float vKm, vCap, vPatch;
  void main() {
    vLonLat = aLonLat; vDir = onGlobe(aLonLat); vCap = aCap; vKm = 0.0; vPatch = 0.0;
    float radius = R;
    #ifdef PATCH
      vec2 t = vec2((aLonLat.x - 25.0) / 125.0, (57.0 - aLonLat.y) / 57.0);
      float km = texture2D(uHeight, t).r;
      vec2 a = min(aLonLat - vec2(25.0, 0.0), vec2(150.0, 57.0) - aLonLat);
      vPatch = smoothstep(0.0, 5.0, min(a.x, a.y));
      vKm = km;
      float press = max(uPress, uBare) * aCap;
      float now = km > 0.5 ? 0.5 + (km - 0.5) * (1.0 - press) : km;
      radius += now * (1.0 - 0.8 * uBare) * KM * uTall * vPatch;
    #else
      radius -= 0.012;
    #endif
    vec4 world = modelMatrix * vec4(vDir * radius, 1.0);
    vWorld = world.xyz;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`
const fragment = /* glsl */`
  ${glslGlobe}
  ${glslGrid}
  uniform sampler2D uGlobe, uAsia, uSlope, uNear, uAnnual, uRain;
  uniform float uAsiaOn, uNearOn, uPress, uBare, uReady, uWet, uDawn; uniform vec3 uSun;
  varying vec2 vLonLat; varying vec3 vDir; varying vec3 vWorld; varying float vKm, vCap, vPatch;
  // Ground colour by yearly rain, from bare sand to wet forest.
  vec3 cover(float mm) {
    vec3 c = mix(vec3(.43, .32, .20), vec3(.28, .215, .11), smoothstep(80., 300., mm));
    c = mix(c, vec3(.165, .155, .065), smoothstep(280., 520., mm));
    c = mix(c, vec3(.078, .10, .032), smoothstep(480., 850., mm));
    c = mix(c, vec3(.042, .068, .02), smoothstep(800., 1300., mm));
    return mix(c, vec3(.024, .048, .013), smoothstep(1300., 2300., mm));
  }
  void main() {
    vec3 up = normalize(vDir), look = normalize(cameraPosition - vWorld);
    vec2 g = vec2(fract((vLonLat.x + 180.0) / 360.0), (vLonLat.y + 90.0) / 180.0);
    vec3 ground = texture2D(uGlobe, g).rgb;
    float shade = 1.0, press = max(uPress, uBare) * vCap;
    #ifdef PATCH
      vec2 t = vec2((vLonLat.x - 25.0) / 125.0, vLonLat.y / 57.0);
      ground = mix(ground, texture2D(uAsia, t).rgb, uAsiaOn);
      vec2 n = clamp((vLonLat - vec2(108.0, 25.0)) / vec2(18.0, 10.0), 0.0, 1.0);
      vec2 edge = smoothstep(vec2(0.0), vec2(.12), n) * smoothstep(vec2(0.0), vec2(.12), 1.0 - n);
      float near = edge.x * edge.y * uNearOn;
      ground = mix(ground, texture2D(uNear, n).rgb, near);
      // Slopes east and north, stored as signed square roots.
      vec2 s = vec2(texture2D(uSlope, vec2(t.x, 0.5 + 0.5 * t.y)).r, texture2D(uSlope, vec2(t.x, 0.5 * t.y)).r) * 2.0 - 1.004;
      s = sign(s) * s * s * 0.12 * 13.0;
      s *= uAsiaOn * vPatch * (1.0 - near * 0.85) * (1.0 - press * smoothstep(0.35, 0.7, vKm)) * (1.0 - uBare);
      shade = (dot(vec3(-s, 1.0), normalize(vec3(-0.62, 0.42, 0.62))) / length(vec3(s, 1.0))) / 0.633;
      shade = clamp(shade, 0.18, 2.1);
    #endif
    float bright = max(ground.r, ground.g);
    float land = max(smoothstep(-.0009, .0018, bright - ground.b) * smoothstep(.0012, .004, bright), smoothstep(.03, .06, bright));
    // Press the mountains down and the ground turns to what the new rain would grow.
    vec2 annual = smoothGrid(uAnnual, vLonLat).rg; annual *= annual * 4000.0;
    float known = gridInside(vLonLat) * uReady;
    vec3 grown = cover(annual.y);
    vec3 tint = clamp(grown / cover(annual.x), vec3(.45), vec3(2.1)), changed = ground * mix(tint, vec3(dot(tint, vec3(.34))), .35);
    float risen = smoothstep(.7, 2.8, vKm) * vCap;
    changed = mix(changed, grown * mix(1.0, clamp(dot(ground, vec3(.36)) / .16, .6, 1.5), .28), risen);
    land = max(land, risen * uPress * known);
    ground = mix(ground, changed, uPress * known * (1.0 - uBare));
    // The run without any mountains on Earth: dry belt drawn by eye from figure 3c of Liu et al. (2015).
    float lon = vLonLat.x > 180. ? vLonLat.x - 360. : vLonLat.x, lat = vLonLat.y;
    float west = smoothstep(-20., -16., lon);
    float semi = west * smoothstep(17.5, 21.5, lat + 0.02 * max(0., lon - 60.) * -1.) * (1. - smoothstep(37., 41., lat)) * (1. - smoothstep(121., 125., lon));
    float close = smoothstep(84., 110., lon) * 6.5;
    float arid = west * smoothstep(21.5 + close, 25. + close, lat) * (1. - smoothstep(35. - close, 38. - close * .8, lat)) * (1. - smoothstep(104., 112., lon));
    vec3 dust = mix(vec3(.215, .19, .075), vec3(.47, .33, .19), arid) * clamp(.72 + bright * 1.3, .7, 1.2);
    ground = mix(ground, dust, semi * uBare * 0.93);
    ground = pow(ground, vec3(.9)) * (1.3 + .25 * uNearOn) * shade;
    // Falling rain leaves the ground darker and bluer.
    float wet = smoothGrid(uRain, vLonLat).r; wet = smoothstep(2.0, 11.0, wet * wet * 30.0) * gridInside(vLonLat) * uReady * uWet;
    ground = mix(ground, ground * vec3(.42, .62, .8) + vec3(.0, .012, .03), wet * .8);
    vec3 sea = mix(vec3(.006, .026, .06), vec3(.012, .06, .115), pow(1.0 - max(0.0, dot(up, look)), 2.0));
    sea += vec3(.5, .62, .7) * pow(max(0.0, dot(reflect(-uSun, up), look)), 90.0) * .07;
    sea = mix(sea, sea + vec3(.0, .02, .045), wet);
    vec3 color = mix(sea, ground, land);
    float day = dot(up, uSun);
    color *= mix(0.03, 1.0, smoothstep(-0.12, 0.42, day)) * vec3(1.03, 1.0, .97);
    float rim = pow(1.0 - max(0.0, dot(up, look)), 3.2);
    color *= mix(vec3(1.0), vec3(1.22, 1.06, .90), uDawn);
    // far ground sinks into the morning air
    color = mix(color, vec3(.40, .25, .16), uDawn * pow(1.0 - max(0.0, dot(up, look)), 6.5) * .7);
    color += vec3(.10, .27, .58) * rim * smoothstep(-0.25, 0.4, day) * .85 * (1.0 - .75 * uDawn);
    gl_FragColor = vec4(color, 1.0);
    #include <colorspace_fragment>
  }
`

function gridGeometry(west: number, east: number, south: number, north: number, across: number, down: number, cap: boolean) {
  const lonLat = new Float32Array((across + 1) * (down + 1) * 2), caps = new Float32Array((across + 1) * (down + 1))
  const index = new Uint32Array(across * down * 6)
  let k = 0
  for (let y = 0; y <= down; y += 1) for (let x = 0; x <= across; x += 1) {
    const i = y * (across + 1) + x, lon = west + (east - west) * x / across, lat = north - (north - south) * y / down
    lonLat[i * 2] = lon; lonLat[i * 2 + 1] = lat; caps[i] = cap && insideExperiment(lon, lat) ? 1 : 0
    if (x < across && y < down) { const b = i + across + 1; index.set([i, b, i + 1, b, b + 1, i + 1], k); k += 6 }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(lonLat.length / 2 * 3), 3))
  geometry.setAttribute('aLonLat', new BufferAttribute(lonLat, 2))
  geometry.setAttribute('aCap', new BufferAttribute(caps, 1))
  geometry.setIndex(new BufferAttribute(index, 1))
  return geometry
}

export function Ground({ live, small, near, wet }: { live: Live; small: boolean; near: boolean; wet: number }) {
  const heights = useHeights()
  const globe = usePicture(globeUrl, true)
  const asia = usePicture('/assets/no-tibet/v1/asia.webp', true)
  const slope = usePicture('/assets/no-tibet/v1/slope.webp', false)
  const close = usePicture(near ? jiangnanUrl : null, true)

  const uniforms = useMemo(() => ({
    uGlobe: { value: globe.texture }, uAsia: { value: asia.texture }, uSlope: { value: slope.texture }, uNear: { value: close.texture },
    uHeight: { value: null as unknown }, uAnnual: { value: live.annual }, uRain: { value: live.rain },
    uAsiaOn: { value: 0 }, uNearOn: { value: 0 }, uPress: { value: 0 }, uBare: { value: 0 }, uTall: { value: 26 }, uReady: { value: 0 }, uWet: { value: 1 }, uDawn: { value: 0 }, uSun: { value: live.sun },
  // The pictures are filled in below as they arrive.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [live])
  const [whole, patch] = useMemo(() => [
    new ShaderMaterial({ uniforms, vertexShader: vertex, fragmentShader: fragment }),
    new ShaderMaterial({ uniforms, vertexShader: vertex, fragmentShader: fragment, defines: { PATCH: '' } }),
  ], [uniforms])
  const wholeGeometry = useMemo(() => gridGeometry(-180, 180, -90, 90, 160, 80, false), [])
  const patchGeometry = useMemo(() => small ? gridGeometry(25, 150, 0, 57, 460, 210, true) : gridGeometry(25, 150, 0, 57, 900, 410, true), [small])
  useEffect(() => () => { whole.dispose(); patch.dispose(); wholeGeometry.dispose() }, [whole, patch, wholeGeometry])
  useEffect(() => () => patchGeometry.dispose(), [patchGeometry])

  useFrame((_, delta) => {
    const u = uniforms
    u.uGlobe.value = globe.texture; u.uAsia.value = asia.texture; u.uSlope.value = slope.texture; u.uNear.value = close.texture
    if (heights) u.uHeight.value = heights.texture
    const ease = 1 - Math.exp(-delta * 3)
    u.uAsiaOn.value += ((asia.ready && slope.ready ? 1 : 0) - u.uAsiaOn.value) * ease
    u.uNearOn.value = close.ready ? u.uNearOn.value + (1 - u.uNearOn.value) * ease : 0
    u.uPress.value = live.press; u.uBare.value = live.bare; u.uTall.value = live.tall; u.uReady.value = live.ready; u.uDawn.value = live.dawn; u.uWet.value += (wet - u.uWet.value) * ease
  })

  return (
    <>
      <mesh geometry={wholeGeometry} material={whole} frustumCulled={false} />
      {heights && <mesh geometry={patchGeometry} material={patch} frustumCulled={false} />}
      <Air live={live} />
    </>
  )
}

/** The thin blue edge of the atmosphere. */
function Air({ live }: { live: Live }) {
  const geometry = useMemo(() => new SphereGeometry(R * 1.075, 96, 48), [])
  const material = useMemo(() => new ShaderMaterial({
    side: BackSide, transparent: true, depthWrite: false,
    uniforms: { uSun: { value: live.sun }, uColor: { value: new Color('#4c9dff') }, uDawn: { value: 0 } },
    vertexShader: 'varying vec3 vN; varying vec3 vW; void main() { vN = normalize(position); vW = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec3 vN; varying vec3 vW; uniform vec3 uSun; uniform vec3 uColor; uniform float uDawn;
      void main() {
        vec3 ray = normalize(vW - cameraPosition);
        float miss = length(cross(cameraPosition, ray)) / ${R.toFixed(1)};
        float glow = pow(clamp(1.0 - (miss - 1.0) / 0.075, 0.0, 1.0), 3.4);
        gl_FragColor = vec4(mix(uColor, vec3(1.0, .72, .46), uDawn * .85), glow * .85 * smoothstep(-.45, .5, dot(vN, uSun)));
        #include <colorspace_fragment>
      }`,
  }), [live])
  useEffect(() => () => { geometry.dispose(); material.dispose() }, [geometry, material])
  useFrame(() => { material.uniforms.uDawn!.value = live.dawn })
  return <mesh geometry={geometry} material={material} renderOrder={-1} />
}

/** Seen from low down, the sky over the edge of the Earth is morning air instead of black space. */
export function Dawn({ live }: { live: Live }) {
  const geometry = useMemo(() => new SphereGeometry(400, 32, 24), [])
  const material = useMemo(() => new ShaderMaterial({
    side: BackSide, depthWrite: false, depthTest: false, uniforms: { uDawn: { value: 0 }, uSun: { value: live.sun } },
    vertexShader: 'varying vec3 vW; void main() { vW = position + cameraPosition; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0); }',
    fragmentShader: `varying vec3 vW; uniform float uDawn; uniform vec3 uSun;
      void main() {
        vec3 ray = normalize(vW - cameraPosition), down = -normalize(cameraPosition);
        float up = acos(clamp(dot(ray, down), -1.0, 1.0)) - asin(clamp(${R.toFixed(1)} / length(cameraPosition), 0.0, 1.0));
        float toward = pow(max(0.0, dot(ray, uSun) * .5 + .5), 3.0);
        vec3 c = mix(vec3(.95, .50, .24) * (.55 + .9 * toward), vec3(.42, .34, .38), smoothstep(.0, .075, up));
        c = mix(c, vec3(.115, .185, .33), smoothstep(.05, .20, up)); c = mix(c, vec3(.022, .048, .115), smoothstep(.16, .62, up));
        gl_FragColor = vec4(mix(vec3(.0009, .0018, .004), c, uDawn), 1.0);
        #include <colorspace_fragment>
      }`,
  }), [live])
  useEffect(() => () => { geometry.dispose(); material.dispose() }, [geometry, material])
  // Not transparent: it has to be painted before the Earth, or it would cover the ground.
  const sky = useRef<Mesh>(null)
  useFrame(() => { material.uniforms.uDawn!.value = live.dawn; if (sky.current) sky.current.visible = live.dawn > .005 })
  return <mesh ref={sky} geometry={geometry} material={material} frustumCulled={false} renderOrder={-2} />
}

export function Stars({ live }: { live: Live }) {
  const geometry = useMemo(() => {
    const at = new Float32Array(1500 * 3), v = new Vector3()
    let seed = 7
    const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 }
    for (let i = 0; i < 1500; i += 1) v.set(random() - .5, random() - .5, random() - .5).normalize().multiplyScalar(300).toArray(at, i * 3)
    const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(at, 3)); return g
  }, [])
  useEffect(() => () => geometry.dispose(), [geometry])
  const look = useRef<PointsMaterial>(null)
  useFrame(() => { if (look.current) look.current.opacity = .55 * (1 - live.dawn) })
  return <points geometry={geometry}><pointsMaterial ref={look} size={1.3} sizeAttenuation={false} color="#a9bdd6" transparent opacity={0.55} /></points>
}
