import * as T from 'three'
import { Parts, profile } from './people-geometry'

const chrome = 0xc7d6d6,
  rail = 0x84989f,
  tire = 0x27373d
const dark = 0x094e48,
  green = 0x107c6b,
  orange = 0xf36437
const porcelain = 0xfff7e1,
  blue = 0x30638e

function castors(parts: Parts, x: number, front: number, back: number, detail: boolean) {
  const wheel = new T.CylinderGeometry(1, 1, 1, detail ? 11 : 7)
  for (const side of [-1, 1])
    for (const z of [front, back]) {
      // Steel fork and rubber tyre. The axle sits behind its pivot.
      parts.part(wheel, tire, side * x, 0.067, z, 0.065, 0.041, 0.065, 0, 0, Math.PI / 2)
      parts.box(rail, side * (x + 0.024), 0.103, z + 0.014, 0.012, 0.105, 0.039, 0.37)
      if (detail) {
        parts.part(wheel, chrome, side * x, 0.067, z, 0.039, 0.063, 0.039, 0, 0, Math.PI / 2)
        parts.part(wheel, green, side * x, 0.067, z, 0.021, 0.069, 0.021, 0, 0, Math.PI / 2)
      }
    }
}

/** Dimensions in metres. The bar is the target for both wrists. */
export function trolley(detail: boolean) {
  const p = new Parts()
  castors(p, 0.218, 1.17, 0.52, detail)
  for (const s of [-1, 1]) {
    p.bar(rail, 0.042, s * 0.22, 0.163, 0.481, s * 0.208, 0.164, 1.201)
    p.bar(chrome, 0.035, s * 0.24, 1, 0.42, s * 0.223, 0.162, 0.564)
    p.bar(chrome, 0.029, s * 0.222, 0.164, 0.624, s * 0.218, 0.57, 1.027)
    p.bar(chrome, 0.03, s * 0.222, 0.164, 1.115, s * 0.218, 0.57, 0.699)
    // The front flares out at the top to let empty carts nest.
    p.bar(dark, 0.026, s * 0.26, 0.947, 0.469, s * 0.252, 0.91, 1.262)
    p.bar(rail, 0.024, s * 0.224, 0.576, 0.545, s * 0.224, 0.576, 1.186)
    const lines = detail ? 11 : 6
    for (let i = 0; i <= lines; i++) {
      const t = i / lines
      p.bar(
        chrome,
        detail ? 0.008 : 0.013,
        s * 0.224,
        0.576,
        0.545 + t * 0.641,
        s * (0.26 - t * 0.008),
        0.947 - 0.037 * t,
        0.469 + t * 0.793,
        true,
      )
    }
    const rows = detail ? 4 : 2
    for (let i = 1; i < rows; i++) {
      const t = i / rows
      p.bar(
        rail,
        0.011,
        s * (0.224 + 0.036 * t),
        0.576 + 0.371 * t,
        0.545 - 0.076 * t,
        s * (0.224 + 0.028 * t),
        0.576 + 0.334 * t,
        1.186 + 0.076 * t,
        true,
      )
    }
    p.box(green, s * 0.252, 0.889, 1.244, 0.045, 0.074, 0.069, 0.18)
    p.bar(orange, 0.045, s * 0.238, 1, 0.42, s * 0.257, 0.938, 0.479)
  }
  for (const end of [1, -1]) {
    const z = 0.8655 + end * 0.3205,
      top = z + end * 0.076
    const y = end === 1 ? 0.91 : 0.947
    p.bar(green, 0.029, -0.257, y, top, 0.257, y, top)
    p.bar(rail, 0.019, -0.224, 0.576, z, 0.224, 0.576, z)
    p.bar(rail, 0.012, -0.239, (y + 0.576) / 2, (z + top) / 2, 0.239, (y + 0.576) / 2, (z + top) / 2, true)
    const n = detail ? 4 : 3
    for (let i = 1 - n; i < n; i++)
      p.bar(chrome, detail ? 0.008 : 0.014, (i * 0.224) / n, 0.576, z, (i * 0.253) / n, y, top, true)
  }
  for (let i = -3; i <= 3; i++) p.box(rail, i * 0.064, 0.574, 0.866, 0.012, 0.01, 0.64)
  p.box(rail, 0, 0.165, 1.2, 0.44, 0.035, 0.034)
  p.box(green, 0, 0.817, 0.494, 0.39, 0.148, 0.022, -0.201)
  p.bar(orange, 0.044, -0.251, 1, 0.42, 0.251, 1, 0.42)
  if (detail) {
    p.box(orange, 0, 0.762, 1.234, 0.18, 0.084, 0.02, 0.21)
    p.box(porcelain, 0, 0.763, 1.245, 0.127, 0.016, 0.003, 0.21)
    p.box(porcelain, 0, 1.019, 0.418, 0.112, 0.007, 0.026)
  }
  return p.finish()
}

