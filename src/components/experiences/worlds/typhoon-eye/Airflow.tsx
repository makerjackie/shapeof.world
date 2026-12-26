import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef, type RefObject } from 'react'
import { BufferAttribute, BufferGeometry, DoubleSide, Group, NormalBlending, ShaderMaterial, Vector2, Vector3 } from 'three'
import { worldPrefersReducedMotion } from '~/lib/world-motion'
import { heatLoop, loopLeg, parcelTurn, smooth, windAt } from './model'
import type { Live } from './Scene'

/** Where a point of the loop stands on the curved sea. */
function place(radius: number, height: number, angle: number, into: Vector3) {
  return into.set(radius * Math.cos(angle), height - radius * radius / 12742, -radius * Math.sin(angle))
}

type Joint = { at: Vector3; clock: number; s: number; alpha: number }

/** One thread of wind: in over the sea, up around the eye, out along the top. It turns the way the storm turns. */
function windLine(start: number, lane: number): Joint[] {
  const joints: Joint[] = []
  let angle = start, clock = lane * 7
  const steps = 300
  let last = heatLoop(0)
  for (let i = 0; i <= steps; i++) {
    const s = (i / steps) * loopLeg.out
    const here = heatLoop(s)
    const dr = here.radius - last.radius, dh = here.height - last.height
    if (here.stage === 'sea') angle += -dr / (here.radius * 0.36)
    else if (here.stage === 'wall') angle += (dh / 14) * 5.2 * (1 - 0.6 * smooth(10, 14.5, here.height))
    // Far out the air above spreads and turns less and less.
    else angle += (dr / (here.radius * 0.6)) * Math.max(-0.2, 1 - (here.radius - 30) / 40)
    // Threads keep a little apart, and slide between lanes without a kink.
    const inWall = smooth(0.33, 0.42, s) * (1 - smooth(0.56, 0.74, s))
    const radius = here.radius + lane * 2.4 * inWall
    const height = here.height + lane * (0.3 * (1 - smooth(0.3, 0.4, s)) + 0.8 * smooth(0.56, 0.74, s))
    clock += Math.hypot(dr, dh * 2.5) / (10 + 26 * (windAt(here.radius) / 75))
    joints.push({ at: place(radius, height, angle, new Vector3()), clock, s, alpha: Math.min(1, i / 24, (steps - i) / 40) })
    last = here
  }
  return joints
}

/** Air sinking slowly inside the eye. */
function sinkLine(angle: number, spread: number): Joint[] {
  return Array.from({ length: 60 }, (_, i) => {
    const s = loopLeg.out + 0.001 + (i / 59) * (0.999 - loopLeg.out)
    const here = heatLoop(s)
    return { at: place(here.radius * spread, here.height, angle + i * 0.012, new Vector3()), clock: i / 26 + spread * 3 + angle, s, alpha: 0.7 * Math.min(1, i / 10, (59 - i) / 14) }
  })
}

/** The way of the lump the visitor follows, in front of the cut. */
function parcelLine(from: number, to: number): Joint[] {
  return Array.from({ length: 260 }, (_, i) => {
    const s = from + (i / 259) * (to - from)
    const here = heatLoop(s)
    return { at: place(here.radius, here.height, parcelTurn(s), new Vector3()), clock: 0, s, alpha: 1 }
  })
}

function ribbons(lines: Joint[][]) {
  const count = lines.reduce((sum, line) => sum + line.length, 0) * 2
  const at = new Float32Array(count * 3), ahead = new Float32Array(count * 3), extra = new Float32Array(count * 4)
  const index: number[] = []
  let k = 0
  for (const line of lines) {
    line.forEach((joint, i) => {
      const next = line[Math.min(line.length - 1, i + 1)].at, before = line[Math.max(0, i - 1)].at
      for (const edge of [1, -1]) {
        joint.at.toArray(at, k * 3)
        ahead.set([joint.at.x + next.x - before.x, joint.at.y + next.y - before.y, joint.at.z + next.z - before.z], k * 3)
        extra.set([edge, joint.clock, joint.s, joint.alpha], k * 4)
        k++
      }
      if (i < line.length - 1) index.push(k - 2, k - 1, k, k - 1, k + 1, k)
    })
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(at, 3))
  geometry.setAttribute('ahead', new BufferAttribute(ahead, 3))
  geometry.setAttribute('extra', new BufferAttribute(extra, 4))
  geometry.setIndex(index)
  return geometry
}

const vertexShader = /* glsl */ `
attribute vec3 ahead; attribute vec4 extra; uniform vec2 uScreen; uniform float uWidth; varying vec4 vExtra;
void main(){
  vec4 a = projectionMatrix*modelViewMatrix*vec4(position,1.), b = projectionMatrix*modelViewMatrix*vec4(ahead,1.);
  vec2 way = (b.xy/b.w-a.xy/a.w)*uScreen; float size = length(way); way = size>1e-5 ? way/size : vec2(1.,0.);
  a.xy += vec2(-way.y,way.x)*extra.x*uWidth/uScreen*a.w; vExtra = extra; gl_Position = a; }`

