import * as THREE from 'three'
import { Batch } from '../imaging/mesh'
import { cabinet } from './cabinet'
import { conveyor, reader } from './conveyor'
import { counter } from './counter'
import { createGantry } from './gantry'
import { dispense, PICK } from './motion'
import { lit, powder } from './parts'
import { fillRacks } from './stock'

export { createCart } from './cart'

/** A fictional outpatient dispensary. The pack is tracked from physical stock through release.
 * The visual scale and route are explanatory, the scanner is not a substitute for human review.
 */
export function createPharmacy() {
  const root = new THREE.Group()
  root.name = 'Outpatient dispensary'
  const finish = { ceramic: new Batch(), metal: new Batch(), glass: new Batch(), lights: new Batch() }
  cabinet(finish)
  const parcel = fillRacks(root)
  const arm = createGantry(root)
  const transfer = conveyor(root, finish)
  const read = reader(root, finish)
  const display = counter(root, finish)
  finish.ceramic.mount(root, powder(), 'Cabinet and oak desk')
  finish.metal.mount(root, powder(0.38, 0.31), 'Brushed trim, belt and shelf guides')
  finish.lights.mount(root, lit(), 'Counter lighting')
  finish.glass.mount(root, new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 0.16, metalness: 0.17,
    transparent: true, opacity: 0.122, depthWrite: false,
  }), 'Protective glazing')

  const halo = new THREE.Mesh(new THREE.BoxGeometry(PICK.width + 0.03, PICK.height + 0.024, PICK.depth + 0.027), new THREE.MeshBasicMaterial({
    color: 0xffa034, transparent: true, opacity: 0.23, side: THREE.BackSide,
    depthWrite: false, toneMapped: false,
  }))
  halo.name = 'Selected carton highlight'
  parcel.add(halo)
  function update(t: number, progress: number) {
    const frame = dispense(progress)
    parcel.position.set(frame.x, frame.y, frame.z)
    parcel.rotation.x = frame.pitch
    halo.material.opacity = 0.19 + 0.066 * Math.sin(t * 3.2)
    arm(frame)
    transfer(frame)
    read(frame)
    display(t, frame.checked)
  }
  update(0, 0)
  return { root, parcel, update }
}