/** Plastic hand basket with open slots and a folding handle. Pivot at the grip. */
export function basket(detail: boolean) {
  const p = new Parts()
  p.box(dark, 0, -0.431, 0, 0.258, 0.023, 0.39)
  for (const s of [-1, 1]) {
    p.box(orange, s * 0.14, -0.217, 0, 0.024, 0.042, 0.438)
    p.box(orange, 0, -0.217, s * 0.211, 0.273, 0.042, 0.027)
    if (detail) {
      p.box(green, s * 0.133, -0.34, 0, 0.013, 0.022, 0.425)
      p.box(green, 0, -0.34, s * 0.202, 0.273, 0.022, 0.015)
      for (let i = -4; i <= 4; i++)
        p.box(green, s * 0.134, -0.32, i * 0.046, 0.014, 0.228, 0.023, i * 0.02, 0, -s * 0.067)
      for (let i = -2; i <= 2; i++) p.box(green, i * 0.046, -0.32, s * 0.204, 0.027, 0.221, 0.014, s * 0.087)
    } else {
      p.box(green, s * 0.134, -0.32, 0, 0.014, 0.228, 0.419, 0, 0, -s * 0.067)
      p.box(green, 0, -0.32, s * 0.204, 0.265, 0.221, 0.014, s * 0.087)
    }
    p.bar(dark, 0.023, s * 0.148, -0.221, 0, s * 0.092, 0, 0)
  }
  p.bar(dark, 0.028, -0.1, 0, 0, 0.1, 0, 0)
  return p.finish()
}

export function stockCart() {
  const p = new Parts()
  castors(p, 0.272, 1.337, 0.552, true)
  p.box(0x274760, 0, 0.188, 0.94, 0.715, 0.075, 1.038)
  p.box(rail, 0, 0.233, 0.94, 0.692, 0.015, 1.013)
  for (const s of [-1, 1]) {
    p.bar(chrome, 0.039, s * 0.268, 0.229, 0.472, s * 0.268, 0.97, 0.417)
    p.box(orange, s * 0.269, 0.271, 0.468, 0.075, 0.101, 0.077)
    p.box(orange, s * 0.276, 0.19, 1.461, 0.099, 0.043, 0.008)
  }
  // Four folded return trays form a riser under each removable crate.
  for (const z of [0.72, 1.19]) {
    for (let i = 0; i < 4; i++) {
      p.box(blue, 0, 0.279 + i * 0.082, z, 0.606, 0.076, 0.421)
      p.box(0x20486e, 0, 0.315 + i * 0.082, z, 0.629, 0.016, 0.436)
    }
  }
  p.bar(chrome, 0.023, -0.267, 0.647, 0.442, 0.267, 0.647, 0.442)
  p.bar(orange, 0.043, -0.282, 0.97, 0.417, 0.282, 0.97, 0.417)
  return p.finish()
}

export function milkTray() {
  const p = new Parts(),
    light = 0x487fa8,
    edge = 0x20486e
  p.box(blue, 0, 0.024, 0, 0.604, 0.048, 0.432)
  p.box(edge, 0, 0.021, 0, 0.616, 0.034, 0.444)
  for (const s of [-1, 1]) {
    p.box(blue, s * 0.293, 0.144, 0, 0.023, 0.249, 0.426)
    p.box(blue, 0, 0.144, s * 0.207, 0.605, 0.249, 0.019)
    p.box(light, 0.31 * s, 0.279, 0, 0.023, 0.04, 0.459)
    p.box(light, 0, 0.279, 0.22 * s, 0.613, 0.04, 0.021)
    for (let i = -2; i <= 2; i++) {
      p.box(light, i * 0.145, 0.141, 0.22 * s, 0.019, 0.231, 0.016)
      p.box(light, 0.304 * s, 0.141, 0.103 * i, 0.014, 0.231, 0.019)
    }
    p.box(0x193651, s * 0.315, 0.206, 0, 0.009, 0.039, 0.195)
    p.box(porcelain, 0, 0.141, 0.234 * s, 0.175, 0.085, 0.004)
    p.box(blue, 0, 0.143, 0.237 * s, 0.128, 0.022, 0.004)
  }
  return p.finish()
}

