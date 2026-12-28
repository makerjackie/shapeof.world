import type { ImageGrid, SceneProps } from '../contract'
import { chip, cyan, dim, gold, light, mint, navy, newModel, path, periwinkle, plate, solid } from './parts'
import { add, clamp, curve, type Assembly, type V } from './space'

export function cropCell(grid: ImageGrid, index: number) {
  const row = Math.floor(index / grid.w), col = index % grid.w
  const x = 42 * col, y = 42 * row
  const w = Math.min(42, grid.width - x), h = Math.min(42, grid.height - y)
  return {
    col, row, slot: row * (grid.w + 1) + col + 1,
    uv: [x / grid.width, y / grid.height, w / grid.width, h / grid.height] as [number, number, number, number],
    w, h,
  }
}

/** Map the illustrative signed mean luma to a monotone dark-blue-to-mint scale. */
export function featureTone(value: number) {
  const t = clamp((value + 1) * .5, 0, 1)
  return (Math.round(14 + 117 * t) << 16) + (Math.round(34 + 212 * t) << 8) + Math.round(64 + 153 * t)
}

function sequence(m: Assembly, p: SceneProps, grid: ImageGrid, index: number, from: V, aspect: number) {
  const tall = aspect < .94, across = aspect > 2.35
  // Fold by index. A violet slot is IMAGE_NEW_LINE regardless of the display wrap.
  const cols = Math.ceil(Math.sqrt(grid.count * 1.36)), rows = Math.ceil(grid.count / cols)
  const step = across || tall ? Math.min(.48,5.43/cols,3.94/rows) : Math.min(.41,4.46/cols,3.51/rows)
  const center: V = tall ? [0,-1.34,.17] : across ? [3.48,-.52,.17] : [2.82,.69,.17]
  const label: V = tall ? [0,1.24,.48] : across ? [3.47,2.18,.48] : [2.78,2.98,.48]
  const at = (n: number): V => add(center, [((n % cols) - (cols - 1) / 2) * step, ((rows - 1) / 2 - Math.floor(n / cols)) * step, 0])
  const chosen = p.imageSlot != null && p.imageSlot >= 0 ? p.imageSlot : cropCell(grid, index).slot
  for (let n = 0; n < grid.count; n++) {
    const pos = at(n)
    const size: V = [step * .86, step * .86, step * .42]
    const boundary = n === 0 || n === grid.count - 1
    if (boundary || n % (grid.w + 1) === 0) {
      const on = chosen === n
      const pin = add(pos, [0, 0, on ? .23 : .07])
      solid(m, pin, [size[0], size[1], on ? .54 : .18], boundary ? gold : periwinkle, { hot: true, pick: ['slot', n] })
      if (on) {
        const sign = n === 0 ? 'START' : n === grid.count - 1 ? 'END' : '↵'
        plate(m, label, [1.94, .73, .14], { title: sign, detail: '#' + n, mono: true }, gold, ['slot', n], true)
        path(m, [add(pin, [0, 0, .31]), label], gold, 1.84, true)
        light(m, add(pin, [0, 0, .31]), .93, gold, .59)
      }
      continue
    }
    const id = n - 1 - Math.floor((n - 1) / (grid.w + 1))
    const current = chosen === n
    const value = p.features?.[n]
    if (current) {
      const port = add(pos, [0, 0, .36])
      solid(m, add(pos, [0, 0, .15]), [step * 1.22, step * 1.22, .39], gold, { pick: ['patch', id], hot: true })
      // Route a tall view around the numeric plaque, even when its source
      // and destination both lie on the centre column.
      if (tall && value != null) {
        const x = from[0] + port[0] < 0 ? -1.78 : 1.78
        const upper: V = [x,1.91,.63], lower: V = [x,.55,.63]
        path(m,[
          ...curve(from,add(from,[0,-.45,1.04]),add(upper,[0,.34,.21]),upper,10),
          ...curve(lower,add(lower,[0,-.28,.12]),add(port,[x*.25,.43,.89]),port,10),
        ],gold,2.32,true)
      } else path(m,curve(from,add(from,[.64,0,1.18]),add(port,[-.31,0,1.68]),port),gold,2.32,true)
      light(m, port, .86, gold, .49)
      if (value != null) {
        plate(m, label, [2.46, .72, .16], { title: 'Y′ ' + value.toFixed(2), mono: true }, navy, ['patch', id])
        path(m, [port, label], gold, 1.42)
      }
    }
    // Uniform cell boundaries encode positions. Only actual teaching features drive colour.
    solid(m, current ? add(pos, [0, 0, .38]) : pos, size, value == null ? dim : featureTone(value), {
      pick: ['patch', id],
    })
  }
  // The text follows the expanded image, including any appended miniature candidates.
  const count = Math.max(0, p.tokens.length - 1)
  if (across) {
    // Read the trailing text up the right-hand edge, starting at the last
    // image slot. The selected token keeps the same click and movement IDs.
    const delta = Math.min(.43,3.06 / Math.max(1,count))
    const begin: V = [8.42,-(count * delta + 1.76) * .5,.32]
    const last = at(grid.count-1)
    path(m,curve(last,add(last,[.27,-.5,.15]),add(begin,[-.84,0,.22]),begin),mint,1.65,true)
    for (let i = 0; i < p.tokens.length; i++) {
      if (i === p.selected) chip(m,p,add(begin,[0,.91 + i * delta,0]),2.41,false)
      else {
        const y = i < p.selected ? i * delta : (i - 1) * delta + 2.14
        solid(m,add(begin,[0,y,0]),[.83,delta * .81,.23],cyan,{pick:['token',i]})
      }
    }
    return
  }
  const spacing = Math.min(.305, 2.21 / Math.max(1, count))
  const start: V = [(tall ? -1.15 : 1.73) - count * spacing * .5,tall ? -4.31 : -2.13,.32]
  const last = at(grid.count - 1)
  path(m, curve(last, add(last, [0, -.74, .07]), add(start, [-.39, .37, .22]), start), mint, 1.65, true)
  for (let i = 0; i < p.tokens.length; i++) {
    if (i === p.selected) {
      chip(m, p, add(start, [1.14 + i * spacing, 0, 0]), 1.8, false)
    } else {
      const x = i < p.selected ? i * spacing : (i - 1) * spacing + 2.35
      solid(m, add(start, [x, 0, 0]), [spacing * .81, .51, .23], cyan, { pick: ['token', i] })
    }
  }
}

