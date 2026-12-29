import { useEffect, useMemo, useRef, type ComponentRef, type RefObject } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import * as T from 'three'
import { film } from '~/components/experiences/world-kit/film'
import { isWorldPaused } from '~/lib/world-playback'
import { BODIES, PLANET_IDS, type BodyId } from '../bodies'
import { elementsAt } from '../elements'
import { useFrameRoom, type Frame } from '../frame'
import { Globe } from '../globe'
import { J2000 } from '../model'
import { orbitPathPoints } from '../orbital-model'
import { ribbon } from '../ribbon'
import { kmToUnits, UNITS_PER_AU } from '../scale-model'
import { Sky } from '../Sky'
import { Pictures } from '../textures'
import { bodyPosition, bodyTrack, covers, craftPosition, planetAfterArchive, sampleTrack, worldPosition, DAY, type Ephemeris } from './ephemeris'
import { encounterNormal, isLocal, orbitPose, perspective, restorePose, shot, type CameraMode, type OrbitPose, type Sample } from './framing'
import { sampleJourney, type Journey } from './journey'
import { probeGeometry, probeMaterial } from './probe'
import { buildTrail } from './trail'

export type { CameraMode } from './framing'
const KM = kmToUnits(1)
const isBody = (id: string): id is BodyId => Object.hasOwn(BODIES, id)
const origin = new T.Vector3()

/** In the local inspection frame a metre is one unit. Flight views rely on a clearly identified marker. */
function Probe() {
  const geometry = useMemo(probeGeometry, []), material = useMemo(probeMaterial, [])
  useEffect(() => () => { geometry.dispose(); material.dispose() }, [geometry, material])
  return <mesh geometry={geometry} material={material} />
}

type Clock = RefObject<Sample>
function Body({ id, data, sample, pictures, still }: {
  id: BodyId; data: Ephemeris; sample: Clock; pictures: Pictures; still: boolean
}) {
  const globe = useMemo(() => {
    const obj = new Globe(id)
    obj.group.scale.setScalar(BODIES[id].km * KM)
    obj.group.rotation.z = -T.MathUtils.degToRad(BODIES[id].tilt)
    return obj
  }, [id])
  const spare = useMemo(() => ({ light: new T.Vector3(), at: new T.Vector3(), tilt: new T.Quaternion() }), [])
  const seconds = useRef(0)
  useEffect(() => () => globe.dispose(), [globe])
  useFrame(({ camera, size, gl }, dt) => {
    const { time, chapter, progress } = sample.current
    if (time > data.end && id !== 'sun' && id !== 'pluto' && !BODIES[id].parent) {
      globe.group.position.set(...worldPosition(planetAfterArchive(id as typeof PLANET_IDS[number], time)))
    } else if (id !== 'sun') {
      const t = Math.min(time, data.end), track = bodyTrack(data, id, t)
      if (!track || !covers(track, t)) { globe.group.visible = false; return }
      globe.group.position.set(...worldPosition(sampleTrack(track, t)))
    }
    globe.group.updateWorldMatrix(true, false)
    spare.at.setFromMatrixPosition(globe.group.matrixWorld)
    const c = camera as T.PerspectiveCamera
    const pixels = BODIES[id].km * KM / Math.max(1e-9, spare.at.distanceTo(camera.position)) * perspective(c.fov, size.height)
    globe.group.visible = id === 'sun' || pixels > .21
    if (!globe.group.visible) return
    globe.near = pixels > 84; globe.pixels = pixels; globe.pixelRatio = gl.getPixelRatio()
    globe.glarePower = isLocal(chapter) ? .51 : chapter.future ? .056 : .18
    spare.light.copy(globe.group.position).normalize().negate()
    // The ephemeris fixes positions, not surface longitude. Pose each map once
    // relative to its sunward meridian, then rotate with journey progress.
    const local = spare.at.copy(spare.light).applyQuaternion(spare.tilt.copy(globe.group.quaternion).invert())
    const azimuth = Math.atan2(local.x, local.z) / (Math.PI * 2)
    const face = (BODIES[id].face ?? 0) + azimuth + (progress - .5) * .098
      + (id === 'neptune' ? -.16 : 0)
    if (!still && !isWorldPaused() && !document.hidden) seconds.current += Math.min(dt, .075)
    globe.update(c, pictures, spare.light, face, Math.min(dt, .075), seconds.current)
  }, -.45)
  return <primitive object={globe.group} />
}

