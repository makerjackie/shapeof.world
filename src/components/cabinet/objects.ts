import * as T from 'three'
import key from './art/key.bin?url'
import slide from './art/slide.bin?url'
import watch from './art/watch.bin?url'
import coin from './art/coin.bin?url'
import sonde from './art/sonde.bin?url'
import { itemVertex, metals, parachute, specimenGlass } from './jewels'
import { finish, loadStock } from './stock'
import { frost, handwriting, type Ice } from './frost'
import { seat } from './placement'
import type { Keepsake } from '~/lib/cabinet'

const stock = { lock: key, snowflake: slide, 'watch-movement': watch, 'qingming-scroll': coin, 'typhoon-eye': sonde }
export type Uniforms = Record<string, T.IUniform>

export async function assemble(item: Keepsake, lighting: Uniforms, signal: AbortSignal, liveIce?: Ice) {
  const id = item.id
  const geometry = await loadStock(stock[id], signal)
  const object = new T.Group(),
    materials: T.Material[] = [],
    textures: T.Texture[] = []
  const angle = { value: 0 },
    uniforms = { ...lighting, uAngle: angle }
  const material = (fragmentShader: string, options: T.ShaderMaterialParameters = {}) => {
    const mat = new T.ShaderMaterial({ vertexShader: itemVertex, fragmentShader, uniforms, ...options })
    materials.push(mat)
    return mat
  }
  let wheel: T.Mesh | undefined
  let impression: T.DataTexture | undefined
  if (item.id === 'snowflake') {
    const snow = await frost(item.sky, signal, liveIce),
      label = handwriting(item.day)
    impression = snow
    textures.push(label, snow)
    const maps = { ...uniforms, uInk: { value: label }, uSnow: { value: snow } }
    const solid = material(specimenGlass, { uniforms: maps })
    const clear = material(specimenGlass, { uniforms: maps, transparent: true, depthWrite: false, side: T.DoubleSide })
    clear.forceSinglePass = true
    object.add(new T.Mesh(geometry.paper, solid))
    geometry.crystal = finish(new T.PlaneGeometry(25.3, 25.3), 53)
    const ice = new T.Mesh(geometry.crystal, clear),
      cover = new T.Mesh(geometry.slides, clear)
    ice.renderOrder = 1
    cover.renderOrder = 2
    object.add(ice, cover)
  } else {
    const finish = id === 'typhoon-eye' ? material(parachute, { side: T.DoubleSide }) : material(metals)
    for (const [name, g] of Object.entries(geometry)) {
      const mesh = new T.Mesh(g, finish)
      object.add(mesh)
      if (name === 'balance') wheel = mesh
    }
  }
  return {
    item,
    object,
    angle,
    impression,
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
      for (const g of Object.values(geometry)) g.dispose()
      materials.forEach(m => m.dispose())
      textures.forEach(t => t.dispose())
    },
  }
}
export type Exhibit = Awaited<ReturnType<typeof assemble>>
