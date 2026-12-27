import * as T from 'three'
import { analyzer } from './chamber'
import { bench, conveyor, reader, reception } from './line'
import { Batch, ceramic, colors as C, light, stainless } from './mesh'
import { ease, LAB, sampleX } from './path'
import { terminal } from './terminal'
import { createTube, mountCarrier } from './tube'

export { createTube }

/** One neutral marker per *other* tube waiting ahead. No copy of the red A17
 * or its ID is ever created. Allocate only when inspecting a busy intake. */
function queueMarkers(root: T.Group) {
  const body = new Batch()
  body.turn(0, 0, 0, [
    [0, 0], [0, .047, C.graphite], [.021, .047, C.shade], [.033, .042, C.rail],
    [.033, .02, C.black], [.09, .02, 0x803451], [.174, .02, C.white],
    [.174, .024, C.rail], [.207, .024, C.sea], [.207, 0, C.sea],
  ], 12)
  const model = body.finish(new T.Group(), ceramic(), '')
  const queue = new T.InstancedMesh(model.geometry, model.material, 14)
  const transform = new T.Matrix4()
  for (let i = 0; i < queue.count; i++) {
    transform.makeTranslation(-1.706 + i * .119, .917, LAB.laneZ)
    queue.setMatrixAt(i, transform)
  }
  queue.name = 'Other orders ahead of A17'
  queue.computeBoundingSphere()
  root.add(queue)
  return queue
}

function readerFeedback(root: T.Group) {
  const beam = new Batch(), trace = new Batch(), status = new Batch()
  beam.quad([-0.006, 0, 0], [0.006, 0, 0], [0.021, -1, -0.096], [-0.021, -1, -0.096], 0xff7051)
  const film = new T.MeshBasicMaterial({
    transparent: true, opacity: 0.31, side: T.DoubleSide, vertexColors: true, depthWrite: false, toneMapped: false,
  })
  film.forceSinglePass = true
  const sweep = beam.finish(root, film, 'Tag reader / optical sector')
  sweep.position.set(-1.86, 1.227, 0.548)
  trace.box(0, 0, 0, 0.042, 0.003, 0.003, 0xff390f)
  const line = trace.finish(root, light(), 'Tag reader / line')
  line.position.set(-1.86, 1.028, 0.452)
  status.disc(0, 0, 0, 0.018, 0.003, 0xffffff, 18, 'z')
  const lamp = light()
  const signal = status.finish(root, lamp, 'Tag reader / status')
  signal.position.set(-1.768, 1.338, 0.666)
  return (p: number) => {
    const read = ease(LAB.reader, LAB.read, p)
    sweep.visible = line.visible = read > 0 && read < 1
    line.position.y = LAB.tubeY + 0.078 + 0.035 * read
    sweep.scale.y = sweep.position.y - line.position.y
    lamp.color.setHex(read === 1 ? C.mint : C.amber)
  }
}

/**
 * A compact, fictional hospital line. The tagged tube stays sealed on a carrier.
 * The hood is transparent to explain device motion, not to depict a test protocol.
 * t is elapsed animation time, p is normalized story progress and can be scrubbed.
 */
export function createLab() {
  const root = new T.Group()
  root.name = 'Specimen reception and review'
  const body = new Batch(), metal = new Batch(), leds = new Batch()
  bench(body, metal, leds)
  conveyor(body, metal)
  reception(body, metal, leds)
  reader(body, metal, leds)
  const scan = readerFeedback(root)
  const machine = analyzer(root, body, metal, leds)
  const record = terminal(root, body, metal, leds)
  body.finish(root, ceramic(), 'Line / molded housings')
  metal.finish(root, stainless(), 'Line / stainless fittings')
  leds.finish(root, light(), 'Line / embedded displays')

  // The carrier waits on the belt while the traveller is still in flight.
  // Hide only the local tube during that interval, never its support.
  const carrier = new T.Group()
  const sample = createTube()
  mountCarrier(carrier)
  carrier.add(sample)
  root.add(carrier)
  let queue: T.InstancedMesh | undefined
  const update = (t: number, progress: number, ahead = 0) => {
    const p = Math.max(0, Math.min(1, progress))
    if (ahead > 0 && !queue) queue = queueMarkers(root)
    if (queue) {
      queue.count = Math.min(queue.instanceMatrix.count, ahead)
      queue.visible = queue.count > 0
    }
    carrier.position.set(sampleX(p), LAB.tubeY, LAB.laneZ)
    scan(p)
    machine(t, p)
    record(t, p)
  }
  update(0, 0)
  return { root, sample, carrier, update }
}