function OrbitLine({ id, sample }: { id: (typeof PLANET_IDS)[number]; sample: Clock }) {
  const line = useMemo(() => ribbon(320, new T.Color(BODIES[id].tone).lerp(new T.Color('#d3e8ff'), .48), 'orbit'), [id])
  const year = useRef(NaN)
  useEffect(() => () => line.dispose(), [line])
  useFrame(({ size }) => {
    const days = (sample.current.time - J2000 / 1000) / DAY
    const next = Math.round(days / 365.25)
    if (year.current !== next) {
      year.current = next
      const points = orbitPathPoints(elementsAt(id, days), 320)
      for (let i = 0; i < points.length; i++) line.source[i] = points[i] * UNITS_PER_AU
      line.commit()
    }
    line.set(size.width, size.height, .355)
  })
  return <primitive object={line.mesh} />
}

function Trail({ data, sample, chapter, ship }: { data: Ephemeris; sample: Clock; chapter: Sample['chapter']; ship: T.Vector3 }) {
  const trail = useMemo(() => buildTrail(data, chapter), [data, chapter])
  useEffect(() => () => trail.dispose(), [trail])
  useFrame(() => {
    const s = sample.current
    trail.line.visible = chapter === s.chapter
    if (trail.line.visible) trail.update(s.time, ship)
  })
  return <primitive object={trail.line} />
}

/** A projected pin remains readable on short screens and never covers the controls. */
export type Markers = { sun: HTMLDivElement | null; ship: HTMLDivElement | null }
const projected = new T.Vector3()
type Pin = { x: number; y: number; tx: number; ty: number; half: number }
function mark(node: HTMLDivElement | null, p: T.Vector3, camera: T.Camera, room: Frame, width: number, height: number, show: boolean, other?: Pin) {
  if (!node) return
  node.style.visibility = 'hidden'
  if (!show || room.clean) return
  projected.copy(p).applyMatrix4(camera.matrixWorldInverse)
  if (projected.z > 0) return
  projected.applyMatrix4(camera.projectionMatrix)
  const x = (1 + projected.x) * width / 2, y = (1 - projected.y) * height / 2
  const cx = room.x * width, cy = room.y * height
  if (Math.abs(x - cx) > room.w * .5 || Math.abs(y - cy) > room.h * .5) return
  const half = node.hasAttribute('data-sun') ? 18 : 42
  const right = x > cx, bottom = y > cy
  // Place names outside the flight path first. Narrow screens sometimes
  // need the two names on opposite sides of the dots, or only a marker.
  const horizontal = right ? [0, 1] : [1, 0], vertical = bottom ? [2, 3] : [3, 2]
  const directions = room.w < 395 ? [...vertical, ...horizontal] : [...horizontal, ...vertical]
  const pin = { x, y, tx: x, ty: y, half }
  let direction = -1
  for (const i of directions) {
    const tx = x + (i === 0 ? 1 : i === 1 ? -1 : 0) * (half + 11)
    const ty = y + (i === 2 ? 20 : i === 3 ? -20 : 0)
    if (Math.abs(tx - cx) + half > room.w * .5 || Math.abs(ty - cy) + 10 > room.h * .5) continue
    if (other && (Math.abs(tx - other.tx) < half + other.half && Math.abs(ty - other.ty) < 23
      || Math.abs(tx - other.x) < half + 7 && Math.abs(ty - other.y) < 18)) continue
    pin.tx = tx; pin.ty = ty; direction = i
    break
  }
  node.style.visibility = 'visible'
  node.style.transform = 'translate3d(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px,0)'
  node.toggleAttribute('data-left', direction === 1)
  node.toggleAttribute('data-above', direction === 3)
  node.toggleAttribute('data-below', direction === 2)
  node.toggleAttribute('data-short', direction < 0)
  return pin
}

