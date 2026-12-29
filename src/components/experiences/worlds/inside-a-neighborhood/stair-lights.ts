import * as T from 'three'
import { floors } from './campus/blocks'
import { mat, softSpot } from './kit'
import { floorY, HEIGHT, LEVELS, neighbours } from './plan'

/** A narrow window on each landing, up the end wall of every block. In a power cut
 * the batteries behind them come on first, then the generator takes over. */
export function stairLights(parent: T.Object3D) {
  const at: [number, number, number, number][] = []
  for (let f = 2; f <= LEVELS; f++) for (const s of [-1, 1]) at.push([6 + s * 12.13, floorY(f) + 1.5, -7.7, s])
  neighbours.forEach(([x, , z], j) => {
    for (let i = 1; i < floors[j]; i++) for (const s of [-1, 1]) at.push([x + s * 11.42, .45 + i * HEIGHT + 1.6, z + 5.15, s])
  })
  const glass = mat(0x3b4c55, .2, .3), glow = new T.MeshBasicMaterial({
    color: 0x9dffc9, map: softSpot(), transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false,
  })
  const panes = new T.InstancedMesh(new T.BoxGeometry(.1, 1.5, .74), glass, at.length)
  // Turned a little to the south, where the viewer stands.
  const halos = new T.InstancedMesh(new T.PlaneGeometry(4.6, 4.6), glow, at.length)
  const place = new T.Object3D()
  at.forEach(([x, y, z, s], i) => {
    place.position.set(x, y, z); place.rotation.y = 0; place.updateMatrix(); panes.setMatrixAt(i, place.matrix)
    place.position.set(x + s * .5, y, z + .1); place.rotation.y = s * .95; place.updateMatrix(); halos.setMatrixAt(i, place.matrix)
  })
  for (const m of [panes, halos]) { m.computeBoundingSphere(); m.raycast = () => {}; parent.add(m) }
  const lit = new T.Color(0xffc47e), spare = new T.Color(0xa6ffd0)
  return (shown: boolean, dark: number, mains: boolean, generator: boolean) => {
    panes.visible = shown
    halos.visible = shown && !mains
    glass.emissive.copy(mains ? lit : spare)
    glass.emissiveIntensity = mains ? .75 * dark : generator ? 1.9 : 1.1
    glow.opacity = generator ? .5 : .3
  }
}
