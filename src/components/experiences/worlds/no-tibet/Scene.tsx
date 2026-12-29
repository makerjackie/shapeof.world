import { Html } from '@react-three/drei'
import { Canvas, useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { BufferAttribute, BufferGeometry, Line, LineBasicMaterial, Quaternion, Vector3, type Group, type Mesh } from 'three'
import { onGlobe, R } from './geo'
import { Dawn, Ground, Stars } from './Ground'
import { useLive, type Live, type Wish } from './live'
import { ARID } from './model'
import { Rig, type Shot } from './Rig'
import { Clouds, Curtain, Rain, Wind } from './Weather'

export type Gauge = { id: string; lon: number; lat: number; mm: number; label: string; value: string; tone: 'now' | 'without' | 'other'; quiet?: boolean }
export type Name = { lon: number; lat: number; text: string; value?: string; /** the value asks for a hand */ ask?: boolean }
export type SceneProps = {
  wish: Wish
  shot: Shot
  shotKey: string
  beside: boolean
  drift: boolean
  clouds: number
  wind: number
  near: boolean
  gauges: readonly Gauge[]
  gaugeScale: number
  parallel: boolean
  names: readonly Name[]
  /** Written every frame so the page can show the running month without re-rendering. */
  clock: RefObject<{ month: number; press: number }>
  /** A hand goes down on the plateau (true) or lets go (false). */
  onPlateau?: (down: boolean) => void
  /** Rain over Jiangnan as curtains one can see from the side. */
  curtain: number
}

/** Everything drawn in 3D. Text and buttons stay in the world component. */
export function Scene(props: SceneProps) {
  const [small] = useState(() => typeof window !== 'undefined' && (Math.min(window.innerWidth, window.innerHeight) < 600))
  return (
    <Canvas camera={{ fov: 30, position: [6, 16, 40] }} dpr={[1, small ? 1.75 : 2]} gl={{ antialias: true, powerPreference: 'high-performance' }} flat>
      <color attach="background" args={['#03060d']} />
      <World {...props} small={small} />
    </Canvas>
  )
}

function World({ wish, shot, shotKey, beside, drift, clouds, wind, near, gauges, gaugeScale, parallel, names, clock, onPlateau, curtain, small }: SceneProps & { small: boolean }) {
  const { live, step } = useLive(wish)
  useFrame((_, delta) => { step(delta); clock.current.month = live.month; clock.current.press = live.press }, -1)
  return (
    <>
      <Rig shot={shot} shotKey={shotKey} live={live} beside={beside} drift={drift}
        onTap={() => {}} onHold={onPlateau && ((lon, lat, down) => { if (down && !(lon > 70 && lon < 106 && lat > 25 && lat < 42)) return false; onPlateau(down); return true })} />
      <Stars live={live} />
      <Dawn live={live} />
      <Ground live={live} small={small} near={near} wet={clouds} />
      <Rain live={live} small={small} amount={curtain ? .4 : clouds > 0 ? Math.max(.55, clouds) : 0} />
      <Clouds live={live} small={small} amount={clouds} />
      <Curtain live={live} model={wish.model} amount={curtain} />
      <Wind live={live} small={small} amount={wind} />
      <Parallel shown={parallel} />
      {names.map(name => <PlaceName key={name.text} {...name} />)}
      {gauges.map(gauge => <RainGauge key={gauge.id} gauge={gauge} scale={gaugeScale} live={live} />)}
    </>
  )
}

/** The 30th parallel. */
function Parallel({ shown }: { shown: boolean }) {
  const line = useMemo(() => {
    const at = new Float32Array(361 * 3), v = new Vector3()
    for (let i = 0; i <= 360; i += 1) onGlobe(i - 180, 30, R * 1.012, v).toArray(at, i * 3)
    const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(at, 3))
    return new Line(g, new LineBasicMaterial({ color: '#ffc27a', transparent: true, opacity: 0 }))
  }, [])
  useEffect(() => () => { line.geometry.dispose(); line.material.dispose() }, [line])
  useFrame((_, delta) => {
    line.material.opacity += ((shown ? .95 : 0) - line.material.opacity) * (1 - Math.exp(-delta * 4)); line.visible = line.material.opacity > .01
  })
  return <primitive object={line} />
}

function PlaceName({ lon, lat, text, value, ask }: Name) {
  const at = useMemo(() => onGlobe(lon, lat, R * 1.012), [lon, lat])
  return <Html position={at} center zIndexRange={[1, 0]} style={{ pointerEvents: 'none' }}><div className={ask ? 'nt-name is-ask' : 'nt-name'} data-experience-overlay="true">{text}{value && <b>{value}</b>}</div></Html>
}

const tones = { now: '#58b4ff', without: '#ffb468', other: '#a9c4d6' }
const TOP = 1600
/** A glass tube filled to a year of rain, with a ring where desert begins. */
function RainGauge({ gauge, scale, live }: { gauge: Gauge; scale: number; live: Live }) {
  const group = useRef<Group>(null), water = useRef<Mesh>(null), label = useRef<Group>(null), level = useRef(1)
  const turn = useMemo(() => new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), onGlobe(gauge.lon, gauge.lat, 1)), [gauge.lon, gauge.lat])
  const height = .82 * scale, radius = .062 * scale, color = tones[gauge.tone]
  useFrame((_, delta) => {
    level.current += (gauge.mm - level.current) * (1 - Math.exp(-Math.min(delta, .1) * 3.2))
    const h = Math.max(.004, level.current / TOP) * height
    if (water.current) { water.current.scale.y = h; water.current.position.y = h / 2 }
    if (label.current) label.current.position.y = Math.max(h, height * .16)
    if (group.current) onGlobe(gauge.lon, gauge.lat, R + .0004 * live.tall, group.current.position)
  })
  return (
    <group ref={group} quaternion={turn}>
      <mesh ref={water} renderOrder={6}><cylinderGeometry args={[radius * .86, radius * .86, 1, 28]} /><meshBasicMaterial color={color} transparent opacity={.86} /></mesh>
      {!gauge.quiet && gauge.tone !== 'other' && <mesh position={[0, height / 2, 0]} renderOrder={7}><cylinderGeometry args={[radius, radius, height, 28, 1, true]} /><meshBasicMaterial color="#d9ecff" transparent opacity={.13} depthWrite={false} side={2} /></mesh>}
      <mesh position={[0, ARID / TOP * height, 0]} rotation={[Math.PI / 2, 0, 0]} renderOrder={8}><torusGeometry args={[radius * 1.12, radius * .07, 8, 36]} /><meshBasicMaterial color="#ff6b3d" /></mesh>
      <group ref={label}>
        {!gauge.quiet && (
          <Html center zIndexRange={[1, 0]} style={{ pointerEvents: 'none' }}>
            <div className={`nt-tag is-${gauge.tone}`} data-experience-overlay="true"><b>{gauge.value}</b><span>{gauge.label}</span></div>
          </Html>
        )}
      </group>
    </group>
  )
}
