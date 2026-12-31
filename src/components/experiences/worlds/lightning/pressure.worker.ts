import { thunder, type AcousticMap } from './acoustics'
export type Recording = { id: number; map: AcousticMap; seed: number }
self.onmessage = ({ data }: MessageEvent<Recording>) => {
  const sound = thunder(data.map, data.seed)
  self.postMessage({ id: data.id, sound }, { transfer: [sound.buffer] })
}
