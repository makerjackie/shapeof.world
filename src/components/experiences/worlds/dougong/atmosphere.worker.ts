import { background, type Space } from './atmosphere'

// Rendering 18 seconds of room tone must not hold up the first grab.
self.onmessage = ({ data }: MessageEvent<Space>) => {
	const samples = background(data)
	self.postMessage({ space: data, samples }, { transfer: [samples.buffer] })
}
