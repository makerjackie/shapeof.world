/**
 * Orthographic 3D coordinates shared by the GPU, the software projection and picking.
 * Layout is illustrative. Only input counts, selected indices and weights encode data.
 */
import type { ImageGrid, SceneProps } from '../contract'

export type V = [number, number, number]
export type Pick = Parameters<SceneProps['onPick']>
export type Surface = 'metal' | 'board' | 'foil' | 'enamel' | 'screen' | 'orb'
export interface Print {
  title: string
  detail?: string
  ink?: number
  mono?: boolean
  large?: boolean // Larger x-height for small, single-line schematic labels.
}
export interface Photo {
  // Normalized source rectangle, top-left origin.
  uv: [number, number, number, number]
  grid?: ImageGrid
  step?: 0 | 1 | 2
}
export interface Block {
  at: V
  size: V
  color: number
  surface?: Surface
  mark?: Print
  photo?: Photo
  pick?: Pick
  // Where this plate sits in the sequential walkthrough (0..1).
  phase?: number
  hot?: boolean
  // Spherical nodes use equal dimensions. Energy is normalised within one column.
  energy?: number
  ring?: number
  carry?: boolean
  back?: boolean
}
export interface Path {
  points: V[]
  color: number
  width: number
  moving?: boolean
  opacity?: number
  interval?: [number, number] // fraction of one traversal spent on this path
  pick?: Pick
  phase?: number
}
export interface Aura { at: V; size: number; color: number; strength: number }
export interface Pose { yaw: number; pitch: number; roll: number }
export interface Assembly {
  blocks: Block[]
  paths: Path[]
  lights: Aura[]
  pose: Pose
  magnify: number
  rate?: number // presentation clock for long traversals
  // A fixed ruler keeps two readings comparable even when their panel contents change.
  bounds?: [V, V]
  lookAt?: V
}
export const clamp = (n: number, low: number, high: number) => Math.max(low, Math.min(high, n))
export const add = (a: V, b: V): V => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
export const mul = (a: V, k: number): V => [a[0] * k, a[1] * k, a[2] * k]
export const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const rgb = (color: number): V => [(color >> 16) / 255, ((color >> 8) & 255) / 255, (color & 255) / 255]
export function tint(color: number, strength: number) {
  const [r, g, b] = rgb(color).map(v => Math.round(255 * clamp(v * strength, 0, 1)))
  return (r << 16) + (g << 8) + b
}
export function curve(a: V, b: V, c: V, d: V, steps = 18): V[] {
  return Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps, s = 1 - t
    return add(add(mul(a, s ** 3), mul(b, 3 * s * s * t)), add(mul(c, 3 * s * t * t), mul(d, t ** 3)))
  })
}

export interface Basis { right: V; up: V; near: V }
export interface Carry { pivot: V; shift: V; magnification: number; amount: number }
export interface Frame extends Basis {
  carry?: Carry
  width: number
  height: number
  // CSS pixels per model unit. Keep picking independent of canvas DPR.
  scale: number
  x: number
  y: number
}

export function axes({ yaw, pitch, roll }: Pose): Basis {
  const cy = Math.cos(yaw), sy = Math.sin(yaw)
  const cp = Math.cos(pitch), sp = Math.sin(pitch)
  const cr = Math.cos(roll), sr = Math.sin(roll)
  const right: V = [cy, 0, -sy]
  const up: V = [-sy * sp, cp, -cy * sp]
  return {
    right: add(mul(right, cr), mul(up, -sr)),
    up: add(mul(right, sr), mul(up, cr)),
    near: [sy * cp, sp, cy * cp],
  }
}

