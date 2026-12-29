import * as T from 'three'
import { MeshoptSimplifier } from 'meshoptimizer/simplifier'
import { makeFinish, toneOf } from './finish'
import type { Stage } from './stages'

/** The plate and bridges have many different finishes, but the same finish
 * recurs on different pivots. Keep the original pivots for picking and layout. */
type Surface = { pivot: T.Object3D; mesh: T.Mesh<T.BufferGeometry, T.Material> }

// A wide shot is 80–168 mm across in the shadow map. Its smallest bevels
// are subpixel. Store a second set of faces just for the lamp in these views.
const silhouettes = new WeakMap<T.BufferGeometry, T.BufferGeometry>()
function silhouette(g: T.BufferGeometry) {
  const known = silhouettes.get(g)
  if (known) return known
  const p = g.attributes.position
  if (!MeshoptSimplifier.supported || !g.index || g.index.count < 450) return g
  const target = 3 * Math.max(36, Math.floor(g.index.count / 18))
  const [index] = MeshoptSimplifier.simplifySloppy(new Uint32Array(g.index.array), p.array as Float32Array, 3, null, target, .035)
  if (!index.length || index.length >= g.index.count) return g
  const [remap, count] = MeshoptSimplifier.compactMesh(index)
  const copy = new T.BufferGeometry().setIndex(new T.BufferAttribute(index, 1))
  for (const name of ['position', 'normal']) {
    const a = g.attributes[name]
    // Keep the loader’s normal format. Three requires every surface in a
    // batch to agree on whether its attributes use normalized integers.
    const dst = new T.BufferAttribute(a.array.slice(0, count * 3), 3, a.normalized)
    for (let i = 0; i < remap.length; i++) if (remap[i] < count) dst.setXYZ(remap[i], a.getX(i), a.getY(i), a.getZ(i))
    copy.setAttribute(name, dst)
  }
  silhouettes.set(g, copy)
  return copy
}

function coating(root: T.Group, name: string, surfaces: Surface[]) {
  const shapes = surfaces.map(({ mesh }) => new T.BufferGeometry()
    .setAttribute('position', mesh.geometry.attributes.position)
    .setAttribute('normal', mesh.geometry.attributes.normal)
    .setIndex(mesh.geometry.index))
  const shadows = surfaces.map(({ mesh, pivot }, i) => {
    // Keep the unbroken rim in the shadow on the wrist.
    if (pivot.name === 'caseBody' || pivot.name === 'bezel') return shapes[i]
    const proxy = silhouette(mesh.geometry)
    return proxy === mesh.geometry ? shapes[i] : proxy
  })
  const all = new Set([...shapes, ...shadows])
  let vertices = 0, indices = 0
  for (const g of all) { vertices += g.attributes.position.count; indices += g.index!.count }
  const material = makeFinish(name)
  material.userData.grouped = true
  const batch = new T.BatchedMesh(surfaces.length, vertices, indices, material)
  batch.name = 'finish-' + name
  batch.frustumCulled = false
  batch.sortObjects = false
  batch.receiveShadow = true
  batch.raycast = () => {}
  const geometry = new Map([...all].map(g => [g, batch.addGeometry(g)]))
  const rows = surfaces.map(({ mesh, pivot }, i) => {
    const normal = geometry.get(shapes[i])!, shadow = geometry.get(shadows[i])!
    // Rendering is replaced, not the material's tone controls or the ray target.
    mesh.material.visible = false
    return { pivot, mesh, tone: toneOf(mesh.material), id: batch.addInstance(normal), normal, shadow }
  })
  root.add(batch)
  const tint = new T.Color()
  let wide = false
  const before = batch.onBeforeShadow
  batch.onBeforeShadow = function (...args) {
    for (const r of rows) {
      if (!r.mesh.castShadow) batch.setVisibleAt(r.id, false)
      if (wide) batch.setGeometryIdAt(r.id, r.shadow)
    }
    before.apply(this, args)
  }
  batch.onAfterShadow = () => {
    for (const r of rows) {
      if (wide) batch.setGeometryIdAt(r.id, r.normal)
      if (!r.mesh.castShadow) batch.setVisibleAt(r.id, r.pivot.visible && r.mesh.visible)
    }
  }
  return {
    update(overview: boolean) {
      wide = overview
      batch.visible = batch.castShadow = false
      for (const { id, mesh, pivot, tone } of rows) {
        const active = pivot.visible && mesh.visible
        batch.setVisibleAt(id, active)
        if (!active) continue
        batch.visible = true
        if (mesh.castShadow) batch.castShadow = true
        pivot.updateMatrix()
        batch.setMatrixAt(id, pivot.matrix)
        batch.setColorAt(id, tint.setRGB(tone.fade.value, tone.dim.value, tone.glow.value))
      }
    },
    dispose() {
      for (const { mesh } of rows) mesh.material.visible = true
      root.remove(batch)
      batch.dispose()
      material.dispose()
    },
  }
}

export function watchBatches(root: T.Group, pivots: T.Object3D[]) {
  const finishes = new Map<string, Surface[]>()
  for (const pivot of pivots) {
    // Springs and straps deform. The hand, fork and two wheels have
    // individual shaders. The drive and index pins reuse their parent finish.
    if (['arm', 'sleeve', 'strapSix', 'strapTwelve', 'arbor', 'regulator', 'secondHand', 'fourth', 'escape', 'fork'].includes(pivot.name)) continue
    for (const mesh of pivot instanceof T.Mesh ? [pivot] : pivot.children) {
      if (!(mesh instanceof T.Mesh) || !mesh.geometry.index || mesh.material.transparent || !mesh.castShadow) continue
      const list = finishes.get(mesh.material.name) ?? []
      list.push({ mesh, pivot })
      finishes.set(mesh.material.name, list)
    }
  }
  const batches = [...finishes].filter(([, surfaces]) => surfaces.length > 1).map(([name, surfaces]) => coating(root, name, surfaces))
  return {
    update(stage: Stage, full: boolean) {
      const wide = full || stage === 'worn' || stage === 'held' || stage === 'apart'
      for (const batch of batches) batch.update(wide)
    },
    dispose() { for (const batch of batches) batch.dispose() },
  }
}
