import { Batch, colors as C } from './mesh'
import { LAB } from './path'

/** Surface level .86 m. The plinth, return shadow and service panels keep
 * these separate instruments readable even from a distant cutaway. */
export function bench(body: Batch, metal: Batch, leds: Batch) {
  const x = -0.65
  body.box(x, 0.081, -0.04, 5.1, 0.13, 1.13, C.graphite, 0.014)
  body.box(x, 0.43, -0.025, 5.22, 0.644, 1.218, C.bezel, 0.029)
  body.box(x, 0.773, -0.02, 5.276, 0.089, 1.255, C.graphite, 0.021)
  body.box(x, 0.829, -0.02, 5.30, 0.062, 1.29, C.white, 0.023)
  metal.box(x, 0.801, 0.609, 5.248, 0.012, 0.018, C.chrome, 0.004)
  for (const side of [-1, 1]) {
    const a = x + side * 2.602
    body.box(a, 0.437, -0.022, 0.086, 0.608, 1.242, C.shell, 0.024)
    body.box(a, 0.747, -0.056, 0.086, 0.037, 1.147, C.sea)
    for (const z of [-0.482, 0.394]) {
      metal.disc(a - side * 0.146, 0.038, z, 0.067, 0.058, C.rail, 12)
      body.disc(a - side * 0.146, 0.009, z, 0.074, 0.018, C.rubber, 12)
    }
    for (let i = 0; i < 12; i++) {
      body.box(a + side * 0.043, 0.233, -0.42 + i * 0.032, 0.002, 0.098, 0.016, C.bezel)
    }
  }
  for (const [index, [center, width]] of [
    [-2.829, 0.886], [-1.81, 1.138], [-0.625, 1.218], [0.599, 1.216], [1.584, 0.74],
  ].entries()) {
    body.box(center, 0.431, 0.578, width, 0.603, 0.072, C.white, 0.022)
    body.box(center, 0.678, 0.613, width - 0.105, 0.055, 0.014, C.shade, 0.007)
    body.box(center, 0.682, 0.62, width - 0.119, 0.032, 0.009, C.graphite)
    metal.box(center, 0.702, 0.622, width - 0.115, 0.021, 0.026, C.chrome, 0.008)
    body.box(center, 0.745, 0.598, width, 0.034, 0.032, C.sea)
    if (index === 0 || index === 4) {
      for (const y of [0.322, 0.491]) {
        body.box(center, y, 0.615, width - 0.025, 0.009, 0.002, C.shade)
        metal.box(center, y - 0.04, 0.625, 0.252, 0.018, 0.025, C.rail, 0.004)
      }
    } else {
      const n = index === 1 ? 12 : 24
      for (let i = 0; i < n; i++) {
        const px = center - width / 2 + 0.061 + i * 0.019
        body.box(px, 0.228, 0.615, 0.009, 0.092, 0.002, C.bezel)
        body.box(px, 0.229, 0.617, 0.002, 0.089, 0.001, C.chrome)
      }
      const px = center + width / 2 - 0.085
      metal.disc(px, 0.226, 0.615, 0.025, 0.008, C.shade, 14, 'z')
      body.box(px, 0.226, 0.62, 0.006, 0.033, 0.002, C.black)
    }
    const start = center - width / 2 + 0.05
    leds.box(start + 0.054, 0.776, 0.608, 0.101, 0.008, 0.002, index === 1 ? C.amber : C.mint)
    for (let j = 0; j < 3; j++) {
      metal.box(start + 0.131 + 0.017 * j, 0.776, 0.609, 0.009, 0.009, 0.002, C.chrome)
    }
  }
}

export function conveyor(body: Batch, metal: Batch) {
  const x = -0.65, z = LAB.laneZ
  body.box(x, 0.876, z, 5.1, 0.032, 0.238, C.bezel, 0.009)
  body.box(x, 0.902, z, 5.078, 0.029, 0.143, C.rubber)
  for (let i = 0; i < 61; i++) {
    const px = -3.151 + i * 0.083
    body.box(px, 0.9167, z, 0.003, 0.00055, 0.116, C.bezel)
    if (i % 5 === 3) {
      for (const s of [-1, 1]) body.box(px - 0.036, 0.9173, z + s * 0.014, 0.008, 0.001, 0.035, C.shade, 0, 0, -s * 0.52)
    }
  }
  for (const s of [-1, 1]) {
    metal.box(x, 0.906, z + s * 0.086, 5.102, 0.027, 0.032, C.rail, 0.006)
    metal.box(x, 0.923, z + s * 0.068, 5.102, 0.009, 0.009, C.chrome)
    body.box(x, 0.896, z + s * 0.11, 5.066, 0.014, 0.018, C.sea)
    for (let i = 0; i < 19; i++) {
      const px = -3.105 + i * 0.272
      metal.disc(px, 0.9195, z + s * 0.088, 0.008, 0.0018, C.bezel, 8)
    }
    const px = x + 2.51 * s
    body.box(px, 0.92, z, 0.044, 0.044, 0.208, C.bezel, 0.006)
    body.box(px - 0.027 * s, 0.929, z, 0.014, 0.04, 0.124, C.rubber, 0.004)
  }
  for (const px of [-3.02, -1.86, 0.12, 1.64]) {
    for (const s of [-1, 1]) {
      body.box(px, 0.921, z + s * 0.086, 0.078, 0.008, 0.03, C.amber)
    }
  }
}

