import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef, type MutableRefObject } from 'react'
import * as T from 'three'
import { locate, makeCircuit, oxygenAt, paceAt, placeAt, strands, wrap, type Place } from './circuit'
import { cellShape, CUTS, moveCut, useHeart, type View } from './Heart'
import { poseAt, timesAt } from './model'

/** Shared with the camera and the words on screen. */
export type Trip = { at: number; share: number; place: Place; point: T.Vector3; jump: Place | null; seek: number | null }
export const newTrip = (share = 0): Trip => ({ at: 0, share, place: 'ra', point: new T.Vector3(), jump: null, seek: share })
const BLUE = new T.Color('#4a78e8'), RED = new T.Color('#f0392c')

export function Tour({ view, trip }: { view: MutableRefObject<View>; trip: MutableRefObject<Trip> }) {
  const heart = useHeart(), circuit = useMemo(() => makeCircuit(heart), [heart]), cell = useRef<T.Mesh>(null), halo = useRef<T.Sprite>(null), { camera } = useThree()
  const kit = useMemo(() => {
    const flow = { value: 0 }
    const net = new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uFlow: flow, uFrom: { value: BLUE }, uTo: { value: RED } },
      vertexShader: 'varying vec2 vAt; varying float vRim; void main() { vAt = uv; vRim = abs(normalize(normalMatrix * normal).z); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: 'uniform float uFlow; uniform vec3 uFrom, uTo; varying vec2 vAt; varying float vRim; void main() { vec3 c = mix(uFrom, uTo, smoothstep(.36, .64, vAt.x)); float run = smoothstep(.55, 1., sin((vAt.x * 5. - uFlow) * 6.2831853) * .5 + .5); gl_FragColor = vec4(c * (.62 + run * .7), .42 + run * .4); }' })
    const back = net.clone(); back.uniforms = { uFlow: flow, uFrom: { value: RED }, uTo: { value: BLUE } }
    const trunk = (color: T.Color) => new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uColor: { value: color } },
      vertexShader: 'varying float vRim, vAlong; void main() { vAlong = uv.x; vRim = clamp(1. - abs(normalize(normalMatrix * normal).z), 0., 1.); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: 'uniform vec3 uColor; varying float vRim, vAlong; void main() { gl_FragColor = vec4(uColor * (.55 + vRim * .6), .16 + .62 * pow(clamp(vRim, .0001, 1.), 1.7)); }' })
    const part = (c: T.CatmullRomCurve3, a: number, b: number, r: number) => new T.TubeGeometry(new T.CatmullRomCurve3(Array.from({ length: 14 }, (_, i) => c.getPointAt(a + (b - a) * i / 13))), 48, r, 20)
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d')!, d = g.createRadialGradient(64, 64, 8, 64, 64, 62); d.addColorStop(0, 'rgba(255,255,255,0)'); d.addColorStop(.7, 'rgba(255,255,255,.16)'); d.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = d; g.fillRect(0, 0, 128, 128)
    g.strokeStyle = 'rgba(255,255,255,.95)'; g.lineWidth = 5; g.beginPath(); g.arc(64, 64, 44, 0, 7); g.stroke()
    const glow = new T.CanvasTexture(c), red = trunk(RED), blue = trunk(BLUE)
    return {
      flow, disposables: [net, back, red, blue, glow], glow, shape: cellShape(3.8), paint: new T.MeshStandardMaterial({ roughness: .35, emissiveIntensity: .5, transparent: true, depthTest: false }),
      tubes: [
        ...strands(circuit.lungs, .2, .84, 46, 30).map(s => ({ g: new T.TubeGeometry(s, 44, .62, 6), m: net })), ...strands(circuit.body, .4, .82, 46, 30).map(s => ({ g: new T.TubeGeometry(s, 44, .62, 6), m: back })),
        { g: part(circuit.lungs, 0, .24, 6), m: blue }, { g: part(circuit.lungs, .8, 1, 5.5), m: red }, { g: part(circuit.body, 0, .44, 8), m: red }, { g: part(circuit.body, .79, 1, 8.6), m: blue },
      ],
    }
  }, [circuit])
  useEffect(() => () => { kit.tubes.forEach(t => t.g.dispose()); kit.disposables.forEach(d => d.dispose()); kit.shape.dispose(); kit.paint.dispose() }, [kit])
  useFrame((_, delta) => {
    const v = view.current, t = trip.current, pose = poseAt(v.ms, timesAt(v.rate)), c = cell.current, h = halo.current; if (!c || !h) return
    if (t.jump) { t.at = circuit.starts[t.jump] + 5; t.jump = null }
    if (t.seek !== null) { t.at = wrap(circuit, t.seek * circuit.length * .9999); t.seek = null }
    for (let left = v.step; left > 0; left -= 6) t.at = wrap(circuit, t.at + paceAt(circuit, t.at, pose) * Math.min(6, left))
    t.share = t.at / circuit.length; t.place = placeAt(circuit, t.at); locate(circuit, t.at, pose, t.point)
    kit.flow.value += v.step * .0012; kit.paint.color.copy(BLUE).lerp(RED, oxygenAt(circuit, t.at)); kit.paint.emissive.copy(kit.paint.color)
    c.position.copy(t.point); c.rotation.x = Math.PI / 2 + Math.sin(v.ms * .0011) * .75; c.rotation.z = v.ms * .0006; h.position.copy(t.point); h.scale.setScalar(camera.position.distanceTo(t.point) * .042); (h.material as T.SpriteMaterial).color.copy(kit.paint.color).lerp(WHITE, .7)
    // The left atrium lies furthest back; the slanted cut reaches it. Everywhere else the cut goes just in front of the cell.
    const cut = t.place === 'la' ? CUTS.rooms : CUTS.outlet; moveCut(cut.n, t.place === 'la' ? cut.open : T.MathUtils.clamp(t.point.dot(cut.n) + 1.6, -4, 30), delta, 4)
  })
  return <group>
    {kit.tubes.map((t, i) => <mesh key={i} geometry={t.g} material={t.m} renderOrder={2} />)}
    <mesh ref={cell} geometry={kit.shape} material={kit.paint} renderOrder={7} />
    <sprite ref={halo} renderOrder={6}><spriteMaterial map={kit.glow} transparent depthTest={false} depthWrite={false} /></sprite>
  </group>
}
const WHITE = new T.Color('#fff')
