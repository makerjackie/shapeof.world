import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as T from 'three'
import { beat, positionPin } from './beat'
import { useHeart } from './Heart'
import type { Wire } from './load'

/** The heart's own wiring, lit where the signal is. Fine lines that branch and taper, a little brighter in front than behind. */
export function Wires() {
  const heart = useHeart()
  const { geometry, material } = useMemo(() => {
    const wide: Record<Wire['kind'], number> = { atrial: .40, his: .76, branch: .56, purkinje: .32 }, P: number[] = [], S: number[] = [], K: number[] = [], N: number[] = [], W: number[] = [], I: number[] = [], sides = 6
    for (const w of heart.wires) {
      // The measured points lie a few millimetres apart; a curve through them takes the corners away.
      const few = w.p.length / 3, n = (few - 1) * 4 + 1, curve = (a: Float32Array) => { const c = new T.CatmullRomCurve3(Array.from({ length: few }, (_, i) => new T.Vector3().fromArray(a, i * 3)), false, 'catmullrom', .5); return Array.from({ length: n }, (_, i) => c.getPoint(i / (n - 1))) }
      const p = curve(w.p), s = curve(w.s), k = curve(w.k), first = P.length / 3, up = new T.Vector3(.3, .2, .93)
      for (let i = 0; i < n; i++) {
        const way = p[Math.min(n - 1, i + 1)].clone().sub(p[Math.max(0, i - 1)]).normalize(), a = new T.Vector3().crossVectors(way, up).normalize(), b = new T.Vector3().crossVectors(way, a), r = wide[w.kind] * (w.kind === 'purkinje' ? 1 - .6 * i / (n - 1) : 1)
        for (let j = 0; j < sides; j++) { const g = j / sides * Math.PI * 2, o = a.clone().multiplyScalar(Math.cos(g)).addScaledVector(b, Math.sin(g)); N.push(o.x, o.y, o.z); o.multiplyScalar(r).add(p[i]); P.push(o.x, o.y, o.z); W.push(w.from + (w.to - w.from) * i / (n - 1)); S.push(s[i].x, s[i].y, s[i].z); K.push(k[i].x, k[i].y, k[i].z) }
        if (i) for (let j = 0; j < sides; j++) { const q = first + (i - 1) * sides + j, r = first + (i - 1) * sides + (j + 1) % sides; I.push(q, r, q + sides, r, r + sides, q + sides) }
      }
    }
    const g = new T.BufferGeometry(), put = (name: string, a: number[], size: number) => g.setAttribute(name, new T.Float32BufferAttribute(a, size)); put('position', P, 3); put('normal', N, 3); put('aSqueeze', S, 3); put('aKick', K, 3); put('aWhen', W, 1); g.setIndex(I)
    const m = new T.ShaderMaterial({
      transparent: true, depthTest: false, depthWrite: false, blending: T.AdditiveBlending, uniforms: { uSqueeze: beat.squeeze, uKick: beat.kick, uNow: beat.now, uShow: beat.wave },
      vertexShader: 'attribute vec3 aSqueeze, aKick; attribute float aWhen; uniform float uSqueeze, uKick; varying float vWhen, vRim, vFront; void main() { vWhen = aWhen; vec3 p = position + aSqueeze * uSqueeze + aKick * uKick; vec4 at = modelViewMatrix * vec4(p, 1.); vFront = smoothstep(-30., 30., dot(p, normalize(cameraPosition))); vRim = abs(normalize(normalMatrix * normal).z); gl_Position = projectionMatrix * at; }',
      fragmentShader: `
uniform float uNow, uShow;
varying float vWhen, vRim, vFront;
void main() {
  float age = uNow - vWhen;
  float leading = exp(-age * age / (age > 0. ? 160. : 8.));
  float trail = smoothstep(0., 4., age) * exp(-max(0., age) / 125.);
  vec3 light = vec3(.087, .077, .054)
    + vec3(.15, .75, 1.1) * trail
    + vec3(1.6, 3.5, 4.2) * leading;
  gl_FragColor = vec4(light * (.45 + .55 * vRim) * mix(.52, 1., vFront) * uShow, 1.);
}`,
    })
    return { geometry: g, material: m }
  }, [heart])
  const group = useRef<T.Group>(null)
  useEffect(() => () => { geometry.dispose(); material.dispose() }, [geometry, material])
  useFrame(() => { if (group.current) group.current.visible = beat.wave.value > .01 })
  return <group ref={group}>
    <mesh geometry={geometry} material={material} renderOrder={4} frustumCulled={false} />
    <NodeLight id="sinus" />
    <NodeLight id="node" />
  </group>
}

/** Light the two actual junctions, in the same frame as their moving labels.
 * The AV delay is shown in amber, the travelling impulse in blue. */
function NodeLight({ id }: { id: 'sinus' | 'node' }) {
  const mesh = useRef<T.Mesh>(null)
  // Keep the shared uniform objects. Passing uniforms through a JSX prop
  // would copy their initial scalar values and leave the junctions dark.
  const material = useMemo(() => new T.ShaderMaterial({
    transparent: true, depthTest: false, depthWrite: false, blending: T.AdditiveBlending,
    uniforms: { uNow: beat.now, uShow: beat.wave, uAV: { value: id === 'node' ? 1 : 0 } },
    vertexShader: `
varying vec2 vOffset;
void main() {
  vOffset = uv * 2. - 1.;
  vec4 here = modelViewMatrix * vec4(0., 0., 0., 1.);
  here.xy += position.xy;
  gl_Position = projectionMatrix * here;
}`,
    fragmentShader: `
uniform float uNow, uShow, uAV;
varying vec2 vOffset;
void main() {
  float time = uNow - 125. * uAV;
  float charging = uAV * smoothstep(40., 58., uNow) * (1. - smoothstep(119., 133., uNow));
  float flash = smoothstep(-5., 0., time) * exp(-max(0., time) / 24.);
  float d = dot(vOffset, vOffset);
  vec3 on = vec3(1.7, 3.2, 4.2) * flash + vec3(2.1, .95, .28) * charging;
  float halo = .30 * exp(-5.3 * d) + .75 * exp(-27. * d) + 2.5 * exp(-155. * d);
  gl_FragColor = vec4(on * halo * uShow, 1.);
}`,
  }), [id])
  useEffect(() => () => material.dispose(), [material])
  useFrame(() => { if (mesh.current) positionPin(mesh.current.position, id) })
  return <mesh ref={mesh} renderOrder={5} material={material} frustumCulled={false}>
    <planeGeometry args={[28, 28]} />
  </mesh>
}
