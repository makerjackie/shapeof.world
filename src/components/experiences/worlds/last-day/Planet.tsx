import { useFrame, useLoader, useThree } from '@react-three/fiber'
import { useEffect, useMemo, type MutableRefObject } from 'react'
import * as T from 'three'
import { firstGrains, CRATER, SUN, toVector } from './model'
import { PLANET, PLANET_VERTEX } from './glsl'
import { noiseVolume } from './noise'
import COLOR from './assets/earth-66ma.webp?url'
import HEIGHT from './assets/height-66ma.webp?url'
import seaWaveUrl from './assets/tsunami.bin?url'

export const SITE = new T.Vector3(...toVector(CRATER)), SUN_WAY = new T.Vector3(...toVector(SUN))
/** From the crater's own frame (x east, y up, z south) to the planet's. */
export const siteTurn = (() => { const up = SITE.clone(), east = new T.Vector3(0, 1, 0).cross(up).normalize(), south = east.clone().cross(up); return new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(east, up, south)) })()
export const SUN_AT_SITE = SUN_WAY.clone().applyQuaternion(siteTurn.clone().invert())

/** Everything about the state of the Earth that the shader needs, in km, degrees and minutes. */
export type Earth = { time: number; fire: number; shock: number; hole: number; blanket: number; hot: number; p: number; s: number; l: number; waves: number; grains: number; stones: number; sea: number; seaOn: number; dust: number; cloud: number }
export const calmEarth = (): Earth => ({ time: 0, fire: 0, shock: 0, hole: 0, blanket: 0, hot: 0, p: 0, s: 0, l: 0, waves: 0, grains: 0, stones: 0, sea: 0, seaOn: 0, dust: 0, cloud: 1 })

function seaWave(buffer: ArrayBuffer) {
  const from = new Uint16Array(buffer), W = 360, H = 180, data = new Uint16Array(W * H)
  for (let y = 0; y < H; y++) data.set(from.subarray((H - 1 - y) * W, (H - y) * W), y * W)
  const map = new T.DataTexture(data, W, H, T.RedFormat, T.HalfFloatType); map.minFilter = map.magFilter = T.LinearFilter; map.wrapS = T.RepeatWrapping; map.needsUpdate = true
  return map
}
/** Draws the Earth, its air and clouds behind everything else, exactly round at any distance. */
export function Planet({ earth, radius, center, turn, close }: { earth: MutableRefObject<Earth>; radius: number; center: T.Vector3; turn: T.Quaternion; close: boolean }) {
  const [color, height] = useLoader(T.TextureLoader, [COLOR, HEIGHT]), sea = useLoader(T.FileLoader, seaWaveUrl, l => l.setResponseType('arraybuffer')) as ArrayBuffer
  const { size, gl } = useThree(), light = size.width <= 720 || size.height <= 510
  const material = useMemo(() => {
    for (const m of [color, height]) { m.wrapS = T.RepeatWrapping; m.anisotropy = Math.min(8, gl.capabilities.getMaxAnisotropy()); m.needsUpdate = true }
    color.colorSpace = T.SRGBColorSpace
    const flight = Uint16Array.from({ length: 256 }, (_, i) => T.DataUtils.toHalfFloat(Math.min(900, firstGrains(i / 255 * 180))))
    const arrive = new T.DataTexture(flight, 256, 1, T.RedFormat, T.HalfFloatType); arrive.minFilter = arrive.magFilter = T.LinearFilter; arrive.needsUpdate = true
    const u = (value: unknown) => ({ value })
    return new T.ShaderMaterial({
      vertexShader: PLANET_VERTEX, fragmentShader: PLANET, depthTest: false, depthWrite: false, defines: { AIR_STEPS: light ? 9 : 14 },
      uniforms: { uNoise: u(noiseVolume()), uColor: u(color), uHeight: u(height), uSeaWave: u(seaWave(sea)), uArrive: u(arrive), uUnproject: u(new T.Matrix4()), uTurn: u(new T.Matrix3()), uEye: u(new T.Vector3()), uSun: u(SUN_WAY), uSite: u(SITE), uAlt: u(1), uTime: u(0), uClose: u(0), uFire: u(0), uShock: u(0), uHole: u(0), uBlanket: u(0), uHot: u(0), uP: u(0), uS: u(0), uL: u(0), uWaves: u(0), uGrains: u(0), uStones: u(0), uSea: u(0), uSeaOn: u(0), uDust: u(0), uCloud: u(1), uFill: u(close ? 0 : .34) },
    })
  }, [color, height, sea, gl, light, close])
  useEffect(() => () => material.dispose(), [material])
  const kit = useMemo(() => ({ m: new T.Matrix4() }), [])
  useFrame(({ camera }) => {
    const u = material.uniforms, e = earth.current, eye = u.uEye.value as T.Vector3
    u.uUnproject.value.copy(camera.projectionMatrixInverse)
    kit.m.makeRotationFromQuaternion(turn).multiply(new T.Matrix4().extractRotation(camera.matrixWorld)); u.uTurn.value.setFromMatrix4(kit.m)
    const local = camera.position.clone().sub(center), far = local.length()
    eye.copy(local).divideScalar(radius).applyQuaternion(turn); u.uAlt.value = (far - radius) / radius
    u.uClose.value = close ? 1 : 0; u.uTime.value = e.time; u.uFire.value = e.fire; u.uShock.value = e.shock; u.uHole.value = e.hole; u.uBlanket.value = e.blanket; u.uHot.value = e.hot
    u.uP.value = e.p; u.uS.value = e.s; u.uL.value = e.l; u.uWaves.value = e.waves; u.uGrains.value = e.grains; u.uStones.value = e.stones; u.uSea.value = e.sea; u.uSeaOn.value = e.seaOn; u.uDust.value = e.dust; u.uCloud.value = e.cloud
  }, -1)
  return <mesh frustumCulled={false} renderOrder={-10} material={material}><planeGeometry args={[2, 2]} /></mesh>
}
