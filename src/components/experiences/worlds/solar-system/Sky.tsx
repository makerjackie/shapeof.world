/** The real sky: the naked-eye stars where they are, and the Milky Way behind them. */
import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useState, type RefObject } from 'react'
import * as T from 'three'
import type { Pictures } from './textures'

const TILT = 23.4393 * Math.PI / 180
/** Right ascension and declination to the scene, where the plane of the Earth's orbit lies flat and y points north of it. */
function direction(ra: number, dec: number): [number, number, number] {
  const x = Math.cos(dec) * Math.cos(ra), y = Math.cos(dec) * Math.sin(ra), z = Math.sin(dec)
  return [x, -y * Math.sin(TILT) + z * Math.cos(TILT), -(y * Math.cos(TILT) + z * Math.sin(TILT))]
}
export function starGeometry(data: Uint8Array): T.BufferGeometry {
  const n = Math.floor(data.length / 6), position = new Float32Array(n * 3), look = new Float32Array(n * 4), colour = new T.Color()
  for (let i = 0; i < n; i++) {
    const o = i * 6, ra = (data[o] * 256 + data[o + 1]) / 65535 * 2 * Math.PI, dec = ((data[o + 2] * 256 + data[o + 3]) / 65535 - .5) * Math.PI
    const mag = data[o + 4] / 255 * 7.5 - 1.5, bv = data[o + 5] / 255 * 2.4 - .4
    position.set(direction(ra, dec), i * 3)
    const warm = Math.min(1, Math.max(0, (bv + .2) / 1.8))
    colour.setRGB(.72 + .28 * Math.min(1, warm * 2.4), .82 + .1 * Math.sin(warm * 3), 1 - .5 * Math.max(0, warm - .25))
    look.set([colour.r, colour.g, colour.b, mag], i * 4)
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.BufferAttribute(position, 3)); geometry.setAttribute('look', new T.BufferAttribute(look, 4))
  return geometry
}

export function Sky({ group, pictures, radius = 900, power = 1, cruising = false }: { cruising?: boolean; group?: RefObject<T.Group | null>; pictures: Pictures; radius?: number; power?: number }) {
  const gl = useThree(s => s.gl), [stars, setStars] = useState<T.BufferGeometry | null>(null)
  useEffect(() => {
    const stop = new AbortController()
    fetch('/assets/solar-system/v2/stars.bin', { signal: stop.signal }).then(r => { if (!r.ok) throw new Error('stars'); return r.arrayBuffer() })
      .then(b => setStars(starGeometry(new Uint8Array(b)))).catch(() => {})
    return () => stop.abort()
  }, [])
  useEffect(() => () => stars?.dispose(), [stars])
  const band = useMemo(() => new T.ShaderMaterial({
    side: T.BackSide, depthWrite: false, depthTest: false,
    uniforms: { uMap: { value: null }, uReady: { value: 0 }, uPower: { value: power } },
    vertexShader: 'varying vec3 vAt; void main() { vAt = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: /* glsl */`
uniform sampler2D uMap; uniform float uReady, uPower; varying vec3 vAt;
void main() {
  vec3 d = normalize(vAt); float c = ${Math.cos(TILT).toFixed(7)}, s = ${Math.sin(TILT).toFixed(7)};
  vec3 q = vec3(d.x, -d.z * c - d.y * s, -d.z * s + d.y * c);
  vec2 at = vec2(fract(.5 - atan(q.y, q.x) / 6.2831853), .5 - asin(clamp(q.z, -1., 1.)) / 3.14159265);
  vec3 light = textureLod(uMap, at, 0.).rgb;
  light = mix(vec3(dot(light, vec3(.3, .5, .2))), light, .5);
  gl_FragColor = vec4(vec3(.00085, .0014, .0025) + light * (.31 + .69 * light) * vec3(.154, .17, .21) * uReady * uPower, 1.);
  #include <colorspace_fragment>
}` }), [power])
  const points = useMemo(() => new T.ShaderMaterial({
    // Not marked transparent: it has to be drawn before the planets, not after.
    depthWrite: false, depthTest: false, blending: T.AdditiveBlending, uniforms: { uRatio: { value: 1 }, uPower: { value: power } },
    vertexShader: /* glsl */`
attribute vec4 look; uniform float uRatio, uPower; varying vec3 vColour;
void main() {
  float bright = pow(2.512, 2.2 - look.w);
  gl_PointSize = clamp(1.9 + 1.08 * sqrt(bright), 2.2, 7.4) * uRatio;
  vColour = look.rgb * clamp(.12 + .59 * bright, .11, 1.65) * uPower;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
}`,
    fragmentShader: 'varying vec3 vColour; void main() { float d = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(vColour * (exp(-d * d * 6.8) + .034 * exp(-d * d * 1.55)) * (1. - smoothstep(.8, 1., d)), 1.);\n#include <colorspace_fragment>\n}',
  }), [power])
  useEffect(() => () => { band.dispose(); points.dispose() }, [band, points])
  useFrame((_, dt) => {
    const gain = points.uniforms.uPower
    gain.value += ((cruising ? 1.78 : 1) * power - gain.value) * Math.min(1, dt * 2.6)
    points.uniforms.uRatio.value = gl.getPixelRatio() * (1 + .34 * (gain.value / power - 1))
    const map = pictures.get('milky-way-2k.webp')
    if (map) { band.uniforms.uMap.value = map; band.uniforms.uReady.value = Math.min(1, band.uniforms.uReady.value + dt) }
  })
  return (
    <group ref={group}>
      <mesh material={band} renderOrder={-20} frustumCulled={false} scale={radius}><sphereGeometry args={[1, 32, 20]} /></mesh>
      {stars && <points geometry={stars} material={points} renderOrder={-19} frustumCulled={false} scale={radius} />}
    </group>
  )
}
