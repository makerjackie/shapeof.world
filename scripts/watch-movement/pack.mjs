// node pack.mjs in.glb out.bin : meshopt compression of whole steps, then gzip. `load.ts` undoes both and gives back millimetres.
import { writeFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS, EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions'
import { quantize, reorder, simplifyPrimitive, weld } from '@gltf-transform/functions'
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer'
await MeshoptEncoder.ready; await MeshoptSimplifier.ready
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder })
const doc = await io.read(process.argv[2])
await doc.transform(weld())
// The wrist and cuff come from dense meshes; everything else keeps every edge.
for (const [name, ratio, error] of [['arm', .36, .002], ['sleeve', .36, .002]]) for (const mesh of doc.getRoot().listMeshes()) if (mesh.getName() === name)
  for (const prim of mesh.listPrimitives()) { simplifyPrimitive(prim, { simplifier: MeshoptSimplifier, ratio, error }); console.log(name, prim.getIndices().getCount() / 3) }
// Whole steps of a micrometre (the wrist and strap are longer and get four) take half the room of floats.
for (const node of doc.getRoot().listNodes()) {
  const mesh = node.getMesh(); if (!mesh) continue
  let far = 0; for (const prim of mesh.listPrimitives()) for (const v of prim.getAttribute('POSITION').getArray()) far = Math.max(far, Math.abs(v))
  const per = far < 31.9 ? 1024 : far < 127 ? 256 : 128
  for (const prim of mesh.listPrimitives()) { const a = prim.getAttribute('POSITION'); if (a.getArray() instanceof Float32Array) a.setArray(Int16Array.from(a.getArray(), v => Math.round(v * per))) }
  node.setScale([1 / per, 1 / per, 1 / per])
}
await doc.transform(quantize({ pattern: /^NORMAL$/, quantizeNormal: 12 }), weld(), reorder({ encoder: MeshoptEncoder, target: 'size' }))
doc.createExtension(KHRMeshQuantization).setRequired(true)
doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER })
const glb = await io.writeBinary(doc), out = gzipSync(glb, { level: 9 })
writeFileSync(process.argv[3], out); console.log('glb', glb.length, 'packed', out.length)
