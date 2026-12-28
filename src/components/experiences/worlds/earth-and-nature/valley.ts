import { runLoop, type FromPage } from './loop'
import type { Drive, Frame, Ground } from './simulation'

/** 在后台线程里算；开不了后台线程的浏览器就在页面里算。 */
export function openValley(receive: (frame: Frame) => void) {
  let send: (message: FromPage, transfer?: Transferable[]) => void
  let close = () => {}
  let open = true
  const onFrame = (frame: Frame) => { if (open) receive(frame) }
  const here = () => {
    const loop = runLoop(frame => onFrame(frame))
    send = message => { if (open) loop(message) }
  }
  try {
    const worker = new Worker(new URL('./valley.worker.ts', import.meta.url), { type: 'module' })
    const said: FromPage = {}
    worker.onmessage = (event: MessageEvent<Frame>) => onFrame(event.data)
    worker.onerror = () => {
      worker.terminate()
      if (!open) return
      here()
      send(said)
    }
    send = (message, transfer = []) => {
      if (message.start) said.start = message.start
      if (message.drive) said.drive = message.drive
      worker.postMessage(message, transfer)
    }
    close = () => worker.terminate()
  } catch {
    here()
  }
  return {
    start: (start: Ground, drive: Drive) => send({ start, drive }),
    drive: (drive: Drive) => send({ drive }),
    giveBack: (frame: Frame) => send({ spare: [frame.land, frame.river] }, [frame.land.buffer, frame.river.buffer]),
    close: () => { open = false; close() },
  }
}
