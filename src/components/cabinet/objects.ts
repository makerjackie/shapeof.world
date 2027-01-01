import * as T from 'three'
import type { Sediment } from './sediment'
import { itemVertex } from './jewels'
import { finish, loadStock } from './stock'
import { frost, handwriting, type Ice } from './frost'
import { seat, poses } from './placement'
import { chestOf, type Keepsake, type Piece } from '~/lib/cabinet'

export type Pattern = {
  url: string
  shelf?: string
  paint: string
  double?: boolean
  ink?: [string, (day: string) => T.Texture]
  hourLine?: (hours: number) => number
  sediment?: () => Sediment
  envelope?: string
}

// Keep each chest's materials and stock list out of the other's first
// view. A closed, empty cabinet needs neither set of materials.
async function pattern(id: Piece) {
  const shelf: Partial<Record<Piece, Pattern>> =
    chestOf(id) === 'craft' ? (await import('./craft')).patterns : (await import('./nature')).patterns
  return shelf[id]!
}

export type Uniforms = Record<string, T.IUniform>

export async function assemble(
  item: Keepsake,
  lighting: Uniforms,
  signal: AbortSignal,
  liveIce?: Ice,
  onShelf = false,
) {
  const id = item.id
  const { shelf, url, paint, double, ink, hourLine, sediment, envelope } = await pattern(id)
  signal.throwIfAborted()
  const small = onShelf ? shelf : undefined
  const geometry = await loadStock(small ?? url, signal)
  let fine: Record<string, T.BufferGeometry> | undefined
  let detail: AbortController | undefined
  const object = new T.Group(),
    materials: T.Material[] = [],
    textures: T.Texture[] = []
  const hour = { value: new T.Vector2() }
  const swing = { value: 0 },
    state = { value: 0 }
  const parts: Record<string, T.Mesh> = {}
  const angle = { value: 0 },
    uniforms = {
      uSpan: { value: poses[id][0] },
      uSwing: swing,
      uState: state,
      uThrough: { value: null },
      uWall: { value: new T.Vector2() },
      uBacklight: { value: 0 },
      uScreen: { value: new T.Vector4(0, 0, 0, 0) },
      ...lighting,
      uAngle: angle,
    }
  const material = (fragmentShader: string, options: T.ShaderMaterialParameters = {}) => {
    const mat = new T.ShaderMaterial({ vertexShader: itemVertex, fragmentShader, uniforms, ...options })
    materials.push(mat)
    return mat
  }
  const soil = sediment?.()
  let wheel: T.Mesh | undefined
  let impression: T.DataTexture | undefined
  if (item.id === 'snowflake') {
    const snow = await frost(item.sky, signal, liveIce),
      label = handwriting(item.day)
    impression = snow
    textures.push(label, snow)
    const maps = { ...uniforms, uInk: { value: label }, uSnow: { value: snow } }
    const solid = material(paint, { uniforms: maps })
    const clear = material(paint, { uniforms: maps, transparent: true, depthWrite: false, side: T.DoubleSide })
    clear.forceSinglePass = true
    object.add(new T.Mesh(geometry.paper, solid))
    geometry.crystal = finish(new T.PlaneGeometry(25.3, 25.3), 53)
    const ice = new T.Mesh(geometry.crystal, clear),
      cover = new T.Mesh(geometry.slides, clear)
    ice.renderOrder = 1
    cover.renderOrder = 2
    object.add(ice, cover)
  } else {
    if (soil) Object.assign(uniforms, soil.uniforms)
    if (hourLine) Object.assign(uniforms, { uHour: hour })
    if (ink) {
      const [name, draw] = ink
      const map = draw(item.day)
      textures.push(map)
      Object.assign(uniforms, { [name]: { value: map } })
    }
    const wing =
      id === 'bee-swarm' ? material(paint, { side: T.DoubleSide, transparent: true, depthWrite: false }) : null
    if (wing) wing.forceSinglePass = true
    const finish = material(paint, { side: double ? T.DoubleSide : T.FrontSide })
    for (const [name, g] of Object.entries(geometry)) {
      const mat =
        wing && name.endsWith('Film')
          ? wing
          : name === 'glass' && envelope
            ? material(envelope, { transparent: true, depthWrite: false, side: T.DoubleSide })
            : finish
      const mesh = (parts[name] = new T.Mesh(g, mat))
      if (name === 'spark') mesh.visible = false
      if (mat.transparent) mesh.renderOrder = 2
      object.add(mesh)
      if (name === 'balance') wheel = mesh
    }
  }
  const exhibit = {
    item,
    object,
    angle,
    impression,
    swing,
    state,
    parts,
    soil,
    async refine() {
      if (!small) return
      if (!fine) {
        detail?.abort()
        detail = new AbortController()
        const { signal } = detail
        const full = await loadStock(url, signal)
        if (signal.aborted) {
          Object.values(full).forEach((g) => g.dispose())
          return
        }
        fine = full
        if (full.fuzz) {
          parts.fuzz = new T.Mesh(full.fuzz, parts.cuticle.material)
          object.add(parts.fuzz)
        }
      }
      for (const [key, g] of Object.entries(fine)) parts[key].geometry = g
      if (parts.fuzz) parts.fuzz.visible = true
    },
    shelve() {
      detail?.abort()
      if (fine) for (const [key, g] of Object.entries(geometry)) parts[key].geometry = g
      if (parts.fuzz) parts.fuzz.visible = false
      exhibit.act(0)
      exhibit.turn(0)
      soil?.update(new T.Vector3(0, 1, 0), 0, true)
    },
    act(amount: number, pulse = 0) {
      if (id === 'bee-swarm') {
        for (const key of ['foreL', 'foreR', 'hindL', 'hindR']) {
          const s = key.endsWith('L') ? -1 : 1,
            front = key.startsWith('fore')
          for (const part of [parts[key], parts[key + 'Film']]) {
            const p = new T.Vector3(s * 1.324, front ? 1.77 : 1.121, front ? 1.098 : 0.809)
            part.rotation.z = s * amount * (front ? 0.824 : 0.409)
            part.position.copy(p).applyQuaternion(part.quaternion).negate().add(p)
          }
        }
      }
      if (id === 'heartbeat') parts.ball.position.y = 12.394 * amount
      if (id === 'teeth') {
        parts.rear.position.x = -4.76 * amount
        parts.front.position.set(amount * 4.76, 0, Math.sin(amount * Math.PI) * 3.44)
        parts.front.rotation.y = amount * 1.99
      }
      if (hourLine) {
        const date = new Date()
        const angle = hourLine(date.getHours() + date.getMinutes() / 60)
        hour.value.set(Math.sin(angle), Math.cos(angle))
        const pivot = (m: T.Mesh, p: T.Vector3) => m.position.copy(p).applyQuaternion(m.quaternion).negate().add(p)
        parts.lid.rotation.x = -Math.min(1, amount * 1.38) * 2.12
        pivot(parts.lid, new T.Vector3(0, 29.81, 2.706))
        parts.style.rotation.y = ((Math.max(0, (amount - 0.275) / 0.725) - 1) * Math.PI) / 2
        pivot(parts.style, new T.Vector3(0, 0, 1.77))
      }
      state.value = amount
      swing.value = pulse
      if (id === 'sewing-machine') {
        for (const sign of [-1, 1]) {
          const m = sign > 0 ? parts.right : parts.left
          const a = sign * amount * 0.284
          m.rotation.z = a
          m.position.set(4.8 * Math.sin(a), 4.8 * (1 - Math.cos(a)), 0)
        }
      }
      if (id === 'campfire') parts.drawer.position.y = -46 * amount
      if (id === 'car-teardown') parts.spark.visible = amount > 0.24
    },
    turn(v: number) {
      if (!wheel) return
      angle.value = v
      wheel.rotation.z = v
    },
    place(dim: number[]) {
      const { x, y, z, tilt, turn, roll, scale } = seat(id, dim)
      object.position.set(x, y, z)
      object.rotation.set(tilt, turn, roll, 'YXZ')
      object.scale.setScalar(scale)
    },
    dispose() {
      object.removeFromParent()
      detail?.abort()
      if (fine) for (const g of Object.values(fine)) g.dispose()
      for (const g of Object.values(geometry)) g.dispose()
      materials.forEach((m) => m.dispose())
      textures.forEach((t) => t.dispose())
    },
  }
  exhibit.act(0)
  return exhibit
}
export type Exhibit = Awaited<ReturnType<typeof assemble>>