/** Fit the whole assembly, including projecting cables, without allocating corner vertices. */
export function fit(model: Assembly, width: number, height: number, pose = model.pose): Frame {
  const basis = axes(pose)
  const { right, up } = basis
  let left = Infinity, bottom = Infinity, top = -Infinity, rightEdge = -Infinity
  function include(at: V, dx = 0, dy = 0) {
    const x = dot(at, right), y = dot(at, up)
    left = Math.min(left, x - dx)
    rightEdge = Math.max(rightEdge, x + dx)
    bottom = Math.min(bottom, y - dy)
    top = Math.max(top, y + dy)
  }
  const extent = (s: V, a: V) => .5 * (s[0] * Math.abs(a[0]) + s[1] * Math.abs(a[1]) + s[2] * Math.abs(a[2]))
  if (model.bounds) {
    const [at, size] = model.bounds
    include(at, extent(size, right), extent(size, up))
  } else {
    for (const b of model.blocks) include(b.at, extent(b.size, right), extent(b.size, up))
    for (const p of model.paths) for (const v of p.points) include(v)
  }
  if (!Number.isFinite(left)) {
    left = bottom = -1
    rightEdge = top = 1
  }
  const scale = .87 * Math.min(width / Math.max(.01, rightEdge - left), height / Math.max(.01, top - bottom))
  return { ...basis, width, height, scale, x: .5 * (left + rightEdge), y: .5 * (top + bottom) }
}

/** Guided close-ups keep every label in view, including on the short landscape stage. */
export function guided(frame: Frame, zoom: number, panX: number, panY: number): Frame {
  const scale = Math.min(zoom, .948 / .87) * frame.scale
  const margin = Math.max(0, .976 - .87 * scale / frame.scale) / (2 * scale)
  return {
    ...frame, scale,
    x: frame.x + clamp(panX, -margin * frame.width, margin * frame.width),
    y: frame.y + clamp(panY, -margin * frame.height, margin * frame.height),
  }
}

export function project(frame: Frame, p: V): V {
  return [
    frame.width / 2 + frame.scale * (dot(p, frame.right) - frame.x),
    frame.height / 2 - frame.scale * (dot(p, frame.up) - frame.y),
    dot(p, frame.near),
  ]
}

export function mergedIndex(grid: ImageGrid, u: number, v: number): number {
  // A partial 3×3 at the right or bottom edge is padded, never stretched.
  const col = clamp(Math.floor(u * grid.width / 42), 0, grid.w - 1)
  const row = clamp(Math.floor(v * grid.height / 42), 0, grid.h - 1)
  return row * grid.w + col
}

export function movingBlock(frame: Frame, b: Block): Block {
  if (!frame.carry || !b.carry) return b
  const { pivot, shift, magnification } = frame.carry
  const scaled = mul(add(b.at, mul(pivot, -1)), magnification)
  return { ...b, at: add(add(pivot, shift), scaled), size: mul(b.size, magnification) }
}

// Screen-space distance to the actual projected polyline. Opaque bodies and
// their contact pads take precedence over wires passing behind them.
function wirePick(frame: Frame, paths: Path[], px: number, py: number, touch: boolean) {
  let choice: Pick | undefined
  let best = Infinity
  for (const line of paths) {
    if (!line.pick || !line.points.length || line.opacity === 0) continue
    const tolerance = (touch ? 8 : 4) + .65 * line.width
    const start = line.points[0]
    let x = dot(start, frame.right), y = dot(start, frame.up)
    const vx = (px - frame.width * .5) / frame.scale + frame.x
    const vy = (frame.height * .5 - py) / frame.scale + frame.y
    for (let i = 1; i < line.points.length; i++) {
      const end = line.points[i]
      const u = dot(end, frame.right), v = dot(end, frame.up)
      const dx = u - x, dy = v - y, a = vx - x, b = vy - y
      const t = clamp((a * dx + b * dy) / Math.max(1e-12, dx * dx + dy * dy), 0, 1)
      const d = Math.hypot(a - dx * t, b - dy * t) * frame.scale
      // Near crossings, prefer visible/highlighted wires over faint context.
      const rank = d - .72 * (line.opacity ?? 1) - .16 * line.width
      if (d <= tolerance && rank < best) {
        choice = line.pick
        best = rank
      }
      x = u
      y = v
    }
  }
  return choice
}

