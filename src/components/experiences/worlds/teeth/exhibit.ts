import * as T from 'three'
import { distanceAt, occlusal, onSection } from './anatomy'
import type { Contour } from './contours'
import { createArch } from './arch'
import { backdrop, minerals } from './micro'
import {
  CLEAN_END,
  SEAL_END,
  canalAt,
  channelAt,
  clamp,
  lesionAt,
  lumenPart,
  mix,
  pitCenter,
  pitRadius,
  ramp,
  sectionZ,
  toothState,
  repairing,
  treatment,
  type Part,
  type Shot,
  type Visit,
} from './model'
import { assembly, cavity, curingLamp, filling, implantParts, restoration } from './restorations'
import { support } from './support'
import { cutGeometry, shellGeometry } from './surface'
import { tissueMaterial, tissueUniforms } from './tissues'
import { neurovascularBundle } from './vessels'

const index: Partial<Record<Part, number>> = {
  enamel: 1,
  dentin: 2,
  pulp: 3,
  nerve: 4,
  cementum: 5,
  ligament: 6,
  bone: 7,
  gum: 8,
  resin: 9,
  seal: 10,
  stump: 11,
  porcelain: 12,
  fixture: 13,
  abutment: 14,
  canal: 3,
  mb: 15,
  ml: 16,
  d: 17,
}

/** Each marker is attached to anatomy in 3D. Only the landmarks relevant to
 * the current experiment are offered, even when the camera can see others. */
export function landmarks(v: Visit): Part[] {
  switch (v.shot) {
    case 'whole':
      return ['enamel', 'cementum']
    case 'pit':
      return ['lesion', 'fissure']
    case 'fissure':
      return ['fissure']
    case 'predict':
      return [] // Two calibrated rulers replace the pins over this tiny opening.
    case 'slice':
      return v.section && v.value > 0.92 ? ['enamel', 'dentin', 'pulp', 'cementum'] : ['enamel', 'cementum']
    case 'pulp':
      return v.section ? ['nerve', 'pulp', 'dentin'] : ['enamel', 'cementum']
    case 'canals':
      return v.value > 0.57 ? ['ml', 'mb', 'd'] : ['canal', 'pulp']
    case 'socket':
      return v.section ? ['gum', 'ligament', 'bone'] : ['gum', 'bone']
    case 'mineral':
      return v.protect && v.value > 0.86 ? ['enamel'] : ['spot']
    case 'cavity':
      return v.value < 0.085 ? ['enamel'] : v.value < 0.33 ? ['spot'] : v.section ? ['lesion', 'pulp'] : ['lesion']
    case 'filling':
      return v.section ? ['resin', 'pulp'] : ['resin']
    case 'endo': {
      const t = v.value
      if (v.through) return ['ml', 'mb', 'd', 'resin']
      if (!v.section) return t > 0.91 ? ['resin'] : ['enamel']
      if (t >= 0.91) return ['resin', 'seal']
      if (t > SEAL_END - 0.04) return ['seal']
      if (t > CLEAN_END + 0.087) return ['canal', 'seal']
      return t > 0.11 ? ['canal'] : ['pulp', 'canal']
    }
    case 'cap':
      return v.value < 0.68 ? ['porcelain', 'stump', 'cementum'] : ['porcelain', 'cementum']
    case 'implant':
      return ['porcelain', 'abutment', 'fixture']
    case 'arches':
      return ['incisor', 'canine', 'molar']
    case 'contact':
      return ['molar']
  }
}

