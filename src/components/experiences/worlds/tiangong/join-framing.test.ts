// @vitest-environment jsdom
import { PerspectiveCamera, Vector3, type Vector3Tuple } from 'three'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { atlas } from './anatomy.js'
import { cargoDemo } from './cargo-ui.js'
import { cabins } from './roam.js'
import { cameraFrom } from './engine.js'
import { coreAft, nodeFace, stops, wings } from './dimensions.js'
import { bind } from './host.js'
import { joining } from './join.js'
import { buildTour } from './tour.js'
import { Tiangong } from './Tiangong'
import html from './stage.html?raw'

// Only the WebGL host is stubbed. A legacy URL goes through the real component,
// then the same starting date is used to drive the six-stop timeline below.
const startStage = vi.hoisted(() => vi.fn())
vi.mock('./runtime.js', () => ({ mount: startStage }))
vi.mock('~/components/experiences/scoped-world/ScopedWorld', () => ({
  ScopedWorld: ({ mount }: { mount: (environment: object) => void }) => {
    mount({})
    return null
  },
}))
vi.mock('~/i18n/experience', () => ({ useExperienceI18n: () => (s: string) => s }))

const sizes = [[1440, 900], [390, 844], [360, 640], [844, 390], [667, 375]]
const point = (v: number[]) => new Vector3().fromArray(v)
const click = (id: string) => document.getElementById(id)!.click()

beforeEach(() => {
  document.body.innerHTML = html
  bind({ document, window })
})

describe('music on the station', () => {
  it.each(['animate', 'assemble', 'flowPlay', 'ride'])('only holds music on a manual pause of %s', id => {
    const pause = vi.fn()
    const noop = () => {}
    if (id === 'animate') buildTour(pause)
    if (id === 'assemble') atlas({}, noop, noop, noop, noop, noop, false, pause)
    if (id === 'flowPlay') cargoDemo(noop, noop, pause).display(true)
    if (id === 'ride') cabins(noop, noop, false, pause)
    click(id)
    expect(pause).toHaveBeenLastCalledWith(false)
    click(id)
    expect(pause).toHaveBeenLastCalledWith(true)
    click(id)
    expect(pause).toHaveBeenLastCalledWith(false)
  })
})

describe('the six assembly dates and the hands-on docking scene', () => {
  it.each(stops.map((s, i) => [i, s[0]] as const))('restores a link to date %i', (i, date) => {
    history.replaceState(null, '', '/tiangong?s=mode:1,step:' + i)
    const controls = { interacted: false, complete: false, registerInteraction() {}, completeOnboarding() {}, finish() {} }
    startStage.mockClear()
    renderToStaticMarkup(createElement(Tiangong, { controls }))
    const { start } = startStage.mock.calls[0]![1]
    expect(start).toMatchObject({ mode: 1, step: i })
    const tour = buildTour()
    const join = joining(tour, () => {})
    tour.seek(start.step)
    expect(document.querySelector('#event time')?.textContent).toBe(date)
    expect(document.querySelector('#history')?.classList.contains('joining')).toBe(false)
    expect(join.active).toBe(false)
  })

  it.each(sizes)('frames the two arcs and the complete T at %i × %i', (width, height) => {
    const lateral = height <= 510 && width > height
    const small = !lateral && width < height
    const tour = buildTour(), join = joining(tour, () => {})
    const frame = () => join.frame(width, height, small, lateral)
    const camera = new PerspectiveCamera(35, width / height)
    const compose = () => {
      const view = frame()
      camera.fov = view.fov
      camera.position.copy(point(cameraFrom(view.yaw, Math.PI - view.pitch, view.radius, view.offset)))
      camera.lookAt(point(view.offset))
      camera.rotateZ(Math.PI + view.roll)
      camera.updateProjectionMatrix()
      camera.projectionMatrix.elements[8] = -view.shift
      camera.projectionMatrix.elements[9] = -view.rise
      camera.updateMatrixWorld()
      return view
    }
    const project = (p: number[]) => {
      const v = point(p).project(camera)
      return [(1 + v.x) * width / 2, (1 - v.y) * height / 2] as const
    }

    join.begin()
    compose()
    const top = project([0, 0, -nodeFace - 11.6])
    const port = project([0, 0, -nodeFace])
    const base = project([0, 0, coreAft])
    expect(top[1]).toBeLessThan(port[1])
    expect(port[1]).toBeLessThan(base[1])
    expect(top[1]).toBeGreaterThan(0)
    expect(base[1]).toBeLessThan(.8 * height)
    click('fromFront')
    join.update(4)
    for (const side of [1, -1]) {
      expect(join.stage).toBe(side > 0 ? 'turnW' : 'turnM')
      const view = compose()
      const scale = small ? 1.22 : lateral ? 1.15 : 1.6
      const bar = height - (lateral ? 112 : 150)
      for (let i = 0; i < 31; i++) {
        const [a, b] = join.swing(13) as [Vector3Tuple, Vector3Tuple, number]
        const [x, y] = project(a), [u, v] = project(b)
        const distance = Math.hypot(u - x, v - y)
        if (i === 0) expect((u - x) * side).toBeGreaterThan(0)
        expect(Math.min(x, width - x, y, bar - y)).toBeGreaterThan(29 * scale)
        const tipX = x + 69 * scale * (u - x) / distance
        const tipY = y + 69 * scale * (v - y) / distance
        expect(Math.min(tipX, width - tipX, tipY, bar - tipY)).toBeGreaterThan(2)
        expect(frame()).toEqual(view)
        join.turn(.03)
      }
      join.turn(.02)
      // Neither release cuts to the next composition.
      expect(frame()).toEqual(view)
      if (side > 0) {
        expect(join.stage).toBe('come')
        join.update(1.39)
        expect(frame().radius).toBeLessThan(view.radius)
        for (let i = 0; i < 80; i++) join.update(.05)
      }
    }

    expect(join.stage).toBe('done')
    join.update(1)
    compose()
    const tips = [-1, 1].flatMap(s => [-1, 1].flatMap(t => [-1, 1].map(d =>
      project([s * wings.axis + d * wings.width / 2, 0, t * wings.span / 2]),
    )))
    const xs = tips.map(p => p[0]), ys = tips.map(p => p[1])
    const span = (values: number[]) => Math.max(...values) - Math.min(...values)
    expect(tips.every(([x, y]) => x > 0 && x < width && y > 0 && y < height)).toBe(true)
    expect(Math.max(span(xs) / width, span(ys) / height)).toBeGreaterThan(small ? .91 : .5)
    click('joinAll')
    expect(join.active).toBe(false)
    expect(tour.value).toBe(4)
  })
})