export function rayPick(frame: Frame, blocks: Block[], px: number, py: number, paths?: Path[], touch = false): Pick | undefined {
  const x = (px - frame.width / 2) / frame.scale + frame.x
  const y = (frame.height / 2 - py) / frame.scale + frame.y
  const origin = add(mul(frame.right, x), mul(frame.up, y))
  const dir = frame.near
  let pick: Pick | undefined
  let depth = -Infinity
  let nearest = touch ? 14 : 11
  let padded: Pick | undefined
  for (const part of blocks) {
    const block = movingBlock(frame, part)
    const { at, size, photo } = block
    if (!block.pick) continue
    if (block.surface === 'orb') {
      // Orthographic ray/sphere intersection matches the analytic GPU surface,
      // including two partially occluded neurons on the same projected line.
      const dx = dot(at, frame.right) - x, dy = dot(at, frame.up) - y
      const d2 = dx * dx + dy * dy
      const r2 = .25 * size[0] * size[0]
      if (d2 <= r2) {
        const near = dot(at, dir) + Math.sqrt(r2 - d2)
        if (near > depth) { depth = near; pick = block.pick }
      } else {
        const d = Math.sqrt(d2) * frame.scale
        if (d < nearest) { nearest = d; padded = block.pick }
      }
      continue
    }
    let low = -Infinity, high = Infinity
    for (let axis = 0; axis < 3; axis++) {
      const d = dir[axis], delta = at[axis] - origin[axis], half = size[axis] * .5
      if (Math.abs(d) < 1e-7) {
        if (Math.abs(delta) > half) { low = Infinity; high = -Infinity; break }
      } else {
        const a = (delta - half) / d, b = (delta + half) / d
        low = Math.max(low, Math.min(a, b))
        high = Math.min(high, Math.max(a, b))
      }
    }
    if (low <= high && high > depth) {
      depth = high
      pick = block.pick
      if (photo?.grid) {
        const uvX = (origin[0] + dir[0] * high - at[0]) / size[0] + .5
        const uvY = .5 - (origin[1] + dir[1] * high - at[1]) / size[1]
        pick = ['patch', mergedIndex(photo.grid, uvX, uvY)]
      }
    } else if (!pick && !photo?.grid) {
      // Bridge the narrow air gaps between fins and between the 384 expert keys.
      const [u, v] = project(frame, at)
      const distance = Math.hypot(u - px, v - py)
      if (distance < nearest) { nearest = distance; padded = block.pick }
    }
  }
  return pick ?? padded ?? (paths ? wirePick(frame, paths, px, py, touch) : undefined)
}

/** Adapt a planar instrument in model space. Photos, spheres and the physical
 * token retain their proportions, including all of its edge contacts. */
export function stretchPanel(m: Assembly, sx: number, sy: number) {
  const scale = ([x,y,z]: V): V => [x*sx,y*sy,z]
  const token = m.blocks.find(b => b.carry && b.mark)
  const [x,y] = token?.at ?? [0,0]
  const move = (v: V): V => [v[0]+x*(sx-1),v[1]+y*(sy-1),v[2]]
  const attach = (v: V): V => token && Math.abs(v[0]-x) < token.size[0]/2
    && Math.abs(v[1]-y) < token.size[1]/2 ? move(v) : scale(v)
  for (const b of m.blocks) {
    b.at = b.carry ? move(b.at) : scale(b.at)
    if (b.carry) continue
    if (b.surface !== 'orb' && !b.photo) b.size = scale(b.size)
    if (b.mark) b.mark = { ...b.mark,large:true }
  }
  for (const path of m.paths) path.points = path.points.map(attach)
  for (const aura of m.lights) aura.at = attach(aura.at)
  if (m.lookAt) m.lookAt = scale(m.lookAt)
  if (m.bounds) m.bounds = [scale(m.bounds[0]),scale(m.bounds[1])]
}
