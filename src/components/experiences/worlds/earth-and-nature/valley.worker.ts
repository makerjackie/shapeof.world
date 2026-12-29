import { runLoop, type FromPage, type ToPage } from './loop'

const loop = runLoop((message: ToPage, transfer) => (self as unknown as Worker).postMessage(message, transfer))
self.onmessage = (event: MessageEvent<FromPage>) => loop(event.data)
