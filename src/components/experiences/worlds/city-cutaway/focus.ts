import * as T from 'three'
import { mainsPower } from './architecture-light'
import type { StepId } from './story'

/** Each part of the city that can be spoken about on its own. Whatever is
 * being talked about keeps its colour. The rest turns to pale plaster. */
export const layers = ['street','road','soil','rock','office','pile','fiber','power','gas','water','storm','sewer','metro','river'] as const
export type Layer = (typeof layers)[number]

const lead: Partial<Record<StepId, Partial<Record<Layer, number>>>> = {
  lamp: { power:0, street:0, road:.2, office:0, river:.4 },
  tap: { water:0, sewer:0, street:.78, road:.62, soil:.55 },
  pile: { office:0, pile:0, soil:.10, rock:0, street:.6, road:.7 },
  metro: { metro:0, soil:.5, rock:.5, street:.42, road:.6, power:.35 },
  storm: { storm:0, street:.3, road:0, river:.3, soil:.6 },
  tide: { storm:0, river:0, road:.3, street:.5, soil:.6 },
  outfall: { storm:0, river:0, road:0, street:.3, metro:.45, soil:.55, rock:.6 },
}
// The depth walk lights one stratum at a time.
const pale: Partial<Record<Layer, number>> = { soil:.8, rock:.8, street:.74, road:.74, river:.8, metro:.8, office:.82 }

const gloss = `
  uniform float uPale;
  vec3 plaster(vec3 c) {
    float l = dot(c, vec3(.2126,.7152,.0722));
    float v = mix(.40, .84, smoothstep(0., 1., sqrt(clamp(l, 0., 1.))));
    return mix(c, v * vec3(1., .98, .945), uPale);
  }
`

export function spotlight() {
  const level = Object.fromEntries(layers.map(id => [id, { value: 0 }])) as Record<Layer, { value: number }>
  const seen = new Set<T.Material>()
  /** `indoors` marks rooms that go dim when the street loses power. */
  function belong(root: T.Object3D, layer: Layer, indoors = false) {
    root.traverse(node => {
      if (!(node instanceof T.Mesh || node instanceof T.Points || node instanceof T.Sprite)) return
      const list: T.Material[] = Array.isArray(node.material) ? node.material : [node.material]
      for (const m of list) {
        if (seen.has(m)) continue
        seen.add(m)
        const inner = m.onBeforeCompile, key = m.customProgramCacheKey() + '|plaster' + indoors
        m.customProgramCacheKey = () => key
        m.onBeforeCompile = (program, renderer) => {
          inner.call(m, program, renderer)
          program.uniforms.uPale = level[layer]
          if (indoors) program.uniforms.uMains = mainsPower
          program.fragmentShader = (indoors ? 'uniform float uMains;\n' : '') + gloss + program.fragmentShader
            .replace('#include <colorspace_fragment>', (indoors ? 'gl_FragColor.rgb *= .42 + .58 * uMains;\n' : '') +
              'gl_FragColor.rgb = plaster(gl_FragColor.rgb);\n#include <colorspace_fragment>')
        }
        m.needsUpdate = true
      }
    })
    return root
  }
  return {
    belong,
    update(stage: StepId, at: Layer | undefined, live: number, dt: number, snap: boolean) {
      const cast = lead[stage]
      const f = snap ? 1 : 1 - Math.exp(-dt * 5.2)
      for (const id of layers) {
        // Without mains the whole street goes grey. The metro has its own supply and keeps its colour.
        const dead = stage !== 'lamp' ? 0 : id === 'power' ? .8 * (1 - live) : id === 'street' ? .62 * (1 - live) : id === 'metro' ? .84 * live : 0
        const goal = stage === 'lamp' && id === 'metro' ? dead : dead || (stage === 'slice' && at ? (id === at ? 0 : pale[id] ?? .86) : cast ? cast[id] ?? .84 : 0)
        const next = level[id].value + (goal - level[id].value) * f
        level[id].value = Math.abs(goal - next) < .002 ? goal : next
      }
    },
  }
}
