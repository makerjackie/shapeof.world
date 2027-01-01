import { afterEach, describe, expect, it, vi } from 'vitest'
import * as T from 'three'
import { Furniture } from './Furniture'
import { framing, fronts, type Front } from './model'
import type { CabinetSound } from './sound'
import plans from './setting'

afterEach(() => vi.unstubAllGlobals())

function workshop(w: number, h: number, reduced = false) {
  const { format, total, scale } = framing(w, h)
  const plan = plans[format]
  const target = new T.Vector3().fromArray(plan.target)
  const eye = new T.PerspectiveCamera()
  eye.position.fromArray(plan.eye)
  eye.aspect = w / total
  eye.fov = T.MathUtils.radToDeg(2 * Math.atan(total / (2 * scale * eye.position.distanceTo(target))))
  eye.lookAt(target)
  eye.updateMatrixWorld()
  eye.updateProjectionMatrix()
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('pointer') ? w < 900 : reduced }))

  const background = new T.Scene(),
    finish = new T.ShaderMaterial()
  const stock: Record<string, T.BufferGeometry> = { case: new T.BufferGeometry(), desk: new T.BufferGeometry() }
  const area = document.createElement('div')
  const buttons = {} as Record<Front, HTMLButtonElement>
  for (const id of fronts) {
    const button = document.createElement('button')
    buttons[id] = button
    button.dataset.front = id
    button.setPointerCapture = vi.fn()
    area.appendChild(button)
    stock[id] = new T.BoxGeometry(136, 84, 120)
    if (id.startsWith('drawer')) stock['insert' + id.at(-1)] = new T.BoxGeometry(119, 10, 108)
  }

  const play = vi.fn()
  const actions = {
    pinned: vi.fn(),
    request: vi.fn(),
    backdrop: vi.fn(),
    view: () => ({ w, h, eye, total, scroll: 0 }),
    holding: () => false,
  }
  const sound = { wake: vi.fn(), play } as unknown as CabinetSound
  const furniture = new Furniture(background, format, stock, finish, area, sound, actions)
  furniture.arrange()
  const close = () => {
    furniture.dispose()
    finish.dispose()
    stock.case.dispose()
  }
  return { furniture, buttons, actions, play, close }
}

describe('reaching the moving fronts', () => {
  it.each([
    [1440, 900],
    [390, 844],
    [360, 640],
    [844, 390],
    [667, 375],
  ])('keeps each open leaf within reach at %i × %i', (w, h) => {
    const { furniture, buttons, actions, close } = workshop(w, h)
    const available = fronts.filter((id) => !buttons[id].hidden)
    expect(available).toHaveLength(4)
    for (const id of [...available, ...available.slice().reverse()]) {
      const button = buttons[id]
      const opening = button.getAttribute('aria-expanded') === 'false'
      button.click()
      expect(furniture.moving).toBe(true)
      expect(furniture.advance(performance.now() + 1000)).toBe(false)
      expect(furniture.moving).toBe(false)
      expect(furniture.opened.includes(id)).toBe(opening)
      const x = parseFloat(button.style.left),
        width = parseFloat(button.style.width)
      expect(width).toBeGreaterThanOrEqual(44)
      expect(x - width / 2).toBeGreaterThanOrEqual(0)
      expect(x + width / 2).toBeLessThanOrEqual(w)
    }
    expect(furniture.opened).toHaveLength(0)
    expect(actions.backdrop).toHaveBeenCalledTimes(4 * available.length)
    close()
    buttons.leftDoor.click()
    expect(furniture.moving).toBe(false)
    expect(actions.request).toHaveBeenCalledTimes(2 * available.length)
  })

  it('does not cut off the penumbra of a moving leaf or include the stationary case', () => {
    const { furniture, buttons, close } = workshop(1440, 900)
    const lamp = new T.PerspectiveCamera(62, 1, 145, 4000)
    lamp.position.set(-517, 624, 524)
    lamp.lookAt(0, 385, -57)
    lamp.updateMatrixWorld()
    const matrix = new T.Matrix4().multiplyMatrices(lamp.projectionMatrix, lamp.matrixWorldInverse)
    const bounds = new T.Vector4()
    buttons.drawer0.click()
    furniture.advance(performance.now() + 390)
    furniture.shadowBounds(matrix, bounds)
    const mesh = furniture.foreground.children.find((one) => one.layers.test(lamp.layers)) as T.Mesh
    const corners = mesh.geometry.attributes.position
    for (let i = 0; i < corners.count; i++) {
      const p = new T.Vector3().fromBufferAttribute(corners, i).applyMatrix4(mesh.matrix).project(lamp)
      expect(p.x * 0.5 + 0.5).toBeGreaterThan(bounds.x + 0.01)
      expect(p.y * 0.5 + 0.5).toBeGreaterThan(bounds.y + 0.01)
      expect(p.x * 0.5 + 0.5).toBeLessThan(bounds.z - 0.01)
      expect(p.y * 0.5 + 0.5).toBeLessThan(bounds.w - 0.01)
    }
    expect((bounds.z - bounds.x) * (bounds.w - bounds.y)).toBeLessThan(0.1)
    close()
  })

  it('tracks a finger, settles on release, and asks for no more frames at the end stop', () => {
    const { furniture, buttons, play, close } = workshop(390, 844, true)
    const drawer = buttons.drawer0
    const drag = (kind: string, y: number) => {
      drawer.dispatchEvent(
        Object.assign(new MouseEvent(kind, { clientX: 140, clientY: y, bubbles: true }), {
          pointerId: 4,
          isPrimary: true,
        }),
      )
    }
    drag('pointerdown', 300)
    drag('pointermove', 302)
    expect(furniture.moving).toBe(false)
    drag('pointermove', 334)
    expect(furniture.moving).toBe(true)
    drag('pointerup', 334)
    expect(furniture.advance(performance.now() + 3)).toBe(false)
    expect(furniture.opened).toEqual(['drawer0'])
    expect(play.mock.calls.flat()).toEqual(['runner', 'catch'])
    drag('pointerdown', 350)
    drag('pointermove', 320)
    drag('pointerup', 320)
    expect(furniture.advance(performance.now() + 3)).toBe(false)
    expect(furniture.opened).toEqual([])
    expect(play.mock.calls.flat()).toEqual(['runner', 'catch', 'runner', 'shut'])
    close()
  })
})
