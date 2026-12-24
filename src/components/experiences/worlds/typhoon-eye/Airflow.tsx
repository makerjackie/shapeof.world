import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef, type RefObject } from 'react'
import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, DoubleSide, Group, NormalBlending, ShaderMaterial, Vector2, Vector3 } from 'three'
import { worldPrefersReducedMotion } from '~/lib/world-motion'
import { heatLoop, loopLeg, parcelTurn, smooth, windAt } from './model'
import { cutTall, type Live } from './Scene'

const cold = new Color('#8eddff'), mild = new Color('#fff3dd'), hot = new Color('#ffac42')

function airColor(temperature: number, into: Color) {
  if (temperature > -5) return into.lerpColors(mild, hot, Math.min(1, (temperature + 5) / 32))
  return into.lerpColors(cold, mild, Math.max(0, (temperature + 65) / 60))
}

/** Where a point of the loop stands in the stretched, curved picture. */
function place(radius: number, height: number, angle: number, into: Vector3) {
  return into.set(radius * Math.cos(angle), height * cutTall - radius * radius / 12742, -radius * Math.sin(angle))
}

type Joint = { at: Vector3; color: Color; clock: number; s: number; alpha: number }

/** One line of wind: in over the sea, up around the eye, out along the top. It turns the way the storm turns. */
function windLine(start: number, lane: number): Joint[] {
  const joints: Joint[] = []
  let angle = start, clock = lane * 7
  const steps = 300
  let last = heatLoop(0)
  for (let i = 0; i <= steps; i++) {
    const s = (i / steps) * loopLeg.out
    const here = heatLoop(s)
    const dr = here.radius - last.radius, dh = here.height - last.height
    if (here.stage === 'sea') angle += -dr / (here.radius * 0.5)
    else if (here.stage === 'wall') angle += (dh / 14) * 5.2 * (1 - 0.6 * smooth(10, 14.5, here.height))
    // Far out the air above spreads and turns less and less.
    else angle += (dr / (here.radius * 0.6)) * Math.max(-0.2, 1 - (here.radius - 30) / 70)
    // Lines keep a little apart, and slide between lanes without a kink.
    const inWall = smooth(0.33, 0.42, s) * (1 - smooth(0.56, 0.74, s))
    const radius = here.radius + lane * 2.4 * inWall
    const height = here.height + lane * (0.3 * (1 - smooth(0.3, 0.4, s)) + 0.8 * smooth(0.56, 0.74, s))
    clock += Math.hypot(dr, dh * 2.5) / (14 + 40 * (windAt(here.radius) / 75))
    joints.push({ at: place(radius, height, angle, new Vector3()), color: airColor(here.temperature, new Color()), clock, s, alpha: Math.min(1, i / 24, (steps - i) / 40) })
    last = here
  }
  return joints
}

/** Air sinking slowly inside the eye. */
function sinkLine(angle: number, spread: number): Joint[] {
  return Array.from({ length: 60 }, (_, i) => {
    const s = loopLeg.out + 0.001 + (i / 59) * (0.999 - loopLeg.out)
    const here = heatLoop(s)
    return { at: place(here.radius * spread, here.height, angle + i * 0.012, new Vector3()), color: airColor(here.temperature + 4, new Color()), clock: i / 26 + spread * 3 + angle, s, alpha: Math.min(1, i / 10, (59 - i) / 14) }
  })
}

/** The path of the lump the visitor pushes, kept in front of the cut. */
function parcelLine(from: number, to: number): Joint[] {
  return Array.from({ length: 220 }, (_, i) => {
    const s = from + (i / 219) * (to - from)
    const here = heatLoop(s)
    return { at: place(here.radius, here.height, parcelTurn(s), new Vector3()), color: new Color('#ffffff'), clock: 0, s, alpha: Math.min(1, i / 14, (219 - i) / 14) }
  })
}

function ribbons(lines: Joint[][]) {
  const count = lines.reduce((sum, line) => sum + line.length, 0) * 2
  const at = new Float32Array(count * 3), ahead = new Float32Array(count * 3), tone = new Float32Array(count * 4), extra = new Float32Array(count * 3)
  const index: number[] = []
  let k = 0
  for (const line of lines) {
    line.forEach((joint, i) => {
      const next = line[Math.min(line.length - 1, i + 1)].at, before = line[Math.max(0, i - 1)].at
      for (const edge of [1, -1]) {
        joint.at.toArray(at, k * 3)
        ahead.set([joint.at.x + next.x - before.x, joint.at.y + next.y - before.y, joint.at.z + next.z - before.z], k * 3)
        tone.set([joint.color.r, joint.color.g, joint.color.b, joint.alpha], k * 4)
        extra.set([edge, joint.clock, joint.s], k * 3)
        k++
      }
      if (i < line.length - 1) index.push(k - 2, k - 1, k, k - 1, k + 1, k)
    })
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(at, 3))
  geometry.setAttribute('ahead', new BufferAttribute(ahead, 3))
  geometry.setAttribute('tone', new BufferAttribute(tone, 4))
  geometry.setAttribute('extra', new BufferAttribute(extra, 3))
  geometry.setIndex(index)
  return geometry
}

const vertexShader = /* glsl */ `
attribute vec3 ahead, extra; attribute vec4 tone; uniform vec2 uScreen; uniform float uWidth;
varying vec4 vTone; varying vec3 vExtra; varying float vFront;
void main(){
  vec4 a = projectionMatrix*modelViewMatrix*vec4(position,1.), b = projectionMatrix*modelViewMatrix*vec4(ahead,1.);
  vec2 way = (b.xy/b.w-a.xy/a.w)*uScreen; float size = length(way); way = size>1e-5 ? way/size : vec2(1.,0.);
  a.xy += vec2(-way.y,way.x)*extra.x*uWidth/uScreen*a.w*2.;
  // Behind the cut the wind runs inside the cloud, so the line fades away there.
  vFront = smoothstep(-1.5, 7., position.z); vTone = tone; vExtra = extra; gl_Position = a; }`

