import {
  PI,
  cos,
  sin,
  zero,
  frame,
  box,
  ring,
  rod,
  pipe,
  sheet,
  steel,
  paint,
  cement,
  lamp,
  glass,
  coal,
  nickel,
  bright,
  iron,
  black,
} from './solids.mjs'

const ivory = paint(0xd6d8d2),
  stripe = paint(0xb24220),
  tyre = steel(0x49494b),
  night = glass(0x14191e)
const carLength = 16.82

function railBay() {
  // The invert and service paths are laid before the rails.
  box(cement(0x79736d), [-1.8, -2.389, 0], [3.592, 0.624, 3.556], 0.02)
  for (const s of [-1, 1]) {
    const side = s * 1.863
    box(cement(0x918d83), [-1.8, -1.687, side], [3.594, 0.683, 0.534], 0.034)
    for (let i = 0; i < 5; i++) {
      box(iron, [-1.8, -1.334, side + (i - 2) * 0.097], [3.583, 0.034, 0.052], 0.007)
    }
    for (const [y, r] of [
      [-0.98, 0.097],
      [-0.688, 0.081],
      [-0.555, 0.038],
      [-0.43, 0.062],
      [0.89, 0.037],
      [1.029, 0.045],
    ]) {
      const z = s * (Math.sqrt(2.75 ** 2 - y * y) - 0.153)
      box(y < -0.63 ? tyre : steel(0x6b5742), [-1.8, y, z], [3.608, r * 1.65, r * 1.66], r * 0.38)
      box(iron, [-0.23, y, z], [0.097, 0.055 + 2 * r, 0.06 + 2 * r], 0.011)
    }
    for (const h of [-0.875, -0.234]) {
      box(iron, [-1.8, h, 2.18 * s], [3.6, 0.043, 0.043], 0.014)
      box(iron, [-0.39, h - 0.217, 2.18 * s], [0.044, 0.442, 0.044], 0.01)
    }
    // A shaded fluorescent tube with fixtures and cable tray.
    frame(zero, [s * 0.912, 0, 0], () => {
      box(iron, [-1.8, 2.709, 0], [3.61, 0.075, 0.264], 0.007)
      box(coal, [-1.862, 2.584, 0], [1.611, 0.159, 0.226], 0.024)
      box(lamp(0xffedc8), [-1.862, 2.486, 0], [1.41, 0.049, 0.117], 0.02)
      for (const x of [-1.206, -2.51]) box(black, [x, 2.527, 0], [0.037, 0.19, 0.244], 0.007)
    })
  }
  for (const z of [-0.235, 0.235]) box(iron, [-1.8, 2.709, z], [3.609, 0.067, 0.065], 0.008)
  box(coal, [-1.8, 2.47, 0], [3.62, 0.106, 0.106], 0.02)
  box(nickel, [-1.8, 2.377, 0], [3.609, 0.097, 0.079], 0.008)
  box(iron, [-0.125, 2.581, 0], [0.073, 0.25, 0.719], 0.012)
}
function track() {
  for (const s of [-1, 1]) {
    const z = s * 0.751
    box(cement(0x87817d), [-1.8, -2.048, z], [3.591, 0.19, 0.554], 0.034)
    box(tyre, [-1.8, -1.92, z], [3.602, 0.034, 0.148], 0.006)
    box(iron, [-1.8, -1.838, z], [3.609, 0.148, 0.03], 0.006)
    box(steel(0xdedfd7), [-1.8, -1.767, z], [3.61, 0.053, 0.067], 0.011)
    for (let i = 0; i < 6; i++) {
      const x = -0.3 - i * 0.6
      box(black, [x, -1.936, z], [0.178, 0.054, 0.391], 0.013)
      for (const a of [-1, 1]) {
        box(steel(0x906640), [x, -1.893, z + 0.119 * a], [0.077, 0.067, 0.118], 0.016)
        box(nickel, [x, -1.861, z + 0.128 * a], [0.041, 0.051, 0.045], 0.008)
      }
    }
  }
}