export function vision(p: SceneProps, aspect = 1): Assembly {
  const m = newModel(-.14, .16, .015)
  const grid = p.grid
  if (!grid || !p.picture) {
    chip(m, p, [0, 0, 0], 2.86)
    return m
  }
  const step = p.imageStep
  const tall = aspect < .94, across = aspect > 2.35
  const index = p.patch == null || p.patch < 0
    ? Math.floor(grid.h / 2) * grid.w + Math.floor(grid.w / 2)
    : clamp(p.patch, 0, grid.w * grid.h - 1)
  const front = cropCell(grid, index)
  const [u, v, du, dv] = front.uv
  const target = step === 2 ? (across ? 7.14 : tall ? 5.79 : 4.9) : 5.76
  const ratio = Math.min(target / grid.width,5.17 / grid.height)
  const w = grid.width * ratio, h = grid.height * ratio
  const eye: V = tall ? [0,h / 2 + (step === 2 ? 1.98 : .19),-.31]
    : [-w / 2 - .11,step === 2 ? .26 : .62,-.31]
  solid(m, add(eye, [0, 0, -.12]), [w + .17, h + .17, .24], 0x297787, { surface: 'enamel', back: true })
  solid(m, eye, [w, h, .15], mint, { surface: 'screen', pick: ['patch', 0],
    photo: { uv: [0, 0, 1, 1], grid, step } })
  const at = add(eye, [(u + du / 2 - .5) * w, (.5 - v - dv / 2) * h, .29])
  m.lookAt = at
  const lift: V = [du * w, dv * h, .12]
  solid(m, add(at, [0, 0, -.076]), [lift[0] + .075, lift[1] + .075, .217], gold, { hot: true, pick: ['patch', index] })
  solid(m, at, lift, gold, { photo: { uv: front.uv }, pick: ['patch', index] })
  light(m, at, .75, gold, .28)
  if (step === 2) {
    sequence(m,p,grid,index,at,aspect)
    return m
  }
  // Show the actual 3×3 neighbourhood, including explicit padding in incomplete cells.
  const carried: V = tall ? [-1.69,-1.18,.41] : across
    ? [eye[0] - w * .5 - 1.62,eye[1],.41]
    : [eye[0], eye[1] - h * .5 - .96, .41]
  chip(m, p, carried, 1.84, false)
  const lens: V = tall ? [1.43,-1.72,.56] : [across ? 2.86 : 2.12,.81,.56]
  const pitch = step === 0 ? .94 : .79
  for (let i = 0; i < 9; i++) {
    const x = i % 3, y = Math.floor(i / 3)
    const here = add(lens, [(x - 1) * pitch, (1 - y) * pitch, step === 0 ? (x - y) * .071 : 0])
    const edge = pitch * (step === 0 ? .89 : .96)
    if (x * 14 < front.w && y * 14 < front.h) {
      solid(m, here, [edge, edge, .14], tintForPhoto(step), {
        photo: { uv: [u + x * 14 / grid.width, v + y * 14 / grid.height, 14 / grid.width, 14 / grid.height] },
        pick: ['patch', index],
      })
    } else {
      plate(m, here, [edge, edge, .14], { title: '0' }, dim, ['patch', index])
    }
  }
  const inlet = add(lens,tall ? [0,1.5 * pitch,-.19] : [-1.5 * pitch,0,-.19])
  path(m,curve(at,add(at,[.35,tall ? -.43 : .43,1.3]),add(inlet,tall ? [0,.7,.07] : [-.91,0,.07]),inlet),gold,1.91,true)
  if (step === 1) {
    const out: V = tall ? [-1.69,-2.75,.71] : [lens[0],-1.95,.71]
    const value = p.features?.[front.slot]
    if (value != null) {
      plate(m, out, [2.29, 1.06, .23], {
        title: 'Y′', detail: value.toFixed(3), mono: true, ink: value > .35 ? 0x071f26 : 0xe9fbff,
      }, featureTone(value), ['patch', index])
    } else solid(m, out, [1.19, 1.19, .17], dim, { pick: ['patch', index] })
    for (const i of [-1,0,1]) {
      const a = add(lens,tall ? [-pitch * 1.52,pitch * i,0] : [pitch * i,-pitch * 1.52,0])
      path(m,[a,add(out,tall ? [1.08,0,0] : [0,.51,0])],mint,1.32,true)
    }
    light(m, out, 2.8, mint, .21)
  } else {
    plate(m,tall ? [-1.69,-2.76,.65] : add(lens,[0,-2.12,.07]), [2.4, .67, .17], { title: '14 × 14 px', mono: true }, navy, ['patch', index])
  }
  return m
}

const tintForPhoto = (step: number) => step === 0 ? navy : mint