/** The wind that would fill the half we took away, and the one lump the visitor pushes along. */
export function Airflow({ shown, live }: { shown: boolean; live: RefObject<Live> }) {
  const group = useRef<Group>(null)
  const lump = useRef<Group>(null)
  const fade = useRef(0)
  const size = useThree(state => state.size)
  const calm = useMemo(() => worldPrefersReducedMotion(), [])
  const parts = useMemo(() => {
    const lines: Joint[][] = []
    const many = 22
    for (let i = 0; i < many; i++) lines.push(windLine((i / many) * Math.PI * 2, ((i * 0.618) % 1) * 2 - 1))
    const sinking = Array.from({ length: 7 }, (_, i) => sinkLine(-0.35 - (i / 6) * 2.45, 0.6 + ((i * 0.618) % 1) * 1.1))
    const wind = new ShaderMaterial({
      transparent: true, depthTest: false, depthWrite: false, side: DoubleSide, blending: NormalBlending,
      uniforms: { uScreen: { value: new Vector2(1, 1) }, uWidth: { value: 2.35 }, uTime: { value: 0 }, uFade: { value: 0 } }, vertexShader,
      fragmentShader: /* glsl */ `uniform float uTime, uFade; varying vec4 vTone; varying vec3 vExtra; varying float vFront;
        void main(){ float beat = fract(vExtra.y*.55-uTime); float comet = beat*beat*beat*(1.-smoothstep(.97,1.,beat));
          float alpha = (.26+.74*comet)*vTone.a*vFront*uFade*(1.-smoothstep(.28,1.,abs(vExtra.x))); gl_FragColor = vec4(mix(vTone.rgb,vec3(1.),comet*.68), alpha); }`,
    })
    const path = new ShaderMaterial({
      transparent: true, depthTest: false, depthWrite: false, side: DoubleSide, blending: NormalBlending,
      uniforms: { uScreen: wind.uniforms.uScreen, uWidth: { value: 2.05 }, uAt: { value: 0 }, uFade: { value: 0 } }, vertexShader,
      fragmentShader: /* glsl */ `uniform float uAt, uFade; varying vec4 vTone; varying vec3 vExtra;
        void main(){ float done = 1.-smoothstep(uAt-.002,uAt+.002,vExtra.z); float same = step(${loopLeg.out.toFixed(3)},uAt)==step(${loopLeg.out.toFixed(3)},vExtra.z) ? 1. : 0.;
          gl_FragColor = vec4(vec3(1.), vTone.a*uFade*mix(.24,1.,done*same)*mix(.18,1.,same)*(1.-smoothstep(.3,1.,abs(vExtra.x)))); }`,
    })
    const glow = new ShaderMaterial({
      transparent: true, depthTest: false, depthWrite: false, blending: AdditiveBlending, uniforms: { uColor: { value: new Color() }, uFade: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv*2.-1.; vec4 p = modelViewMatrix*vec4(0.,0.,0.,1.); p.xy += position.xy*length(p.xyz)*.034; gl_Position = projectionMatrix*p; }',
      fragmentShader: 'uniform vec3 uColor; uniform float uFade; varying vec2 vUv; void main(){ float r = length(vUv); float core = 1.-smoothstep(.15,.2,r), ring = 1.-smoothstep(.0,.045,abs(r-.34)); float halo = exp(-r*r*7.)*.5*(1.-smoothstep(.7,1.,r)); vec3 c = uColor*halo+mix(uColor,vec3(1.),.75)*max(core,ring*.8); gl_FragColor = vec4(c*uFade, 1.); }',
    })
    return { air: ribbons([...lines, ...sinking]), way: ribbons([parcelLine(0, loopLeg.out - 1e-4), parcelLine(loopLeg.out + 1e-4, 1)]), wind, path, glow }
  }, [])
  useEffect(() => () => { for (const part of Object.values(parts)) part.dispose() }, [parts])

  useFrame((_, raw) => {
    const delta = Math.min(raw, 0.1)
    fade.current = shown ? 1 - (1 - fade.current) * Math.exp(-delta * 4.5) : 0
    if (!group.current || !lump.current) return
    group.current.visible = fade.current > 0.02
    if (!group.current.visible) return
    const { wind, path, glow } = parts
    wind.uniforms.uScreen.value.set(size.width, size.height)
    if (live.current.playing) wind.uniforms.uTime.value = (wind.uniforms.uTime.value + delta * (calm ? 0.06 : 0.3)) % 1
    const at = live.current.loop, mine = heatLoop(at)
    place(mine.radius, mine.height, parcelTurn(at), lump.current.position)
    airColor(mine.temperature, glow.uniforms.uColor.value)
    path.uniforms.uAt.value = at
    for (const material of [wind, path, glow]) material.uniforms.uFade.value = fade.current
  })

  return (
    <group ref={group} visible={false}>
      <mesh geometry={parts.air} material={parts.wind} frustumCulled={false} renderOrder={1} />
      <mesh geometry={parts.way} material={parts.path} frustumCulled={false} renderOrder={2} />
      <group ref={lump}><mesh material={parts.glow} frustumCulled={false} renderOrder={3}><planeGeometry args={[2, 2]} /></mesh></group>
    </group>
  )
}