type Props = {
  data: Ephemeris; journey: Journey; elapsed: RefObject<number>; cameraMode: CameraMode; reducedMotion: boolean
  detail: number; pose?: OrbitPose; markers: RefObject<Markers>
  onFree: () => void; onPose: (pose: OrbitPose) => void
}
export function VoyagerScene({ data, journey, elapsed, cameraMode, reducedMotion, detail, pose, markers, onFree, onPose }: Props) {
  const { camera: anyCamera, size, gl } = useThree(), camera = anyCamera as T.PerspectiveCamera
  const sample = useRef(sampleJourney(journey, elapsed.current))
  const { chapter } = sampleJourney(journey, elapsed.current), overview = !isLocal(chapter), future = !!chapter.future
  const inspect = cameraMode === 'ship', observer = cameraMode === 'observer'
  const room = useFrameRoom(gl.domElement, size.width, size.height, chapter.id + cameraMode + detail)
  const orbit = useRef<ComponentRef<typeof OrbitControls>>(null), sky = useRef<T.Group>(null), universe = useRef<T.Group>(null)
  const pictures = useMemo(() => new Pictures(gl), [gl])
  useEffect(() => () => pictures.dispose(), [pictures])
  const moons = useMemo(() => Array.from(new Set(data.encounters.flatMap(e => [e.id, ...Object.keys(e.moons)])))
    .filter(isBody).filter(id => BODIES[id].parent), [data])
  const normal = useMemo(() => encounterNormal(data, chapter), [data, chapter])
  const rig = useMemo(() => ({
    shot: shot(), origin: new T.Vector3(), ship: new T.Vector3(), target: new T.Vector3(), vector: new T.Vector3(),
    offset: new T.Vector2(), previous: '', first: true, manual: false, last: 0, saved: '',
  }), [])
  useFrame((_, delta) => {
    const s = sampleJourney(journey, elapsed.current)
    sample.current = s
    pictures.step()
    const close = isLocal(s.chapter), frame = room.current
    if (close) rig.origin.set(...worldPosition(bodyPosition(data, s.chapter.target, s.time)))
    else rig.origin.set(0, 0, 0)
    universe.current?.position.copy(rig.origin).negate()
    rig.ship.set(...worldPosition(craftPosition(data, s.time))).sub(rig.origin)
    const home = rig.shot.read(s, rig.origin, rig.ship, normal, cameraMode, detail, frame, size.height)
    const key = inspect ? 'ship-' + detail : s.chapter.id + cameraMode
    const reset = rig.first || key !== rig.previous
    const smooth = reducedMotion || rig.first ? 1 : 1 - Math.exp(-Math.min(delta, .07) * 6.3)
    const controls = orbit.current
    camera.fov = home.fov; camera.near = inspect ? .022 : 1e-10
    camera.far = inspect ? 1200 : Math.max(60000, rig.ship.length() * 12)
    if (reset) {
      const otherFrame = rig.previous.startsWith('ship-') !== inspect
      rig.manual = cameraMode === 'free' || (rig.first && inspect && !!pose)
      if (rig.first && pose && rig.manual) {
        rig.target.copy(home.target)
        restorePose(camera.position, pose, home.distance).add(home.target)
        controls?.target.copy(rig.target)
      } else if (otherFrame || rig.first || cameraMode !== 'free' && !inspect) {
        rig.target.copy(home.target)
        camera.position.copy(home.target).addScaledVector(home.direction, home.distance)
      }
      rig.previous = key; rig.first = false
    }
    if (controls) {
      controls.minDistance = inspect ? .37 : Math.max(1e-8, home.radius * 1.11 + home.target.length())
      controls.maxDistance = inspect ? 165 : Math.max(1, home.distance * 60)
    }
    if (rig.manual && controls) {
      // OrbitControls has already applied pointer input in its own earlier frame.
      rig.target.copy(controls.target)
      rig.last += delta
      if (rig.last > .115) {
        rig.last = 0
        const next = orbitPose(camera, rig.target, home.distance)
        const label = [next.pitch, next.yaw, next.zoom].map(n => n.toFixed(4)).join('/')
        if (rig.saved !== label) { rig.saved = label; onPose(next) }
      }
    } else {
      const dir = rig.vector.copy(camera.position).sub(rig.target)
      const from = Math.max(1e-11, dir.length())
      const k = observer ? 1 : smooth
      const to = Math.exp(T.MathUtils.lerp(Math.log(from), Math.log(Math.max(1e-11, home.distance)), k))
      rig.target.lerp(home.target, k)
      dir.normalize().lerp(home.direction, k).normalize()
      camera.position.copy(rig.target).addScaledVector(dir, to)
      if (observer) camera.position.copy(rig.ship)
      camera.lookAt(rig.target)
      controls?.target.copy(rig.target)
    }
    const { width: w, height: h } = size
    rig.offset.x += ((.5 - frame.x) * w - rig.offset.x) * smooth
    rig.offset.y += ((.5 - frame.y) * h - rig.offset.y) * smooth
    camera.setViewOffset(w, h, rig.offset.x, rig.offset.y, w, h)
    camera.updateMatrixWorld()
    sky.current?.position.copy(camera.position)
    sky.current?.scale.setScalar(inspect ? 10 : Math.max(1e-6, camera.near * 4))
    const points = markers.current
    const sun = mark(points.sun, origin, camera, frame, w, h, !close && !inspect)
    // Occlude the marker correctly if a globe lies between camera and spacecraft.
    const ray = rig.vector.copy(rig.ship).sub(camera.position)
    const t = T.MathUtils.clamp(-camera.position.dot(ray) / Math.max(1e-25, ray.lengthSq()), 0, 1)
    const clear = !close || ray.multiplyScalar(t).add(camera.position).length() > home.radius
    mark(points.ship, rig.ship, camera, frame, w, h, !inspect && !observer && clear, sun)
    film({ voyager: s, camera, rig, home, frame, cameraMode, detail, view: { mode: 'voyager' } })
  }, -.76)

  return <>
    <color attach="background" args={['#02050a']} />
    <Sky group={sky} pictures={pictures} radius={1} />
    {inspect ? <Probe /> : <>
      <group ref={universe}>
        <Body id="sun" data={data} sample={sample} pictures={pictures} still={reducedMotion} />
        {!future && PLANET_IDS.map(id => <Body key={id} id={id} data={data} sample={sample} pictures={pictures} still={reducedMotion} />)}
        {!future && moons.map(id => <Body key={id} id={id} data={data} sample={sample} pictures={pictures} still={reducedMotion} />)}
        {overview && !future && !observer && PLANET_IDS.map(id => <OrbitLine key={id} id={id} sample={sample} />)}
        {!observer && (future || ['interstellar', 'present'].includes(chapter.id)) &&
          <group rotation={[Math.PI / 2, 0, 0]}>{(future ? [2000, 100000] : [120]).map(au =>
            <mesh key={au}>
              <ringGeometry args={[au * UNITS_PER_AU * .9982, au * UNITS_PER_AU * 1.0018, 320]} />
              <meshBasicMaterial color="#afcbe3" opacity={.42} transparent depthWrite={false} side={T.DoubleSide} />
            </mesh>)}</group>}
      </group>
      {!observer && <Trail data={data} sample={sample} chapter={chapter} ship={rig.ship} />}
    </>}
    <OrbitControls ref={orbit} makeDefault enabled={!observer} enablePan={false} enableDamping={!reducedMotion}
      onStart={() => { rig.manual = true; onFree() }} />
  </>
}
