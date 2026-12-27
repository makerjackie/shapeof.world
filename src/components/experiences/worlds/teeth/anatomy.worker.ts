import { buildAnatomy } from './contours'

// Transfer both surface nets and their texture. The main
// thread can handle navigation throughout sampling, triangulation and smoothing.
self.onmessage = () => {
  const anatomy = buildAnatomy()
  const { field, exterior, pulp } = anatomy
  self.postMessage(anatomy, {
    transfer: [field.buffer, exterior.xyz.buffer, exterior.indices.buffer, pulp.xyz.buffer, pulp.indices.buffer],
  })
}
