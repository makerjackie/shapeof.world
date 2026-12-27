import * as T from 'three'
import { Batch, ceramic, colors as C, glazing, identity, light, type XYZ } from './mesh'

/** Threefold display enlargement of a nominal 13 × 75 mm envelope. The cap
 * colour is a tracking cue, independent of specimen or test conventions. */
export function createTube() {
  const tube = new T.Group()
  tube.name = 'A17'
  const body = new Batch(), glass = new Batch()
  body.turn(0, 0, 0, [
    [0.002, 0], [0.0034, 0.007, 0x5d071a], [0.0075, 0.013, 0x790c1b],
    [0.012, 0.0165, 0x9f091e], [0.017, 0.0178, 0xbe0e25], [0.132, 0.0178, 0xb80d27],
    [0.157, 0.0178, 0xad0a1e], [0.155, 0.015, 0xe12839], [0.154, 0, 0x860d1c],
  ], 32)
  glass.turn(0, 0, 0, [
    [0, 0], [0.001, 0.008, C.chrome], [0.005, 0.014, C.white],
    [0.011, 0.018, 0x9ccee4], [0.018, 0.0195, C.white], [0.19, 0.0195, 0xb5d7e9],
    [0.194, 0.0187, C.snow],
  ], 40)
  const curved = (x: number, y: number, radius: number): XYZ => [
    Math.sin(x / 0.02) * radius, y, Math.cos(x / 0.02) * radius,
  ]
  const wrap = (x0: number, x1: number, y0: number, y1: number, radius: number, color: number) => {
    const n = Math.ceil((x1 - x0) / 0.0028)
    for (let i = 0; i < n; i++) {
      const a = x0 + (x1 - x0) * i / n
      const b = x0 + (x1 - x0) * (i + 1) / n
      body.quad(curved(a, y0, radius), curved(b, y0, radius), curved(b, y1, radius), curved(a, y1, radius), color)
    }
  }
  wrap(-0.042, 0.042, 0.069, 0.145, 0.0201, 0xfffcf2)
  wrap(-0.042, 0.042, 0.138, 0.145, 0.02045, C.coral)
  wrap(-0.042, 0.042, 0.068, 0.072, 0.02045, 0xeec4ae)
  identity(body, 0x071c29, (x, y) => curved(x * 0.0158, 0.116 + y * 0.0175, 0.02068))
  let at = -0.019
  // Deliberately decorative bars, no encoded identity or clinical data.
  for (const width of [1, 2, 1, 1, 3, 1, 2, 2, 1, 1, 2, 3, 1]) {
    wrap(at, at + width * 0.00103, 0.081, 0.108, 0.02057, C.black)
    at += (1.16 + width) * 0.00103
  }
  for (const side of [-1, 1]) {
    const x = side * 0.0278
    for (let row = 0; row < 10; row++) {
      const y = 0.079 + row * 0.0057
      wrap(x, x + (row % 3 ? 0.0034 : 0.007), y, y + 0.0009, 0.0206, C.bezel)
    }
  }
  body.turn(0, 0, 0, [
    [0.181, 0], [0.181, 0.0165, 0x622532], [0.189, 0.0175, 0x973c3e],
    [0.188, 0.021, 0x732325], [0.189, 0.022, 0xff8a65], [0.192, 0.022, 0xff5c3d],
    [0.192, 0.0205, 0x912620], [0.193, 0.0205, 0xa72a21], [0.193, 0.022, 0xf38566],
    [0.221, 0.022, 0xe64d2c], [0.225, 0.02, 0xff8b62], [0.225, 0.015, 0xff7547],
    [0.2235, 0.014, 0xb22619], [0.2235, 0.008, 0xe74a2d], [0.222, 0.0078, 0x990e16],
    [0.222, 0, 0x702026],
  ], 36)
  for (let i = 0; i < 28; i++) {
    const a = i * Math.PI * 2 / 28
    body.box(0.022 * Math.sin(a), 0.207, 0.022 * Math.cos(a), 0.0019, 0.025, 0.0018, 0xff7344, 0, 0, a)
  }
  body.finish(tube, ceramic(), 'A17 / label, contents, seal')
  glass.finish(tube, glazing(0.21), 'A17 / glass')
  return tube
}

export function mountCarrier(carrier: T.Group) {
  const body = new Batch(), marker = new Batch()
  body.turn(0, 0, 0, [
    [-0.035, 0], [-0.035, 0.046, C.rubber], [-0.032, 0.052, C.graphite],
    [-0.025, 0.052, C.black], [-0.022, 0.058, C.chrome], [-0.008, 0.058, C.shell],
    [-0.005, 0.055, C.snow], [-0.005, 0.045, C.white], [-0.001, 0.045, C.sea],
    [0.001, 0.042, C.aqua], [0.002, 0.029, C.graphite], [0.005, 0.027, C.shade],
    [0.023, 0.024, C.bezel], [0.024, 0.021, C.graphite], [0.011, 0.019, C.black],
  ], 28)
  for (let i = 0; i < 4; i++) {
    const a = Math.PI * 0.25 + i * Math.PI * 0.5
    body.box(Math.sin(a) * 0.023, 0.017, Math.cos(a) * 0.023, 0.013, 0.031, 0.0056, C.rail, 0, 0, a)
  }
  marker.disc(0, -0.015, 0, 0.0584, 0.006, C.amber, 32)
  marker.ring(0, -0.004, 0, 0.054, 0.046, C.amber, 32)
  body.finish(carrier, ceramic(), 'Carrier / spring cuff')
  marker.finish(carrier, light(), 'Carrier / tracking band')
}
