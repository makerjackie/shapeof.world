import { Grid } from './grid'
import { Stepper, type WorkerRequest } from './stepper'

let stepper: Stepper
self.onmessage = ({ data }: MessageEvent<WorkerRequest>) => {
  if (data.type === 'init') {
    stepper = new Stepper(new Grid(data.n))
    return
  }
  const frame = stepper.advance(data)
  self.postMessage(frame, { transfer: [frame.field.buffer] })
}
