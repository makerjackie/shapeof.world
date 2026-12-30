import { MeshoptSimplifier } from 'meshoptimizer/simplifier'
import * as T from 'three'
import { describe, expect, it } from 'vitest'
import { watchBatches } from './batches'
import { makeFinish, toneOf } from './finish'

function mechanism() {
  const root = new T.Group(), geometry = new T.SphereGeometry(1, 28, 20)
  const pivots = ['bezel', 'center', 'fork'].map(name => {
    const pivot = new T.Group()
    pivot.name = name
    const mesh = new T.Mesh(geometry, makeFinish('steelPolish', name))
    mesh.castShadow = true
    pivot.add(mesh)
    root.add(pivot)
    return { pivot, mesh }
  })
  const display = watchBatches(root, pivots.map(p => p.pivot))
  const batch = root.children.find((o): o is T.BatchedMesh => o instanceof T.BatchedMesh)!
  return { root, pivots, batch, display }
}

describe('watch finishes shared across moving parts', () => {
  it('shares a single filtered lamp shadow between direct light and reflections', () => {
    const steel = makeFinish('steelPolish')
    const shader = { ...T.ShaderLib.physical, uniforms: {} } as T.WebGLProgramParametersWithUniforms
    steel.onBeforeCompile(shader, {} as T.WebGLRenderer)
    const source = shader.fragmentShader
    expect(source.match(/getShadow\(\s*directionalShadowMap/g)).toHaveLength(1)
    expect(source).toMatch(/directLight\.color \*= .*\? lit :/)
    expect(source).toMatch(/reflectedLight\.indirectSpecular \*= .*lit/)
    steel.dispose()
  })
  it('retains separate pick targets, pivots and highlights, leaving the escapement on its own shader', async () => {
    await MeshoptSimplifier.ready
    const { display, batch, pivots } = mechanism()
    const [rim, gear, fork] = pivots
    expect(gear.mesh.material.visible).toBe(false)
    expect(fork.mesh.material.visible).toBe(true)
    rim.pivot.visible = false
    gear.pivot.position.set(2, 0, 1)
    gear.pivot.rotation.z = Math.PI / 2
    const tone = toneOf(gear.mesh.material)
    tone.fade.value = .25; tone.dim.value = .5; tone.glow.value = .75
    display.update('train', false)
    expect(batch.getVisibleAt(0)).toBe(false)
    expect(batch.getVisibleAt(1)).toBe(true)
    const actual = new T.Matrix4(), tint = new T.Color()
    batch.getMatrixAt(1, actual)
    batch.getColorAt(1, tint)
    expect(new T.Vector3(1, 0, 0).applyMatrix4(actual).toArray()).toEqual([2, 1, 1])
    expect(tint.toArray()).toEqual([.25, .5, .75])
    const picker = new T.Raycaster(new T.Vector3(2, 0, 3), new T.Vector3(0, 0, -1))
    gear.pivot.updateMatrixWorld()
    expect(picker.intersectObject(gear.pivot)[0]?.object).toBe(gear.mesh)
    display.dispose()
    expect(batch.parent).toBeNull()
    expect(gear.mesh.material.visible).toBe(true)
  })

  it('uses a reduced shadow only in wide shots and keeps both the case rim and display geometry intact', async () => {
    await MeshoptSimplifier.ready
    const { root, display, batch, pivots } = mechanism()
    const [rim, gear] = pivots
    const original = batch.getGeometryIdAt(1), outline = batch.getGeometryIdAt(0)
    const camera = new T.PerspectiveCamera()
    const args = [{} as T.WebGLRenderer, new T.Scene(), camera, camera, batch.geometry, new T.MeshDepthMaterial(), root] as const
    for (const stage of ['worn', 'spring', 'apart'] as const) {
      rim.mesh.castShadow = stage !== 'spring'
      display.update(stage, false)
      batch.onBeforeShadow(...args)
      expect(batch.getGeometryIdAt(0)).toBe(outline)
      expect(batch.getVisibleAt(0)).toBe(rim.mesh.castShadow)
      expect(batch.getGeometryIdAt(1) !== original).toBe(MeshoptSimplifier.supported && stage !== 'spring')
      batch.onAfterShadow(...args)
      expect(batch.getGeometryIdAt(1)).toBe(original)
      expect(batch.getVisibleAt(0)).toBe(true)
      expect(gear.mesh.geometry).toBe(rim.mesh.geometry)
    }
    display.dispose()
  })
})
