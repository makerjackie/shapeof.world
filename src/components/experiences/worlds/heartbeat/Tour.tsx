import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef, type MutableRefObject } from 'react'
import * as T from 'three'
import { beat } from './beat'
import { archAt, archGeometry, exposeArch } from './arch'
import { archMaterial } from './archMaterial'
import { endOfLeg, locate, makeCircuit, oxygenAt, paceAt, placeAt, restoreTrip, wrap, type Leg, type Place } from './circuit'
import { cellShape, CUTS, moveCut, useHeart, type View } from './Heart'
import { LAMP_GLSL, opened } from './lamps'
import { poseAt, timesAt } from './model'
import { FILM_GLSL } from './skin'
import { capillaries, vesselWall } from './vessels'

/** Shared with the camera and the words on screen. */
export type Trip = {
  at: number; share: number; place: Place; point: T.Vector3; arch: number; descent: number; arteryEnd: number
  jump: Place | null; seek: number | null; leg: Leg | null; done: boolean
}
export const newTrip = (share = 0): Trip => ({
  at: 0, share, place: 'ra', point: new T.Vector3(), arch: 0, descent: 0, arteryEnd: 0, jump: null, seek: share,
  leg: share ? null : 'ra', done: false,
})
/** Labels made of light: blue for blood that has given its oxygen away, red for blood that is full of it. The blood itself is never blue. */
const BLUE = new T.Color('#4a78e8'), RED = new T.Color('#f0392c')

