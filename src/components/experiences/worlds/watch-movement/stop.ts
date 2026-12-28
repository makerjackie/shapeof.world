import * as T from 'three'
import { BLADE, STOP } from './repair'

/** Removable bench fixture, in the watch's own frame. The narrow steel tongue
 * lies between two teeth. Its enamel handle sits outside their swept circle. */
export function makeStop() {
  const root = new T.Group(), pin = new T.Group()
  root.name = 'benchStop'
  root.position.set(STOP[0], STOP[1], 0)
  root.rotation.z = BLADE.angle
  root.add(pin)
  const steel = new T.MeshStandardMaterial({ color: '#d9e1ea', metalness: .92, roughness: .21 })
  const seat = steel.clone()
  const dark = new T.MeshStandardMaterial({ color: '#253345', metalness: .8, roughness: .35 })
  const enamel = new T.MeshPhysicalMaterial({
    color: '#ff431b', emissive: '#bc1906', emissiveIntensity: .38,
    roughness: .27, metalness: .12, clearcoat: .65, clearcoatRoughness: .17,
  })
  steel.alphaHash = enamel.alphaHash = true
  const pieces: T.Mesh[] = []
  const add = (owner: T.Group, geometry: T.BufferGeometry, material: T.Material) => {
    const mesh = new T.Mesh(geometry, material)
    mesh.castShadow = mesh.receiveShadow = true
    owner.add(mesh); pieces.push(mesh)
  }
  const lathe = (owner: T.Group, metal: T.Material, profile: [number, number][]) =>
    add(owner, new T.LatheGeometry(profile.map(([r, z]) => new T.Vector2(r, z)), 48).rotateX(Math.PI / 2), metal)
  // A low, empty socket is still visible when the stop has been removed.
  lathe(root, dark, [[0, 0], [.565, 0], [.6, .035], [.6, .19], [.55, .24], [.25, .24], [.25, .07], [0, .07]])
  lathe(root, seat, [[.61, .09], [.61, .18], [.55, .246], [.39, .246], [.36, .21]])
  lathe(pin, steel, [[0, .08], [.2, .08], [.235, .12], [.235, 1.32], [.49, 1.41], [.53, 1.45], [0, 1.45]])
  lathe(pin, enamel, [[0, 1.45], [.59, 1.45], [.65, 1.51], [.65, 1.69], [.57, 1.77], [0, 1.77]])
  lathe(pin, steel, [[.65, 1.58], [.665, 1.59], [.665, 1.63], [.65, 1.64]])
  lathe(pin, steel, [[.21, 1.77], [.19, 1.79], [.12, 1.79], [.1, 1.77]])
  const { radius, reach, tip, width, z, thickness } = BLADE
  const x = radius - reach - .036, neck = tip - reach + .04, h = width / 2
  const tongue = new T.Shape()
  tongue.moveTo(x, -h)
  tongue.lineTo(neck, -h)
  tongue.bezierCurveTo(neck + .25, -h, -.62, -.19, -.28, -.19)
  tongue.lineTo(-.15, -.16); tongue.lineTo(-.15, .16); tongue.lineTo(-.28, .19)
  tongue.bezierCurveTo(-.62, .19, neck + .25, h, neck, h)
  tongue.lineTo(x, h); tongue.closePath()
  add(pin, new T.ExtrudeGeometry(tongue, { depth: thickness, bevelEnabled: false, curveSegments: 8 })
    .translate(0, 0, z - thickness / 2), steel)
  // An inlay points down the steel tongue, stopping short of the contact.
  const inlay = new T.Shape()
  inlay.moveTo(neck + .08, 0); inlay.lineTo(-.46, -.082); inlay.lineTo(-.16, -.082)
  inlay.lineTo(-.16, .082); inlay.lineTo(-.46, .082); inlay.closePath()
  add(pin, new T.ShapeGeometry(inlay).translate(0, 0, z + thickness / 2 + .002), enamel)
  let progress = 1
  root.visible = false
  return {
    root, pin,
    update(active: boolean, jammed: boolean, reduced: boolean, selected: boolean, dt: number) {
      root.visible = active
      if (!active || reduced || jammed) progress = active && jammed ? 0 : 1
      else progress = Math.min(1, progress + dt / .45)
      // First move clear of the wheel's upper face at 1.33 mm, then lift away.
      // The slot still has its actual depth, even on a very slow frame.
      pin.visible = active && progress < 1
      pin.position.z = progress ? .15 + progress * (1 + progress * 4) : 0
      steel.opacity = enamel.opacity = 1 - T.MathUtils.smoothstep(progress, .55, 1)
      enamel.emissiveIntensity = selected ? .63 : .38
    },
    dispose() {
      for (const mesh of pieces) mesh.geometry.dispose()
      steel.dispose(); seat.dispose(); dark.dispose(); enamel.dispose()
    },
  }
}
