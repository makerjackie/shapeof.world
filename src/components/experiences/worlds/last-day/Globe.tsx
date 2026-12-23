import { Html } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import { useMemo, useRef, type MutableRefObject } from 'react'
import * as T from 'three'
import { Pin } from '~/components/experiences/world-kit'
import { PLACE_IDS, PLACES, seismicReach, smooth, toVector, type PlaceId } from './model'
import { calmEarth, Planet, SITE, type Earth } from './Planet'
import { Rig, type Pose } from './Rig'
import type { LayerId } from './timeline'

const ORIGIN = new T.Vector3(), STILL = new T.Quaternion()
/** Longitudes the camera travels between while each layer plays. */
const TRAVEL: Record<LayerId, [number, number, number]> = { rock: [-52, 84, 24], stones: [-46, 30, 20], sea: [-58, -8, 14] }

export function Globe({ layer, minutes, progress, tags, crater, onPick, resetKey }: {
  layer: LayerId; minutes: MutableRefObject<number>; progress: MutableRefObject<number>
  tags: Record<PlaceId, string>; crater: string; onPick: (p: PlaceId) => void; resetKey: number
}) {
  const earth = useRef<Earth>({ ...calmEarth() }), shown = useRef(minutes.current), { size } = useThree()
  const show = useRef({ rock: 0, stones: 0, sea: 0 }), lon = useRef(TRAVEL[layer][0]), lat = useRef(TRAVEL[layer][2]), clock = useRef(0)
  useFrame((_, raw) => {
    const delta = Math.min(raw, .05), e = earth.current, t = minutes.current; clock.current += delta; shown.current = t
    for (const id of ['rock', 'stones', 'sea'] as const) show.current[id] = T.MathUtils.damp(show.current[id], id === layer ? 1 : 0, 6, delta)
    const w = show.current
    e.time = clock.current; e.waves = w.rock; e.stones = w.stones; e.seaOn = w.sea; e.cloud = 1 - .45 * Math.max(w.rock, w.sea)
    if (layer === 'rock') { const r = seismicReach(t); e.p = r.p; e.s = r.s; e.l = r.surface }
    if (layer === 'stones') e.grains = t
    if (layer === 'sea') e.sea = t
    e.fire = 5 * Math.exp(-t / 30); e.hole = 80; e.blanket = 340; e.hot = .8
    e.dust = layer === 'sea' ? .5 * smooth(300, 2400, t) : 0
  })
  const pose = (out: Pose, upright: boolean, delta: number) => {
    const [a, b, up] = TRAVEL[layer], k = smooth(.12, 1, progress.current)
    lon.current = T.MathUtils.damp(lon.current, a + (b - a) * k, 2.2, delta); lat.current = T.MathUtils.damp(lat.current, up * (1 - .5 * k), 2.2, delta)
    out.eye.set(...toVector({ lat: lat.current, lon: lon.current })).multiplyScalar(upright ? 6.9 : size.height <= 510 ? 5.4 : 4.35); out.target.set(0, 0, 0); out.fov = 36
    out.x = upright ? 0 : size.height <= 510 ? .2 : .13; out.y = upright ? .085 : size.height <= 510 ? .05 : .018
  }
  return (
    <>
      <Planet earth={earth} radius={1} center={ORIGIN} turn={STILL} close={false} />
      <Spot at={SITE}><span className="ld-crater"><i /><b>{crater}</b></span></Spot>
      {PLACE_IDS.map(id => <Spot key={id} at={SPOTS[id]} name={id}><Pin label={tags[id]} always onClick={() => onPick(id)} /></Spot>)}
      <Rig pose={pose} limits={{ up: 1.2, down: 1.4, near: .42, far: 1.6 }} resetKey={resetKey} />
    </>
  )
}
const SPOTS = Object.fromEntries(PLACE_IDS.map(id => [id, new T.Vector3(...toVector(PLACES[id]))])) as Record<PlaceId, T.Vector3>
/** Holds a label on the globe and hides it behind the edge. */
function Spot({ at, name, children }: { at: T.Vector3; name?: string; children: React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null), way = useMemo(() => new T.Vector3(), [])
  useFrame(({ camera }) => {
    if (!box.current) return
    const seen = way.copy(camera.position).sub(at).dot(at) > .02
    box.current.style.opacity = seen ? '1' : '0'; box.current.style.pointerEvents = seen ? 'auto' : 'none'; box.current.style.visibility = seen ? 'visible' : 'hidden'
  })
  return <Html position={at} center zIndexRange={[1, 0]}><div ref={box} className="ld-spot" data-place={name}>{children}</div></Html>
}

