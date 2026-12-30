import * as T from 'three'
import type { Tabby } from './coat'

// Link the programs first, then let the driver finish before binding their
// geometry. Use the real meshes so Three can reuse each VAO, including the
// instanced attributes. Never touch the visible colour buffer.
export function prepare(
  renderer: T.WebGLRenderer,
  camera: T.Camera,
  cat: Tabby,
  roots: T.Object3D[],
  signal: AbortSignal,
) {
  const scratch = new T.WebGLRenderTarget(1, 1, { depthBuffer: false })
  const upload = (mesh: T.Mesh) => {
    const { visible, frustumCulled, geometry } = mesh
    const { start, count } = geometry.drawRange
    const children = mesh.children.filter((child) => child.visible)
    const target = renderer.getRenderTarget()
    try {
      for (const child of children) child.visible = false
      mesh.visible = true
      mesh.frustumCulled = false
      geometry.setDrawRange(0, 0)
      renderer.setRenderTarget(scratch)
      renderer.render(mesh, camera)
    } finally {
      renderer.setRenderTarget(target)
      geometry.setDrawRange(start, count)
      mesh.frustumCulled = frustumCulled
      mesh.visible = visible
      for (const child of children) child.visible = true
    }
  }
  function* batches() {
    roots.push(cat.group)
    for (const root of roots) {
      renderer.compile(root, camera)
      yield
    }
    for (const root of roots) {
      const meshes: T.Mesh[] = []
      root.traverse((child) => {
        if (child instanceof T.Mesh) meshes.push(child)
      })
      for (const mesh of meshes) {
        upload(mesh)
        yield
      }
    }
    while (!cat.prepare()) yield
    renderer.compile(cat.group, camera)
    yield
    const fibres: T.Mesh[] = []
    cat.group.traverse((child) => {
      if (child instanceof T.Mesh && child.geometry instanceof T.InstancedBufferGeometry) fibres.push(child)
    })
    for (const mesh of fibres) {
      upload(mesh)
      yield
    }
  }
  const jobs = batches()
  let id = 0
  function stop() {
    cancelAnimationFrame(id)
    scratch.dispose()
    signal.removeEventListener('abort', stop)
  }
  function pump() {
    const until = performance.now() + 2
    for (let i = 0; i < 3; i++) {
      if (jobs.next().done) {
        stop()
        return
      }
      if (performance.now() > until) break
    }
    id = requestAnimationFrame(pump)
  }
  signal.addEventListener('abort', stop, { once: true })
  id = requestAnimationFrame(pump)
}
