/// <reference lib="webworker" />
/** Fetches and decodes a CZS1 layout file off the main thread; the decoded arrays are
 * transferred back, not copied. */
import { decodeStack, inflate } from './czs'

type Request = { id: number; url: string }

self.onmessage = async (event: MessageEvent<Request>) => {
  const { id, url } = event.data
  try {
    const response = await fetch(url)
    if (!response.ok) throw new Error(`Layout HTTP ${response.status}`)
    const file = decodeStack(await inflate(new Uint8Array(await response.arrayBuffer())))
    const transfer = file.sections.map((s) => s.data.buffer as ArrayBuffer)
    ;(self as unknown as Worker).postMessage({ id, file }, transfer)
  } catch (error) {
    ;(self as unknown as Worker).postMessage({ id, error: String(error) })
  }
}
