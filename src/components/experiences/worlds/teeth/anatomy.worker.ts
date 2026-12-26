import { makeVolume } from './anatomy'

// Build the field off the UI thread, then give the ArrayBuffer to the renderer.
self.onmessage = () => {
  const volume = makeVolume()
  self.postMessage(volume, { transfer: [volume.buffer] })
}