export function Tour({ view, trip }: { view: MutableRefObject<View>; trip: MutableRefObject<Trip> }) {
  const heart = useHeart(), circuit = useMemo(() => makeCircuit(heart), [heart]), cell = useRef<T.Mesh>(null), halo = useRef<T.Sprite>(null), { camera } = useThree()
  const pulmonary = useRef<T.Mesh>(null)
  const kit = useMemo(() => {
    const flow = { value: 0 }, oxygen = { value: 0 }
    // The cell that is followed, in the light of the same lamps as the flesh around it: dark red, and bright red once it has its oxygen.
    const paint = new T.ShaderMaterial({ depthTest: false, transparent: true, uniforms: { uOxygen: oxygen, uOpen: opened },
      vertexShader: 'varying vec3 vN, vP; void main() { vN = mat3(modelMatrix) * normal; vec4 p = modelMatrix * vec4(position, 1.); vP = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }',
      fragmentShader: `uniform float uOxygen; varying vec3 vN, vP; ${LAMP_GLSL}${FILM_GLSL}
void main() { vec3 n = normalize(vN), V = normalize(cameraPosition - vP); vec3 c = mix(vec3(.13, .006, .014), vec3(.36, .015, .009), uOxygen); float rim = pow(clamp(1. - dot(n, V), 0., 1.), 2.); gl_FragColor = vec4(filmed(c * (daylight(vP, n) * .75 + daylight(vP, -n) * .22 + .12 + .55 * rim), vP, n, .2, .8), 1.); }` })
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d')!, d = g.createRadialGradient(64, 64, 8, 64, 64, 62); d.addColorStop(0, 'rgba(255,255,255,0)'); d.addColorStop(.7, 'rgba(255,255,255,.12)'); d.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = d; g.fillRect(0, 0, 128, 128)
    g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = 2.5; g.beginPath(); g.arc(64, 64, 46, 0, 7); g.stroke()
    const glow = new T.CanvasTexture(c), lungs = vesselWall('lungs', flow, circuit.roots.lungs), body = vesselWall('body', flow, circuit.roots.body)
    const reveal = { value: 0 }, travel = { value: 0 }
    const arch = new T.Mesh(archGeometry(circuit), archMaterial(reveal, travel))
    arch.renderOrder = 5
    return { flow, oxygen, arch, reveal, travel, disposables: [lungs, body, glow, paint, arch.geometry, arch.material], glow, shape: cellShape(3.8), paint, tint: new T.Color(), tubes: [{ g: capillaries(circuit.lungs, 'lungs', circuit.roots.lungs), m: lungs }, { g: capillaries(circuit.body, 'body', circuit.roots.body), m: body }] }
  }, [circuit])
  useEffect(() => () => { kit.tubes.forEach(t => t.g.dispose()); kit.disposables.forEach(d => d.dispose()); kit.shape.dispose() }, [kit])
  useFrame(({ invalidate, frameloop }, delta) => {
    const v = view.current, t = trip.current, times = timesAt(v.rate), pose = poseAt(v.ms, times), c = cell.current, h = halo.current
    if (!c || !h) return
    if (c.parent) c.parent.visible = v.ready
    if (!v.ready) return
    if (t.jump) { t.at = circuit.starts[t.jump] + (t.jump === 'aorta' ? -23 : 3); t.jump = null }
    if (t.seek !== null) { t.at = restoreTrip(circuit, t.seek); t.seek = null }
    const stop = t.leg ? endOfLeg(circuit, t.leg) : Infinity
    // Substeps keep a fast cell from skipping across a valve on a slow frame.
    for (let left = v.step; left > 0 && !t.done; left -= 6) {
      const dt = Math.min(6, left), now = poseAt(v.ms - left + dt * .5, times)
      const next = t.at + paceAt(circuit, t.at, now) * dt
      t.done = next >= stop
      t.at = t.done ? stop : wrap(circuit, next)
    }
    t.share = t.at / circuit.length; t.place = placeAt(circuit, t.at); locate(circuit, t.at, pose, t.point)
    t.arteryEnd = (circuit.starts.body + 117) / circuit.length
    t.arch = archAt(circuit, t.at)
    t.descent = T.MathUtils.smoothstep(t.at - circuit.starts.body, -8, 100)
    kit.reveal.value = exposeArch(circuit, t.at)
    kit.tubes[0].m.uniforms.uBackground.value = t.arch
    if (pulmonary.current) pulmonary.current.visible = t.arch < 1
    kit.arch.visible = kit.reveal.value > .001
    kit.travel.value = t.at - circuit.starts.aorta
    kit.flow.value += v.step; kit.oxygen.value = oxygenAt(circuit, t.at); kit.tint.copy(BLUE).lerp(RED, kit.oxygen.value)
    c.position.copy(t.point); c.rotation.x = Math.PI / 2 + Math.sin(v.ms * .0011) * .75; c.rotation.z = v.ms * .0006; h.position.copy(t.point); h.scale.setScalar(T.MathUtils.clamp(camera.position.distanceTo(t.point) * .029, 15, 23)); (h.material as T.SpriteMaterial).color.copy(kit.tint).lerp(WHITE, .5)
    // The left atrium lies furthest back; the slanted cut reaches it. Everywhere else the cut goes just in front of the cell.
    const cut = t.place === 'la' ? CUTS.rooms : CUTS.outlet
    const depth = t.place === 'la' ? cut.open : T.MathUtils.clamp(t.point.dot(cut.n) + 1.6, -4, 30)
    moveCut(cut.n, depth, delta, 5)
    if (frameloop === 'demand') {
      const { x, y, z, w } = beat.cut.value
      if (Math.abs(w - depth) > .001 || Math.abs(x - cut.n.x) + Math.abs(y - cut.n.y) + Math.abs(z - cut.n.z) > .0001) invalidate()
    }
  }, -3)
  return <group>
    {kit.tubes.map((t, i) => <mesh key={i} ref={i === 0 ? pulmonary : undefined} geometry={t.g} material={t.m} />)}
    <primitive object={kit.arch} />
    <mesh ref={cell} geometry={kit.shape} material={kit.paint} renderOrder={7} />
    <sprite ref={halo} renderOrder={6}><spriteMaterial map={kit.glow} transparent depthTest={false} depthWrite={false} /></sprite>
  </group>
}
const WHITE = new T.Color('#fff')