/** Batches of other samples sit in two keyed slots behind the arrival station. */
export function reception(body: Batch, metal: Batch, leds: Batch) {
  body.box(-2.746, 0.887, -0.158, 0.944, 0.054, 0.862, C.shade, 0.019)
  body.box(-2.746, 0.914, -0.158, 0.907, 0.01, 0.81, C.graphite)
  for (let k = 0; k < 2; k++) {
    const px = -2.966 + k * 0.438
    for (const y of [0.936, 1.015]) {
      body.box(px, y, -0.119, 0.385, 0.021, 0.68, k ? 0x398592 : 0x50699a, 0.009)
    }
    for (const side of [-1, 1]) {
      body.box(px + 0.167 * side, 0.991, -0.119, 0.027, 0.148, 0.666, k ? 0x348493 : 0x4a6590, 0.009)
      body.box(px + 0.167 * side, 1.066, -0.106, 0.026, 0.004, 0.28, C.chrome)
    }
    body.box(px, 0.971, 0.221, 0.343, 0.098, 0.016, C.bezel)
    metal.box(px, 0.966, 0.232, 0.144, 0.043, 0.009, C.chrome, 0.003)
    leds.box(px - 0.126, 0.971, 0.231, 0.041, 0.011, 0.002, k ? C.mint : C.amber)
    for (let row = 0; row < 7; row++) {
      for (let column = 0; column < 3; column++) {
        const x = px + column * 0.098 - 0.098
        const z = 0.165 - row * 0.093
        body.disc(x, 1.0255, z, 0.035, 0.002, C.black, 10)
        if ((row * 5 + column * 2 + k) % 7 < 2) continue
        const lid = [0x8faddf, 0x698fbb, 0x65a49c, 0xf2bb60][(row + k * 2 + column) % 4]
        body.turn(x, 0.949, z, [
          [0.001, 0.016], [0.092, 0.016, 0x812c37], [0.166, 0.016, C.white],
          [0.18, 0.016, C.shade], [0.18, 0.021, lid], [0.21, 0.021, lid],
          [0.21, 0, lid],
        ], 10)
      }
    }
  }
}

export function reader(body: Batch, metal: Batch, leds: Batch) {
  const x = -1.86
  body.box(x, 0.918, -0.12, 0.629, 0.116, 0.74, C.shell, 0.036)
  body.box(x, 1.115, 0.072, 0.293, 0.37, 0.209, C.graphite, 0.027)
  body.box(x, 1.121, 0.184, 0.242, 0.354, 0.029, C.black)
  for (const sign of [-1, 1]) {
    body.box(x + sign * 0.159, 1.144, 0.091, 0.058, 0.416, 0.233, C.white, 0.02)
    metal.box(x + sign * 0.133, 1.118, 0.185, 0.013, 0.321, 0.025, C.rail)
    metal.disc(x + sign * 0.184, 1.276, 0.108, 0.042, 0.013, C.shade, 12, 'x')
    body.box(x + sign * 0.112, 1.088, 0.201, 0.011, 0.19, 0.005, C.sea)
  }
  // Cantilevered optical reader looking down towards the printed ID.
  body.box(x, 1.346, 0.313, 0.427, 0.153, 0.69, C.snow, 0.041)
  body.box(x, 1.273, 0.439, 0.384, 0.062, 0.401, C.graphite, 0.022)
  body.box(x, 1.338, 0.653, 0.33, 0.071, 0.02, C.black, 0.009)
  body.box(x, 1.248, 0.562, 0.245, 0.046, 0.103, C.black, 0.012, 0.585)
  leds.box(x, 1.227, 0.548, 0.172, 0.004, 0.026, C.coral, 0, 0.585)
  for (let i = 0; i < 13; i++) {
    const a = 0.004 * (1 + i % 3)
    leds.box(x - 0.121 + i * 0.012, 1.338, 0.664, a * 0.6, 0.034, 0.003, C.white)
  }
  for (let i = 0; i < 9; i++) {
    body.box(x, 1.423, 0.076 + i * 0.019, 0.253, 0.002, 0.009, C.shade)
  }
  // Rear label printer with an unencoded sample of the label stock.
  body.box(x, 1.033, -0.348, 0.45, 0.195, 0.325, C.white, 0.032)
  body.box(x, 1.112, -0.346, 0.397, 0.055, 0.275, C.bezel, 0.019)
  body.box(x, 1.141, -0.28, 0.303, 0.007, 0.036, C.black)
  body.box(x, 1.165, -0.28, 0.218, 0.066, 0.004, C.snow, 0, 0.13)
}
