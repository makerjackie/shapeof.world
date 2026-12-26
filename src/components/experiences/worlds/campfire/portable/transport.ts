import type { Grid } from './grid'
import { Stepper, type Advance, type Snapshot, type WorkerRequest } from './stepper'

/** Demand driven, at most one job in flight. A background tab and a paused
 * scene never have a timer advancing simulation time on their own. */
export class Transport {
  private worker?: Worker
  private local?: Stepper
  private done?: (next: Snapshot) => void
  private fail?: (error: Error) => void
  private last?: Advance
  private timer?: number
  private disposed = false

  constructor(private grid: Grid) {
    try {
      this.worker = new Worker(new URL('./flame.worker.ts', import.meta.url), { type: 'module' })
      this.worker.onmessage = ({ data }: MessageEvent<Snapshot>) => this.resolve(data)
      this.worker.onerror = event => {
        event.preventDefault()
        this.worker?.terminate()
        this.worker = undefined
        if (this.disposed) return
        // A restrictive CSP can reject the worker after its constructor
        // succeeds. Fallback when there is no published history to lose.
        if (!this.last) return
        if (this.started) this.reject(new Error('Combustion worker stopped'))
        else this.runLocal({ ...this.last, buffer: undefined })
      }
      const init: WorkerRequest = { type: 'init', n: grid.n }
      this.worker.postMessage(init)
    } catch {
      this.worker?.terminate()
      this.worker = undefined
    }
  }

  private started = false

  private resolve(frame: Snapshot) {
    this.started = true
    const callback = this.done
    this.last = this.done = this.fail = undefined
    callback?.(frame)
  }

  private reject(error: Error) {
    const callback = this.fail
    this.last = this.done = this.fail = undefined
    callback?.(error)
  }

  advance(message: Advance): Promise<Snapshot> {
    if (this.disposed || this.last) return Promise.reject(new Error('Invalid simulation request'))
    return new Promise((resolve, reject) => {
      this.last = message
      this.done = resolve
      this.fail = reject
      if (this.worker) {
        this.worker.postMessage(message, message.buffer ? [message.buffer] : [])
      } else this.runLocal(message)
    })
  }

  private runLocal(message: Advance) {
    this.timer = window.setTimeout(() => {
      if (this.disposed) return
      try {
        this.local ??= new Stepper(this.grid)
        this.resolve(this.local.advance(message))
      } catch (error) {
        this.reject(error instanceof Error ? error : new Error(String(error)))
      }
    }, 0)
  }

  dispose() {
    this.disposed = true
    this.worker?.terminate()
    window.clearTimeout(this.timer)
    this.reject(new DOMException('Aborted', 'AbortError'))
    this.local = undefined
  }
}