export function createExhibit(data: Uint8Array, prepared?: { exterior: Contour; pulp: Contour }) {
  const scene = new T.Scene(),
    u = tissueUniforms(data)
  const exterior = shellGeometry(data, 0, prepared?.exterior)
  const skin = new T.Mesh(exterior, tissueMaterial(u, 'skin'))
  const section = new T.Mesh(cutGeometry(), tissueMaterial(u, 'section'))
  const pulp = new T.Mesh(shellGeometry(data, 2, prepared?.pulp), tissueMaterial(u, 'pulp'))
  const vessels = neurovascularBundle(u)
  const natural = new T.Group()
  const bg = backdrop(u),
    dust = minerals(u)
  const arch = createArch(u.grain.value)
  const bone = support(u, false),
    mount = support(u, true)
  const ceramic = restoration(u, exterior, false),
    implantCrown = restoration(u, exterior, true)
  const implant = implantParts(u)
  const hole = cavity(u),
    plug = filling(u),
    access = filling(u, true),
    lamp = curingLamp(u)
  const prosthesis = new T.Group()
  prosthesis.add(mount, implant.fixture, implant.abutment, implantCrown.crown)
  implantCrown.core.geometry.dispose()
  for (const child of implantCrown.core.children) if (child instanceof T.Mesh) child.geometry.dispose()
  implantCrown.core.material.dispose()
  natural.add(skin, section, pulp, vessels, hole.wall, plug, access, lamp, ceramic.core, ceramic.crown, bone, dust.plumes)
  scene.add(bg.sheet, natural, prosthesis, arch.group)
  const cast = new T.Raycaster()
  let active: Shot = 'whole',
    current: Visit,
    enteredAt = 0,
    spot = 0,
    lastTime = Number.NaN
  const v3 = (x: number, y: number, z: number) => new T.Vector3(x, y, z)
  const atCut = (x: number, y: number) => v3(x, y, sectionZ(x, y, u.uCut.value))
  const clampCut = (p: T.Vector3) => {
    p.z = Math.min(p.z, sectionZ(p.x, p.y, u.uCut.value))
    return p
  }

  // The cementum is a very narrow band. Find its actual contour on this
  // curved section, so its pin can never end up on the nerve in the canal.
  function rootMargin(y: number, inset: number) {
    let a = -5.75,
      b = canalAt('mb', y).x
    for (let i = 0; i < 12; i++) {
      const x = (a + b) / 2
      if (distanceAt(data, x, y, sectionZ(x, y, 1)) > 0) a = x
      else b = x
    }
    const x = (a + b) / 2 + inset
    return v3(x, y, sectionZ(x, y, 1))
  }
  const cement = rootMargin(-7.81, 0.05),
    attachment = rootMargin(-6.43, -0.18)

  const edgeOfSpot = v3(-0.81, occlusal(-0.81, 0.11).height, 0.11)
  function anchor(part: Part, level = 0) {
    const implantOn = active === 'implant',
      t = current.value
    switch (part) {
      case 'fissure':
        return v3(-0.46, 5.39, 0.1)
      case 'spot':
        return active === 'mineral' ? edgeOfSpot.clone() : v3(-0.46, 5.39, 0.1)
      case 'lesion':
        return current.section ? atCut(-0.46, 5.38 - u.uLesion.value.z * 0.48) : v3(-0.46, 5.39, 0.1)
      case 'dentin':
        return active === 'pulp'
          ? atCut(-2.71, 2.44)
          : level === 0
            ? atCut(-3.44, 2.33)
            : atCut(-3.85, level === 1 ? 1.54 : level === 2 ? 0.63 : 0.17)
      case 'enamel':
        return active === 'mineral'
          ? atCut(-1.9, 5.33)
          : active === 'slice' && t > 0.55
            ? level === 0
              ? atCut(3.58, 5.41)
              : level === 1
                ? atCut(4.36, 4.26)
                : atCut(3.92, 5.86)
            : active === 'cavity'
              ? atCut(2.13, 5.22)
              : clampCut(v3(1.72, 3.99, 4.72))
      case 'nerve':
        return atCut(-1.7, -0.01).add(v3(0, 0, 0.26))
      case 'pulp':
        return active === 'pulp' ? atCut(1.12, -0.37) : atCut(1.62, 0.04)
      case 'cementum':
        return u.uCut.value > 0.94 ? cement.clone() : clampCut(v3(-3.55, -7.81, 2.25))
      case 'mb':
      case 'ml':
      case 'd': {
        // Stagger attachment levels so two canals in the same root remain
        // individually accessible on a phone with a short viewport.
        const options =
          part === 'ml'
            ? [-3.5, -4.26, -5.3]
            : part === 'mb'
              ? [-8.9, -9.71, -7.8]
              : [-5.99, -7.42, -4.67, -9.26, -3.41, -10.82]
        const y = options[level]
        if (y === undefined) return undefined
        const c = canalAt(part, y)
        return v3(c.x, y, c.z)
      }
      case 'canal': {
        const y = active === 'endo' && t > CLEAN_END ? Math.max(-4.93, treatment(t).sealEdge + 0.5) : -5.07,
          c = canalAt('mb', y)
        return v3(c.x, y, c.z)
      }
      case 'gum':
        return v3(5.71, -0.24, sectionZ(5.71, -0.24, 1))
      case 'ligament':
        return attachment.clone()
      case 'bone':
        return v3(5.61, -10.45, sectionZ(5.61, -10.45, 1))
      case 'resin':
        if (active === 'filling' && plug.position.y < 0.01) return current.section ? atCut(-0.46, 3.92) : v3(-0.46, 5.39, 0.1)
        if (active === 'endo' && current.section && !current.through && t > 0.995) return atCut(-0.46, 3.6)
        return v3(-0.46, active === 'endo' ? Math.min(3.78, u.uEdges.value.z - 0.25) : 4.14 + plug.position.y, 1.29)
      case 'seal': {
        const y = Math.min(-6.16, u.uEdges.value.y - 0.3)
        return atCut(canalAt('d', y).x, y)
      }
      case 'porcelain':
        return v3(-1.84, (implantOn ? implantCrown : ceramic).crown.position.y + 3.36, 4.82)
      case 'stump':
        return v3(1.62, 2.34, 3.04)
      case 'fixture':
        return v3(-0.6, -7.19 + implant.fixture.position.y, 2.19)
      case 'abutment':
        return v3(0.31, implant.abutment.position.y + mix(1.53, -0.56, ramp(0.63, 0.99, t)), 1.61)
      case 'incisor':
        return arch.anchor(21)
      case 'canine':
        return arch.anchor(33)
      case 'premolar':
        return arch.anchor(24)
      case 'molar':
        return active === 'contact' ? v3(-0.52, 5.62, 4.71) : arch.anchor(36)
    }
  }
  const fades = (material: T.ShaderMaterial, on: boolean) => {
    if (on !== material.transparent) {
      material.transparent = on
      material.depthWrite = !on
      material.needsUpdate = true
    }
  }

  /** Motion of the section is independent of the user's camera. A slider
   * always takes precedence over the interpolated chapter entrance. */
  function update(
    v: Visit,
    time: number,
    cut: number,
    ghost: number,
    reveal: number,
    seat: number,
    hover: Part | null,
    pixels: number,
  ) {
    if (active !== v.shot) enteredAt = time
    active = v.shot
    current = v
    const s = toothState(v),
      t = v.value
    u.uPhase.value = time
    u.uElapsed.value = time - enteredAt
    u.uPath.value = active === 'fissure' ? 1 : active === 'contact' ? -1 : 0
    u.uHover.value = index[hover ?? v.part ?? 'fissure'] ?? 0
    u.uCut.value = cut
    section.position.z = (1 - cut) * 5.65
    u.uGhost.value = ghost
    u.uDamage.value = s.damage
    u.uTrim.value = Number(s.crown)
    u.uCore.value = s.core
    u.uEdges.value.set(s.cleanEdge, s.sealEdge, s.coreEdge)
    u.uAccess.value = s.access
    u.uBone.value = Math.max(reveal, seat)
    u.uBite.value = active === 'socket' ? seat : reveal * t * t
    const l = lesionAt(s.damage)
    u.uLesion.value.set(l.spot, l.opening, l.depth, l.width)
    natural.visible = !s.implant
    prosthesis.visible = s.implant
    if (s.implant) {
      const a = assembly(t)
      implant.fixture.position.y = a.fixture
      implant.fixture.rotation.y = a.spin
      implant.abutment.position.y = a.abutment
      implantCrown.crown.position.y = a.cap
    }
    ceramic.core.visible = ceramic.crown.visible = s.crown
    if (s.crown) ceramic.crown.position.y = (1 - t) * 7.83
    section.visible = cut > 0.003 && ghost < 0.999
    pulp.visible = ghost > 0.004
    pulp.material.transparent = true
    pulp.renderOrder = 1
    skin.renderOrder = 3
    section.renderOrder = 2
    vessels.visible = cut > 0.21 && ghost < 0.7 && s.clean < 0.998
    bone.visible = seat > 0.002 && !s.implant
    bone.position.y = (seat - 1) * 19
    if (bone.visible) {
      bone.scale.setScalar(0.91 + 0.09 * seat)
      fades(bone.material, seat < 0.998)
      bone.material.uniforms.uSeat.value = seat
    }
    fades(skin.material, ghost > 0.002)
    fades(section.material, ghost > 0.002)
    arch.group.visible = reveal > 0.001
    if (arch.group.visible) {
      arch.update(s.arch ? t : 0)
      arch.reveal(reveal)
      arch.focus(hover ?? v.part)
      // With reduced motion the clock stands still: the lamp is simply on or off.
      const lamp = Number(active === 'contact'), dt = time - lastTime
      spot = dt > 0 ? mix(spot, lamp, 1 - Math.exp(-dt * 2.6)) : lamp
      arch.spotlight(spot)
    }
    hole.update()
    if (v.through && ghost > 0.42) hole.wall.visible = false
    const repair = repairing(active === 'filling' ? t : 0)
    plug.visible = active === 'filling'
    plug.position.y = 4.53 * (1 - repair.placed)
    plug.material.uniforms.clip.value = 1.9 * (1 - repair.trimmed)
    // The access of a root canal is closed the same way, flush with the cut.
    const closed = active === 'endo' ? (v.through ? 0 : ramp(0.94, 0.995, t)) : repair.trimmed
    access.material.uniforms.clip.value = 1.9 * (1 - closed)
    u.uFill.value = Number((active === 'filling' || active === 'endo') && closed > 0.999)
    u.uCure.value = repair.light
    lamp.visible = repair.lamp > 0.002
    lamp.position.set(-0.46, 8.15 + 10.5 * (1 - repair.lamp), 0.1)
    access.visible = active === 'endo' && s.coreEdge > -0.09
    access.scale.y = clamp((s.coreEdge + 0.098) / 6.256, 0.001, 1)
    access.position.y = -0.098 * (1 - access.scale.y)
    dust.plumes.visible = active === 'mineral'
    dust.pixels.value = pixels
    dust.intensity.value = v.protect ? 1 - ramp(0.67, 1, t) : 0.6 + 0.4 * t
    dust.direction.value = v.protect ? -1 : 1
    lastTime = time
  }

  function pick(camera: T.PerspectiveCamera, x: number, y: number): Part | null {
    cast.setFromCamera(new T.Vector2(x, y), camera)
    const objects: T.Mesh[] = []
    scene.traverseVisible((o) => {
      if (o instanceof T.Mesh && o !== bg.sheet && o.parent !== lamp) objects.push(o)
    })
    const cut = u.uCut.value
    for (const hit of cast.intersectObjects(objects, false)) {
      const mesh = hit.object,
        p = hit.point
      const archPart = arch.partAt(hit)
      if (archPart) return archPart
      if (mesh === skin || mesh === section) {
        if (mesh === skin && (p.z > sectionZ(p.x, p.y, cut) || (active === 'cap' && p.y > 0.32) || u.uGhost.value > 0.48))
          continue
        if (mesh === section) {
          if (u.uGhost.value > 0.48 || !onSection(data, p.x, p.y, p.z)) continue
        }
        const depth = 5.38 - p.y,
          access = u.uAccess.value
        const center = pitCenter(depth, access)
        const dx = (p.x - center.x) * 0.9,
          dz = (p.z - center.z) * 1.11
        const dr = Math.hypot(dx, dz)
        if (active === 'arches' || active === 'contact') return 'molar'
        if (active === 'mineral' && p.y > 3.71 && dr < 1.24) return 'spot'
        if ((active === 'pit' || active === 'cavity' || active === 'predict') && p.y > 5.3 - u.uLesion.value.z && dr < u.uLesion.value.w && u.uDamage.value > 0.08)
          return u.uDamage.value < 0.33 ? 'spot' : 'lesion'
        if (access) {
          const limit = access === 1 ? 2.9 : 5.48
          if (depth < limit && dr < pitRadius(Math.atan2(dx, dz), depth, limit, access, 0, 0)) continue
        }
        if (mesh === skin) return p.y < 0.07 ? 'cementum' : p.y > 4.52 && dr < 1.18 ? 'fissure' : 'enamel'
        if (distanceAt(data, p.x, p.y, p.z, 2) < -0.022) return lumenPart(p.y, active === 'endo' ? current.value : 0)
        return distanceAt(data, p.x, p.y, p.z, 1) < 0 ? 'dentin' : p.y < 0 ? 'cementum' : 'enamel'
      }
      if (mesh === bone || mesh === mount) {
        if (mesh === bone && distanceAt(data, p.x, p.y, p.z) < -0.027) continue
        if (mesh === mount && Math.abs(p.x) < 1.96 && p.y > -13.84) continue
        return p.y > -1.3 ? 'gum' : mesh === bone && distanceAt(data, p.x, p.y, p.z) < 0.4 ? 'ligament' : 'bone'
      }
      if (mesh === pulp) {
        if (current.through || (active === 'canals' && current.value > 0.57)) {
          const branch = channelAt(p.x, p.y, p.z)
          return current.through && branch === 'pulp' ? 'resin' : branch
        }
        return p.y < -0.86 ? 'canal' : 'pulp'
      }
      if (mesh === vessels && (p.y > u.uEdges.value.x || distanceAt(data, p.x, p.y, p.z - 0.13, 2) > 0.025)) continue
      if (mesh === hole.wall) {
        if (p.z > sectionZ(p.x, p.y, cut) || distanceAt(data, p.x, p.y, p.z) > 0.02) continue
        return active === 'pit' || active === 'cavity' || active === 'predict' ? 'lesion' : active === 'endo' ? 'canal' : 'dentin'
      }
      if (
        mesh.userData.part === 'porcelain' &&
        p.y < 0.27 + (active === 'implant' ? implantCrown : ceramic).crown.position.y
      )
        continue
      if (mesh.userData.part) return mesh.userData.part as Part
    }
    return null
  }
  function dispose() {
    arch.group.removeFromParent()
    arch.dispose()
    const materials = new Set<T.Material>(),
      shapes = new Set<T.BufferGeometry>()
    scene.traverse((obj) => {
      if (obj instanceof T.Mesh || obj instanceof T.Points) {
        shapes.add(obj.geometry)
        materials.add(obj.material)
      }
    })
    for (const m of materials) m.dispose()
    for (const g of shapes) g.dispose()
    u.grain.value.dispose()
    u.volume.value.dispose()
    scene.clear()
  }
  return { scene, update, anchor, pick, dispose, bg, uniforms: u }
}
