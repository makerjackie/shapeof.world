import { resolveSection } from './section'

self.onmessage = ({ data }: MessageEvent<number>) => {
  const section = resolveSection(data)
  self.postMessage({ z: data, section })
}