/** Purchases arranged in the bottom of a trolley. Scale to fit a hand basket. */
export function produceBag(detail: boolean) {
  const p = new Parts()
  if (!detail) {
    p.box(0xc08a49, -0.09, 0.121, -0.061, 0.186, 0.241, 0.301)
    p.box(0xeaa54a, -0.121, 0.324, -0.141, 0.078, 0.431, 0.094, -0.19, 0, 0.112)
    p.oval(0x7fbd42, -0.071, 0.255, 0.074, 0.185, 0.217, 0.117, 0.229)
    p.box(0xe0aa27, 0.114, 0.117, -0.074, 0.09, 0.234, 0.09)
    p.box(orange, 0.096, 0.076, 0.188, 0.147, 0.152, 0.11)
    return p.finish()
  }
  const bottle = profile(
    [
      [0, 0.045, 0.045],
      [0.19, 0.045, 0.045],
      [0.225, 0.023, 0.023],
      [0.249, 0.021, 0.021],
    ],
    7,
  )
  p.part(bottle, 0xe0aa27, 0.114, 0, -0.074)
  p.part(bottle, 0x4c8964, 0.119, 0, 0.047, 1, 1.25, 1)
  const label = new T.CylinderGeometry(0.046, 0.046, 0.084, 7)
  const cap = new T.CylinderGeometry(0.023, 0.023, 0.019, 7)
  p.part(label, 0xffd990, 0.114, 0.118, -0.074)
  p.part(cap, orange, 0.114, 0.248, -0.074)
  p.part(label, 0xf4deb4, 0.119, 0.144, 0.047)
  p.part(cap, dark, 0.119, 0.311, 0.047)
  p.box(orange, 0.096, 0.076, 0.188, 0.147, 0.152, 0.11)
  p.box(porcelain, 0.099, 0.112, 0.19, 0.151, 0.037, 0.113)
  p.box(0xc08a49, -0.09, 0.121, -0.061, 0.186, 0.241, 0.301)
  p.box(0xebbf7b, -0.09, 0.246, -0.061, 0.193, 0.022, 0.305)
  // The scored loaf protrudes from a folded paper bag.
  const bread = profile(
    [
      [-0.148, 0.032, 0.034],
      [-0.11, 0.046, 0.046],
      [0.118, 0.044, 0.045],
      [0.169, 0.035, 0.033],
      [0.187, 0.013, 0.014],
    ],
    9,
  )
  p.part(bread, 0xdb8938, -0.109, 0.333, -0.137, 1, 1, 1, -0.19, 0, 0.112)
  for (let i = 0; i < 4; i++) {
    p.oval(0xffd18a, -0.107 - i * 0.006, 0.309 + i * 0.051, -0.091 - i * 0.01, 0.071, 0.014, 0.013, -0.19, 0, -0.508)
  }
  for (const side of [-1, 1]) {
    p.bar(0x945422, 0.009, -0.169, 0.247, -0.061 + 0.088 * side, -0.17, 0.34, -0.061 + 0.088 * side)
    p.bar(0x945422, 0.009, -0.019, 0.247, -0.061 + 0.088 * side, -0.025, 0.34, -0.061 + 0.088 * side)
    p.bar(0x945422, 0.009, -0.17, 0.34, -0.061 + 0.088 * side, -0.025, 0.34, -0.061 + 0.088 * side)
  }
  p.oval(0x7fbd42, -0.071, 0.255, 0.074, 0.185, 0.217, 0.117, 0.229)
  p.oval(0x3c9349, -0.124, 0.253, 0.008, 0.126, 0.197, 0.095, -0.103, 0.083, 0.57)
  p.oval(0xe84627, -0.064, 0.066, 0.181, 0.133, 0.14, 0.136)
  return p.finish()
}

export function plainCarton() {
  const p = new Parts()
  p.box(porcelain, 0, 0.094, 0, 0.098, 0.188, 0.098)
  for (const side of [-1, 1]) p.box(0x175ab3, 0, 0.212, side * 0.024, 0.098, 0.006, 0.068, side * 0.78)
  p.box(0x145599, 0, 0.241, 0, 0.098, 0.016, 0.004)
  return p.finish()
}