function underframe() {
  box(tyre, [-8.4, -0.968, 0], [16.565, 0.364, 2.598], 0.084)
  for (const x of [-3.268, -14.099]) {
    for (const s of [-1, 1]) {
      box(iron, [x, -1.308, 0.912 * s], [2.84, 0.313, 0.253], 0.064)
      for (const dx of [-0.869, 0.869]) {
        frame([x + dx, -1.365, 0.759 * s], [0, PI / 2, 0], () => {
          ring(iron, 0, 0.157, 0.381, 0, 0.02, 22)
          ring(bright, 0, 0.149, 0.393, 0.355, 0.005, 21)
          ring(tyre, -0.166 * s, 0.219, 0.196, 0, 0.029, 18)
        })
      }
    }
  }
  for (let i = 0; i < 4; i++) {
    const x = -5.665 - 1.87 * i
    box(iron, [x, -1.233, 0], [1.727, 0.452, 2.134], 0.054)
    for (let j = 0; j < 11; j++) box(black, [x - 0.685 + j * 0.137, -1.235, 1.082], [0.039, 0.334, 0.022])
  }
  // Compression bellows between cars.
  for (let i = 0; i < 6; i++) box(tyre, [-carLength + 0.075 - 0.063 * i, 0.372, 0], [0.06, 2.631, 2.452], 0.026)
}
function coach() {
  underframe()
  const x = -9.315
  box(ivory, [x, 1.472, 0], [14.911, 0.557, 2.852], 0.18)
  box(ivory, [x, -0.461, 0], [14.901, 0.932, 2.846], 0.089)
  box(coal, [x, -0.801, 0], [14.915, 0.142, 2.862], 0.019)
  box(paint(0xb3aea4), [x, 1.778, 0], [14.888, 0.201, 2.401], 0.085)
  box(tyre, [-9.858, 1.901, 0], [4.813, 0.255, 1.688], 0.056)
  for (let i = 0; i < 11; i++) box(coal, [-7.96 - 0.386 * i, 1.963, 0], [0.16, 0.209, 1.75], 0.016)
  // Light falls on the empty saloon through actual glazing apertures.
  box(paint(0x9a9489), [x, 0.186, 0], [14.81, 2.138, 1.687], 0.044)
  for (const s of [-1, 1]) {
    box(lamp(0xffe9c1), [x, 1.09, 0.847 * s], [14.74, 0.174, 0.019], 0.009)
    box(lamp(0xffe5ad), [x, 0.601, 0.852 * s], [14.772, 0.24, 0.048], 0.019)
    box(paint(0x63747a), [x, 0.107, 0.929 * s], [14.857, 0.473, 0.187], 0.031)
    box(stripe, [x, -0.216, s * 1.425], [14.91, 0.186, 0.024], 0.009)
    box(tyre, [x, 0.012, s * 1.411], [14.879, 0.136, 0.056], 0.016)
    box(tyre, [x, 1.198, s * 1.414], [14.85, 0.117, 0.056], 0.012)
    box(tyre, [x, 0.59, s * 1.33], [0.831, 1.27, 0.144], 0.038)
    for (let i = 0; i < 17; i++) {
      const u = -2.386 - i * 0.864
      box(iron, [u, 0.514, s * 1.087], [0.024, 1.648, 0.025], 0.006)
      if (i % 2 === 0) box(tyre, [u, 0.59, s * 1.399], [0.104, 1.35, 0.078], 0.023)
      for (const sign of [-1, 1]) {
        const k = u + sign * 0.136
        box(iron, [k, 1.095, s * 0.986], [0.018, 0.335, 0.023], 0.005)
        box(ochreGrip, [k, 0.927, s * 0.986], [0.137, 0.051, 0.037], 0.014)
      }
    }
    for (let i = 0; i < 4; i++) {
      const center = -3.314 - i * 4.015
      box(black, [center, 0.36, s * 1.429], [1.627, 2.109, 0.043], 0.018)
      for (const sign of [-1, 1]) {
        const u = center + sign * 0.387
        box(ivory, [u, 0.36, s * 1.464], [0.752, 2.059, 0.043], 0.019)
        box(tyre, [u, 0.649, s * 1.49], [0.559, 1.064, 0.038], 0.018)
        box(glass(0x725e4a), [u, 0.649, s * 1.514], [0.506, 1.009, 0.022], 0.008)
        box(stripe, [u, -0.216, s * 1.489], [0.748, 0.186, 0.012], 0.005)
      }
    }
    box(tyre, [-16.524, 0.58, s * 1.39], [0.549, 1.224, 0.081], 0.036)
  }
}
const ochreGrip = paint(0xf8b04b)
function cab() {
  // A continuous curved shell, tilted windscreen and a narrow red lower belt.
  const contour = [
    [-0.926, 1.17, 0.052, 0, tyre],
    [-0.872, 1.32, 0.282, 0.27, tyre],
    [-0.658, 1.39, 0.449, 0.405, ivory],
    [-0.37, 1.419, 0.54, 0.498, ivory],
    [-0.266, 1.426, 0.566, 0.49, stripe],
    [-0.116, 1.433, 0.57, 0.46, stripe],
    [-0.068, 1.433, 0.56, 0.448, ivory],
    [0.136, 1.436, 0.539, 0.462, ivory],
    [0.215, 1.432, 0.529, 0.471, tyre],
    [0.295, 1.432, 0.511, 0.489, night],
    [0.937, 1.418, 0.337, 0.53, night],
    [1.311, 1.395, 0.168, 0.602, night],
    [1.434, 1.367, 0.079, 0.65, tyre],
    [1.486, 1.348, 0, 0.655, ivory],
    [1.668, 1.273, -0.166, 0.626, ivory],
    [1.76, 1.125, -0.428, 0.604, ivory],
    [1.804, 0.921, -0.713, 0.49, ivory],
    [1.81, 0.01, -0.944, 0.346, ivory],
  ]
  for (let i = 1; i < contour.length; i++) {
    const [y0, w0, x0, r0, c] = contour[i - 1],
      [y1, w1, x1, r1] = contour[i]
    for (const s of [-1, 1]) {
      sheet(c, 27, 2, (u, v) => {
        const y = y0 + (y1 - y0) * v,
          w = w0 + (w1 - w0) * v,
          x = x0 + (x1 - x0) * v,
          r = r0 + (r1 - r0) * v
        const a = (Math.min(u * 1.72, 1) * PI) / 2
        const corner = Math.max(u * 1.72 - 1, 0) / 0.72
        const z = Math.sin(a) * w,
          nose = x - (1 - Math.cos(a)) * r
        return [
          [nose + (-1.893 - nose) * corner, y, s * z],
          [cos(a), (-(x1 - x0) / (y1 - y0)) * cos(a) - ((w1 - w0) / (y1 - y0)) * sin(a), s * sin(a) * 0.425],
        ]
      })
    }
  }
  for (const s of [-1, 1]) {
    const front = [0.424, -0.314, s * 0.973]
    frame(front, [0, -0.365 * s, 0], () => {
      box(tyre, zero, [0.124, 0.304, 0.521], 0.059)
      box(steel(0x606875), [0.064, 0.006, 0], [0.072, 0.218, 0.434], 0.034)
      for (const z of [-0.106, 0.106]) {
        ring(black, 0.111, 0.059, 0.083, 0, 0.009, 17)
        frame([0.122, 0, z], zero, () => {
          ring(nickel, 0, 0.041, 0.089, 0, 0.006, 24)
          ring(lamp(0xffffe7), 0.025, 0.022, 0.071, 0, 0.008, 22)
        })
      }
      box(lamp(0xffffeb), [0.126, 0.134, 0.065 * s], [0.036, 0.023, 0.487], 0.007)
    })
    box(night, [-1.324, 0.693, s * 1.417], [0.734, 1.01, 0.061], 0.025)
    box(ivory, [-1.679, 0.447, s * 1.448], [0.061, 1.601, 0.052], 0.014)
    box(black, [-0.371, 0.798, s * 1.442], [0.075, 1.163, 0.036], 0.013)
    pipe(
      tyre,
      [
        [0.446, 0.255, s * 0.845],
        [0.488, 0.443, s * 0.612],
        [0.452, 0.586, s * 0.525],
      ],
      0.013,
      6,
      6,
    )
    rod(coal, [0.49, 0.396, s * 0.613], [0.344, 0.912, s * 0.392], 0.017, 8)
    frame([0.188, 1.284, s * 0.773], [0, -s * 0.29, 0], () => box(lamp(0xffca75), zero, [0.055, 0.061, 0.261], 0.021))
  }
  box(coal, [0.411, -0.823, 0], [0.344, 0.202, 0.717], 0.083)
  box(iron, [0.644, -0.834, 0], [0.345, 0.192, 0.371], 0.045)
  box(black, [0.772, -0.822, 0], [0.128, 0.224, 0.294], 0.045)
  box(iron, [0.842, -0.83, 0], [0.167, 0.109, 0.162], 0.017)
}
export const railway = {
  railBay: [railBay, 0.249, 12],
  track: [track, 0.187, 10],
  coach: [coach, 0.339, 16],
  cab: [cab, 0.232, 22],
}
