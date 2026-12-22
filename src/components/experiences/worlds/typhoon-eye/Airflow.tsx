import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef, type RefObject } from 'react'
import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, DoubleSide, Group, NormalBlending, ShaderMaterial } from 'three'
import { heatLoop, smooth } from './model'
import { cutTall, type Live } from './Scene'

const trails = 150, joints = 14
const cold = new Color('#8fc4ff'), mild = new Color('#fff3dd'), hot = new Color('#ff9a3d')

function airColor(temperature: number, into: Color) {
  if (temperature > -5) return into.lerpColors(mild, hot, Math.min(1, (temperature + 5) / 32))
  return into.lerpColors(cold, mild, Math.max(0, (temperature + 65) / 60))
}

/** Air moving on the cut face, coloured by its temperature, and the one lump the visitor pushes along. */
export function Airflow({ shown, live }: { shown: boolean; live: RefObject<Live> }) {
  const group = useRef<Group>(null)
  const lump = useRef<Group>(null)
  const fade = useRef(0)
  const color = useMemo(() => new Color(), [])
  const flow = useMemo(() => {
    const vertices = trails * joints * 2
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(vertices * 3), 3))
    geometry.setAttribute('edge', new BufferAttribute(new Float32Array(vertices).map((_, i) => (i % 2 ? -1 : 1)), 1))
    geometry.setAttribute('tone', new BufferAttribute(new Float32Array(vertices * 4), 4))
    const index: number[] = []
    for (let i = 0; i < trails; i++) for (let j = 0; j < joints - 1; j++) {
      const a = (i * joints + j) * 2
      index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
    }
    geometry.setIndex(index)
    const material = new ShaderMaterial({
      transparent: true, depthTest: false, depthWrite: false, side: DoubleSide, blending: NormalBlending,
      vertexShader: 'attribute vec4 tone; attribute float edge; varying vec4 vTone; varying float vEdge; void main(){ vTone = tone; vEdge = edge; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: 'varying vec4 vTone; varying float vEdge; void main(){ gl_FragColor = vec4(vTone.rgb, vTone.a*smoothstep(1.,.35,abs(vEdge))); }',
    })
    const seeds = Array.from({ length: trails }, (_, i) => {
      const inEye = i % 9 === 0
      return { side: i % 2 ? 1 : -1, at: inEye ? 0.82 + Math.random() * 0.18 : Math.random() * 0.82, inEye, lane: Math.random() * 2 - 1, pace: 0.8 + Math.random() * 0.4 }
    })
    return { geometry, material, seeds }
  }, [])
  const glow = useMemo(() => new ShaderMaterial({
    transparent: true, depthTest: false, depthWrite: false, blending: AdditiveBlending, uniforms: { uColor: { value: new Color() }, uFade: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv*2.-1.; vec4 p = modelViewMatrix*vec4(0.,0.,0.,1.); p.xy += position.xy*length(p.xyz)*.03; gl_Position = projectionMatrix*p; }',
    fragmentShader: 'uniform vec3 uColor; uniform float uFade; varying vec2 vUv; void main(){ float r = length(vUv); float core = smoothstep(.2,.15,r), ring = smoothstep(.045,.0,abs(r-.34)); float halo = exp(-r*r*7.)*.38*smoothstep(1.,.7,r); vec3 c = uColor*halo+mix(uColor,vec3(1.),.75)*max(core,ring*.8); gl_FragColor = vec4(c*uFade, 1.); }',
  }), [])
  useEffect(() => () => { flow.geometry.dispose(); flow.material.dispose(); glow.dispose() }, [flow, glow])

  useFrame((_, raw) => {
    const delta = Math.min(raw, 0.1)
    fade.current += ((shown ? 1 : 0) - fade.current) * (1 - Math.exp(-delta * 3))
    if (!group.current || !lump.current) return
    group.current.visible = fade.current > 0.02
    if (!group.current.visible) return
    const position = flow.geometry.getAttribute('position') as BufferAttribute, tone = flow.geometry.getAttribute('tone') as BufferAttribute
    flow.seeds.forEach((seed, i) => {
      const [from, to] = seed.inEye ? [0.82, 1] : [0, 0.82]
      seed.at += delta * (seed.inEye ? 0.02 : 0.05) * seed.pace
      if (seed.at > to) seed.at = from
      const length = seed.inEye ? 0.02 : 0.034
      for (let j = 0; j < joints; j++) {
        const at = seed.at - (j / (joints - 1)) * length
        const inside = at >= from
        const here = heatLoop(Math.max(from, at)), next = heatLoop(Math.min(to - 1e-4, Math.max(from, at) + 0.002))
        const s = Math.max(from, at)
        const across = seed.inEye ? 3.4 : 2.6 * smooth(0.3, 0.42, s) * (1 - smooth(0.56, 0.68, s))
        const above = seed.inEye ? 0 : 0.35 * (1 - smooth(0.28, 0.4, s)) + 0.95 * smooth(0.58, 0.7, s)
        const shiftR = seed.lane * across, shiftH = seed.lane * above
        const x = (here.radius + shiftR) * seed.side, y = (here.height + shiftH) * cutTall
        let dx = (next.radius - here.radius) * seed.side, dy = (next.height - here.height) * cutTall
        const size = Math.hypot(dx, dy) || 1
        dx /= size; dy /= size
        const half = 0.85 * (1 - 0.8 * (j / joints))
        const edge = Math.min(1, (at - from) / 0.03, (to - at) / 0.03)
        const alpha = inside ? fade.current * 0.85 * (1 - j / joints) * Math.max(0, edge) : 0
        airColor(here.temperature, color)
        const k = (i * joints + j) * 2
        position.setXYZ(k, x - dy * half, y + dx * half, 0.6); position.setXYZ(k + 1, x + dy * half, y - dx * half, 0.6)
        tone.setXYZW(k, color.r, color.g, color.b, alpha); tone.setXYZW(k + 1, color.r, color.g, color.b, alpha)
      }
    })
    position.needsUpdate = true; tone.needsUpdate = true
    const mine = heatLoop(live.current.loop)
    lump.current.position.set(mine.radius, mine.height * cutTall, 1)
    airColor(mine.temperature, glow.uniforms.uColor.value)
    glow.uniforms.uFade.value = fade.current
  })

  return (
    <group ref={group} visible={false}>
      <mesh geometry={flow.geometry} material={flow.material} frustumCulled={false} renderOrder={1} />
      <group ref={lump}><mesh material={glow} frustumCulled={false} renderOrder={2}><planeGeometry args={[2, 2]} /></mesh></group>
    </group>
  )
}
