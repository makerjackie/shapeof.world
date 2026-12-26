import { Batch } from '../imaging/mesh'
import { drum, gasket, glow, ivory, nickel, sea, slate, warm } from './parts'
import { columnX, rowY } from './stock'
import { PICK } from './motion'

export type Finish = { ceramic: Batch; metal: Batch; glass: Batch; lights: Batch }

export function cabinet({ ceramic: c, metal: m, glass: g, lights: l }: Finish) {
  const left = -3.76, right = 1.37, center = (left + right) / 2
  const width = right - left
  c.box([center, 0.1, -0.93], [width, 0.2, 1.57], gasket, 0.022)
  c.box([center, 0.336, -0.953], [width + 0.08, 0.39, 1.69], ivory, 0.025)
  m.box([center, 1.61, -1.746], [width, 2.26, 0.054], slate)
  for (const x of [left, right]) {
    c.box([x, 1.63, -0.945], [0.115, 2.28, 1.71], ivory, 0.02)
    m.box([x, 1.616, -0.083], [0.04, 2.24, 0.026], nickel)
    m.box([x, 1.616, -0.067], [0.016, 2.24, 0.008], slate)
  }
  for (let i = 0; i < 5; i++) {
    const x = left + 0.517 + i * 1.024
    m.box([x, 0.33, -0.103], [0.997, 0.32, 0.018], nickel)
    c.box([x, 0.332, -0.093], [0.987, 0.312, 0.021], 0xe5e8df, 0.006)
    m.box([x, 0.42, -0.08], [0.174, 0.018, 0.012], slate, 0.004)
    for (let j = 0; j < 17; j++) m.box([x - 0.255 + j * 0.032, 0.25, -0.08], [0.013, 0.076, 0.007], nickel)
  }
  // Slightly inclined channels, dark gap between adjacent trays, rolled stainless leading edge.
  for (let j = 0; j < 11; j++) {
    const y = rowY(j)
    m.box([center, y + 0.004, -1.406], [4.88, 0.015, 0.605], 0x9daeb6, 0, [PICK.pitch, 0, 0])
    m.box([center, y - 0.015, -1.108], [4.9, 0.021, 0.022], 0xb8c8c9)
    m.box([center, y - 0.02, -1.094], [4.9, 0.008, 0.008], 0x538286)
    for (let i = 0; i <= 16; i++) {
      const x = columnX(i) - 0.15
      m.box([x, y + 0.034, -1.413], [0.006, 0.052, 0.59], 0xb4c8ca, 0, [PICK.pitch, 0, 0])
      if (i % 2 === 0 && i < 16) {
        c.box([x + 0.272, y - 0.012, -1.09], [0.101, 0.017, 0.006], ivory)
        m.box([x + 0.242, y - 0.012, -1.085], [0.025, 0.011, 0.005], slate)
      }
    }
  }
  for (const y of [0.555, 2.675]) {
    m.box([center, y, -0.31], [width, 0.097, 0.138], slate, 0.013)
    drum(m, [center, y, -0.239], 0.022, width, 0xc3cbd0, 'x')
    m.box([center, y + 0.038, -0.236], [width, 0.014, 0.014], nickel)
    for (let i = 0; i < 21; i++) drum(m, [left + 0.103 + 0.245 * i, y - 0.033, -0.238], 0.008, 0.014, nickel, 'z', 7)
  }
  c.box([center, 2.806, -0.941], [width + 0.11, 0.2, 1.714], ivory, 0.031)
  c.box([center, 2.773, -0.081], [width - 0.05, 0.098, 0.031], sea, 0.014)
  l.box([center - 0.245, 2.772, -0.062], [width - 0.64, 0.017, 0.01], glow)
  l.box([center, 2.693, -0.95], [width - 0.12, 0.018, 0.08], 0xffe3ad)
  for (let i = 0; i < 3; i++) drum(l, [1.1 - 0.065 * i, 2.772, -0.06], 0.014, 0.011, i === 0 ? warm : glow, 'z')
  // Enclosed picking aisle with a small transfer port through the front.
  g.box([center, 2.008, -0.131], [5.01, 1.332, 0.012], 0xaadddf)
  g.box([-1.769, 0.959, -0.131], [3.856, 0.758, 0.012], 0xabd9e2)
  g.box([1.016, 0.959, -0.131], [0.57, 0.758, 0.012], 0xaadddf)
  for (const x of [0.167, 0.713]) {
    m.box([x, 1.125, -0.121], [0.034, 0.42, 0.038], nickel, 0.008)
    m.box([x, 1.125, -0.099], [0.014, 0.375, 0.015], slate)
  }
  m.box([0.44, 1.335, -0.121], [0.58, 0.043, 0.05], slate, 0.01)
  l.box([0.44, 1.336, -0.092], [0.29, 0.012, 0.012], glow)

  // Adjacent, shallower cabinets for bins that do not use the picker.
  c.box([2.637, 0.083, -1.329], [2.2, 0.166, 0.807], slate)
  c.box([2.637, 0.553, -1.328], [2.255, 0.815, 0.907], nickel, 0.02)
  c.box([2.637, 1.757, -1.721], [2.252, 1.642, 0.102], 0x69828a)
  for (let k = 0; k < 3; k++) {
    const x = 1.55 + k * 1.086
    c.box([x, 1.757, -1.33], [0.086, 1.65, 0.88], ivory, 0.008)
    m.box([x, 1.772, -0.879], [0.031, 1.592, 0.022], nickel)
  }
  c.box([2.637, 2.616, -1.33], [2.255, 0.128, 0.91], ivory, 0.018)
  for (let k = 0; k < 2; k++) {
    const x = 2.093 + 1.086 * k
    g.box([x, 1.757, -0.886], [1.012, 1.56, 0.015], 0xaececb)
    m.box([x + (k ? -0.455 : 0.455), 1.592, -0.846], [0.022, 0.355, 0.052], 0x75888f, 0.007)
    l.box([x, 2.527, -1.05], [0.98, 0.014, 0.041], 0xffdeb2)
    for (let j = 0; j < 4; j++) {
      const y = 0.264 + j * 0.198
      c.box([x, y, -0.872], [1.061, 0.186, 0.03], ivory, 0.01)
      m.box([x, y + 0.049, -0.847], [0.409, 0.028, 0.033], slate, 0.008)
      m.box([x, y + 0.057, -0.827], [0.369, 0.012, 0.016], nickel)
    }
    for (let j = 0; j < 5; j++) {
      const y = 0.962 + j * 0.313
      c.box([x, y, -1.329], [1.032, 0.025, 0.776], ivory)
      for (let i = 0; i < 4; i++) {
        const slot = x - 0.36 + i * 0.24
        if ((k + i * 3 + j) % 9 === 0) continue
        const h = j < 2 ? 0.225 : 0.163
        c.box([slot, y + 0.011 + h / 2, -1.233], [0.224, h, 0.472], j % 2 ? 0xaadbd5 : 0xe3e6df, 0.008)
        c.box([slot, y + h, -1.232], [0.233, 0.028, 0.49], k === 0 ? sea : 0x7e9baa)
        c.box([slot, y + h / 2, -0.994], [0.108, 0.048, 0.006], ivory)
        m.box([slot, y + h / 2, -0.989], [0.054, 0.013, 0.006], slate)
      }
    }
  }
}