/** Glints of moving air around the cut, hidden wherever cloud stands in front, and the one lump the visitor follows. */
export function Airflow({ shown, live }: { shown: boolean; live: RefObject<Live> }) {
  const group = useRef<Group>(null)
  const lump = useRef<Group>(null)
  const fade = useRef(0)
  const size = useThree(state => state.size)
  const calm = useMemo(() => worldPrefersReducedMotion(), [])
  const parts = useMemo(() => {
    const lines: Joint[][] = []
    const many = 64
    for (let i = 0; i < many; i++) lines.push(windLine((i / many) * Math.PI * 2, ((i * 0.618) % 1) * 2 - 1))
    const sinking = Array.from({ length: 9 }, (_, i) => sinkLine(-0.35 - (i / 8) * 2.45, 0.6 + ((i * 0.618) % 1) * 1.1))
    const look = { transparent: true, depthWrite: false, side: DoubleSide, blending: NormalBlending, vertexShader }
    const wind = new ShaderMaterial({
      ...look, depthTest: true,
      uniforms: { uScreen: { value: new Vector2(1, 1) }, uWidth: { value: 2.1 }, uTime: { value: 0 }, uFade: { value: 0 } },
      fragmentShader: /* glsl */ `uniform float uTime, uFade; varying vec4 vExtra;
        void main(){
          float age = fract(vExtra.y*1.26-uTime);
          float tip = smoothstep(.86,.987,age)*(1.-smoothstep(.987,1.,age));
          float tail = smoothstep(.52,.99,age)*(1.-smoothstep(.97,1.,age));
          float edge = 1.-smoothstep(.05,1.,abs(vExtra.x));
          vec3 mist = mix(vec3(1.,.80,.56),vec3(.64,.88,1.),smoothstep(.33,.59,vExtra.z));
          gl_FragColor = vec4(mist, (.52*tip+.22*tail)*vExtra.w*uFade*edge);
        }`,
    })
    // Only a short wake behind the lump, no line drawn ahead of it.
    const path = new ShaderMaterial({
      ...look, depthTest: false,
      uniforms: { uScreen: wind.uniforms.uScreen, uWidth: { value: 7.6 }, uAt: { value: 0 }, uFade: { value: 0 } },
      fragmentShader: /* glsl */ `uniform float uAt, uFade; varying vec4 vExtra;
        void main(){ float behind = uAt-vExtra.z; float same = step(${loopLeg.out.toFixed(3)},uAt)==step(${loopLeg.out.toFixed(3)},vExtra.z) ? 1. : 0.;
          float wake = same*step(0.,behind)*exp(-behind*21.);
          float edge = abs(vExtra.x), core = 1.-smoothstep(.17,.46,edge);
          vec3 ink = mix(vec3(.05,.14,.20),vec3(1.,.69,.32),core);
          gl_FragColor = vec4(ink, uFade*wake*(.6+.4*core)*(1.-smoothstep(.4,1.,edge))); }`,
    })
    const glow = new ShaderMaterial({
      transparent: true, depthTest: false, depthWrite: false, blending: NormalBlending,
      uniforms: { uScreen: wind.uniforms.uScreen, uFade: { value: 0 }, uTime: wind.uniforms.uTime },
      vertexShader: `varying vec2 vUv; uniform vec2 uScreen;
        void main(){
          vUv = uv*2.-1.;
          vec4 centre = projectionMatrix*modelViewMatrix*vec4(0.,0.,0.,1.);
          centre.xy += position.xy*clamp(.063*uScreen.y,41.,55.)/uScreen*centre.w;
          gl_Position = centre;
        }`,
      fragmentShader: `uniform float uFade,uTime; varying vec2 vUv;
        void main(){
          float r = length(vUv);
          float core = 1.-smoothstep(.17,.21,r);
          float rim = 1.-smoothstep(.02,.075,abs(r-.48));
          float glow = .65*(1.-smoothstep(.2,.82,r))+.28*(1.-smoothstep(.13,.35,r));
          float pulse = fract(uTime*2.);
          float halo = (1.-smoothstep(.0,.072,abs(r-(.48+.5*pulse))))*(1.-pulse)*.72;
          vec3 ink = mix(vec3(.10,.059,.045), vec3(1.,.60,.17),max(core,halo));
          ink = mix(ink,vec3(1.,.96,.86),max(rim,1.-smoothstep(.06,.13,r)));
          gl_FragColor = vec4(ink,max(max(glow,core),max(rim,halo))*uFade);
        }`,
    })
    return { air: ribbons([...lines, ...sinking]), way: ribbons([parcelLine(0, loopLeg.out - 1e-4), parcelLine(loopLeg.out + 1e-4, 1)]), wind, path, glow }
  }, [])
  useEffect(() => () => { for (const part of Object.values(parts)) part.dispose() }, [parts])

  useFrame((_, raw) => {
    const delta = Math.min(raw, 0.1)
    fade.current = shown ? 1 - (1 - fade.current) * Math.exp(-delta * 5.2) : 0
    if (!group.current || !lump.current) return
    group.current.visible = fade.current > 0.02
    if (!group.current.visible) return
    const { wind, path, glow } = parts
    wind.uniforms.uScreen.value.set(size.width, size.height)
    if (live.current.ambient) wind.uniforms.uTime.value = (wind.uniforms.uTime.value + delta * (calm ? 0.07 : 0.43)) % 1
    const at = live.current.loop, mine = heatLoop(at)
    place(mine.radius, mine.height, parcelTurn(at), lump.current.position)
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
