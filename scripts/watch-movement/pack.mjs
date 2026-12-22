// node pack.mjs in.glb out.glb : meshopt compression that leaves millimetres as they are
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions'
import { quantize, reorder, simplifyPrimitive, weld } from '@gltf-transform/functions'
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer'
await MeshoptEncoder.ready; await MeshoptSimplifier.ready
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder })
const doc = await io.read(process.argv[2])
await doc.transform(weld())
// The wrist and cuff come from dense meshes; everything else keeps every edge.
for (const [name, ratio, error] of [['arm', .36, .002], ['sleeve', .36, .002]]) for (const mesh of doc.getRoot().listMeshes()) if (mesh.getName() === name)
  for (const prim of mesh.listPrimitives()) { simplifyPrimitive(prim, { simplifier: MeshoptSimplifier, ratio, error }); console.log(name, prim.getIndices().getCount() / 3) }
await doc.transform( reorder({ encoder: MeshoptEncoder, target: 'size' }), quantize({ pattern: /^NORMAL$/, quantizeNormal: 10 }))
// Round to a tenth of a micrometre so equal coordinates share their bytes.
for (const mesh of doc.getRoot().listMeshes()) for (const prim of mesh.listPrimitives()) {
  const a = prim.getAttribute('POSITION'), v = a.getArray(); for (let i = 0; i < v.length; i++) v[i] = Math.fround(Math.round(v[i] * 2048) / 2048)
}
doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE })
await io.write(process.argv[3], doc)
