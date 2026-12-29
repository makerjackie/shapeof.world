import { MeshoptSimplifier } from 'meshoptimizer/simplifier'
import * as T from 'three'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js'

async function unpack(data: ArrayBuffer): Promise<ArrayBuffer> {
  const head = new Uint8Array(data, 0, 2)
  // Some servers undo the gzip on the way; then there is nothing left to do.
  if (head[0] !== 0x1f || head[1] !== 0x8b) return data
  return new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
}
/** The file holds whole steps of a micrometre; the finishes need millimetres measured from each part's own origin. */
function toMillimetres(root: T.Object3D) {
  const done = new Set<T.BufferGeometry>()
  root.traverse(o => {
    const step = o.scale.x
    if (step === 1) return
    o.scale.setScalar(1)
    o.traverse(m => {
      if (!(m instanceof T.Mesh) || done.has(m.geometry)) return
      done.add(m.geometry); const from = m.geometry.getAttribute('position'), to = new Float32Array(from.count * 3)
      for (let i = 0; i < from.count; i++) { to[i * 3] = from.getX(i) * step; to[i * 3 + 1] = from.getY(i) * step; to[i * 3 + 2] = from.getZ(i) * step }
      m.geometry.setAttribute('position', new T.BufferAttribute(to, 3)); m.geometry.computeBoundingBox(); m.geometry.computeBoundingSphere()
    })
  })
}
/** A third of the size of the plain model, with every edge still in it. */
export class PackedLoader extends T.Loader<GLTF> {
  load(url: string, onLoad: (gltf: GLTF) => void, onProgress?: (e: ProgressEvent) => void, onError?: (e: unknown) => void) {
    const file = new T.FileLoader(this.manager); file.setResponseType('arraybuffer')
    file.load(url, data => {
      Promise.all([unpack(data as ArrayBuffer), MeshoptSimplifier.ready]).then(([glb]) => new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(glb, '')).then(gltf => { toMillimetres(gltf.scene); onLoad(gltf) }).catch(e => onError?.(e))
    }, onProgress, onError)
  }
}
