import * as T from 'three'
import { describe, expect, it, vi } from 'vitest'
import type { Lens } from './lens'
import { prepareSurfaces } from './optics'

function stage(render: T.WebGLRenderer['render']) {
  const old = new T.Group(), room = new T.HemisphereLight()
  const oldLamp = new T.PointLight(), lamp = new T.PointLight()
  old.add(oldLamp)
  const scene = new T.Scene(), root = new T.Group()
  const mist = new T.Fog('#121422'), incoming = new T.Fog('#285450')
  scene.add(room,old)
  scene.fog = mist
  room.layers.enable(4)
  const geometry = new T.PlaneGeometry()
  geometry.setDrawRange(1,3)
  const face = new T.Mesh(geometry,new T.MeshStandardMaterial())
  face.layers.enable(2)
  const hidden = new T.Mesh()
  hidden.visible = false
  root.add(lamp,face,face.clone(),hidden,new T.Mesh())
  const lens: Lens = {
    root, mist:{ color:'#285450',near:1,far:15 },
    shot:() => ({ eye:[1,2,3],look:[0,0,0] }), frame:() => {},
  }
  const target = new T.WebGLRenderTarget(10,10), test = new T.WebGLRenderTarget(1,1)
  const setRenderTarget = vi.fn()
  const advance = prepareSurfaces({ render, getRenderTarget:() => target, setRenderTarget },scene,lens,incoming,() => test)
  root.visible = false
  scene.add(root)
  return { advance, scene, root, face, lamp, oldLamp, room, mist, incoming, setRenderTarget, target, test }
}

const idle = { timeRemaining: () => 14 }

describe('preparing the next digestive surface', () => {
  it('waits for spare time and handles each visible material once across idle callbacks', () => {
    const render = vi.fn()
    const { advance, setRenderTarget } = stage(render)
    expect(advance({ timeRemaining: () => 2 })).toBe(true)
    expect(setRenderTarget).not.toHaveBeenCalled()
    expect(render).not.toHaveBeenCalled()
    expect(advance({ timeRemaining: () => render.mock.calls.length ? 1 : 10 })).toBe(true)
    expect(render).toHaveBeenCalledTimes(1)
    expect(advance(idle)).toBe(false)
    expect(advance(idle)).toBe(false)
    expect(render).toHaveBeenCalledTimes(2)
  })

  it('prepares the actual lighting with an empty draw range, excluding the outgoing set', () => {
    const view = stage((scene,camera) => {
      expect(scene).toBe(view.scene)
      expect(view.scene.fog).toBe(view.incoming)
      expect(view.root.visible).toBe(true)
      expect(camera.layers.test(view.room.layers)).toBe(true)
      expect(camera.layers.test(view.lamp.layers)).toBe(true)
      expect(camera.layers.test(view.oldLamp.layers)).toBe(false)
      if (camera.layers.test(view.face.layers)) {
        expect(view.face.geometry.drawRange.count).toBe(0)
        expect(view.face.frustumCulled).toBe(false)
      }
    })
    expect(view.advance(idle)).toBe(false)
    expect(view.setRenderTarget.mock.calls).toEqual([[view.test],[view.target]])
    expect(view.scene.fog).toBe(view.mist)
    expect(view.root.visible).toBe(false)
  })

  it('restores lights, material range, object visibility and target if preparation fails', () => {
    const view = stage(() => { throw new Error('context lost') })
    expect(() => view.advance(idle)).toThrow('context lost')
    expect(view.setRenderTarget).toHaveBeenLastCalledWith(view.target)
    expect(view.face.geometry.drawRange).toEqual({ start:1, count:3 })
    expect(view.face.frustumCulled).toBe(true)
    expect(view.face.layers.mask).toBe(5)
    expect(view.lamp.layers.mask).toBe(1)
    expect(view.room.layers.mask).toBe(17)
    expect(view.root.visible).toBe(false)
    expect(view.scene.fog).toBe(view.mist)
  })
})
