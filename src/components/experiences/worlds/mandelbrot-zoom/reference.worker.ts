import { needsShore, type Camera, type Frame } from './mandelbrot-model'
import { reference, type Site } from './precision'

type Probe = { frame: Frame; camera: Camera; token: number }

self.onmessage = ({ data }: MessageEvent<Site | Probe>) => {
  if ('frame' in data) {
    self.postMessage({ token: data.token, lost: needsShore(data.frame, data.camera) })
    return
  }
  const ref = reference(data)
  self.postMessage(ref, { transfer: [ref.orbit.buffer] })
}
