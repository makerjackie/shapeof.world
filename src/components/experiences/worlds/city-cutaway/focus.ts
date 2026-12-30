import * as T from 'three'
import { mainsPower, supply, twilight } from './light-cycle'
import { storm as drain } from './mains'
import type { StepId } from './story'

/** Attention weights, not exposure. A zero names the subject. */
export const layers = ['street','road','soil','rock','office','pile','fiber','power','gas','water','storm','sewer','metro','river'] as const
export type Layer = (typeof layers)[number]
type Cast = Partial<Record<Layer, number>>
const lead: Partial<Record<StepId, Cast>> = {
  lamp: { power:0, street:0, road:.38, office:0, river:.6 },
  tap: { water:0, sewer:0, street:.78, road:.62, soil:.58 },
  pile: { office:0, pile:0, soil:.6, rock:0, street:.74, road:.7 },
  metro: { metro:0, soil:.65, rock:.64, street:.74, road:.65, power:.6 },
  storm: { storm:0, street:.7, road:0, river:.6, soil:.66 },
  tide: { storm:0, river:0, road:.66, street:.76, soil:.64 },
  outfall: { storm:0, river:0, road:0, street:.74, metro:.56, soil:.7, rock:.68 },
}
const below: Cast = { soil:.71, rock:.7, street:.74, road:.73, river:.78, metro:.77, office:.78 }
const entrance: Cast = { metro:0, road:0, storm:.45, street:.65 }

export function dimming(stage: StepId, id: Layer, at: Layer | undefined, live: number, watching = stage) {
  if (stage === 'slice' && at) return id === at ? 0 : below[id] ?? .86
  if (stage === 'lamp') {
    // The trains are fed separately and stand out during the power cut.
    if (id === 'metro') return 0
    if (id === 'power') return .8 * (1 - live)
    if (id === 'street') return 0
  }
  // While playing the very same storm, the reader can visit the inlet,
  // pumps or metro gate. Move the light with them, not with the clock.
  const cast = watching === 'metro' && stage !== watching ? entrance : lead[watching]
  return cast ? cast[id] ?? .84 : 0
}

const grade = `
  uniform float uDim;
  vec3 gradeCityLayer(vec3 c) {
    float l = dot(c, vec3(.2126,.7152,.0722));
    // Soft separation in linear light. Even the furthest context
    // keeps at least 84% of its luminance and 93% of its chroma.
    float focus = max(0., -uDim), other = max(0., uDim);
    vec3 ink = mix(c, vec3(l), .07*other - .10*focus);
    return max(ink,vec3(0.)) * (1. - .16*other + .13*focus*(1.-clamp(l,0.,1.)));
  }
`

/** Four mains run across the front of the storm shaft. As long as it rains they are cut open there, so the water can be followed all the way down. */
const across: readonly Layer[] = ['fiber', 'power', 'gas', 'water']
const cutOpen = `
  vec3 cutAt = cameraPosition - vViewPosition * mat3(viewMatrix);
  if (cutAt.z > 9.3 && abs(cutAt.x - ${drain.from.toFixed(2)}) < 1.02 * uGap) discard;
`

export function spotlight() {
  const gap = { value: 0 }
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
        const open = across.includes(layer) && m instanceof T.MeshStandardMaterial
        if (open) m.side = T.DoubleSide
        const platform = layer === 'metro' && m instanceof T.MeshStandardMaterial
        const inner = m.onBeforeCompile, key = m.customProgramCacheKey() + '|section' + indoors + open + platform
        m.customProgramCacheKey = () => key
        m.onBeforeCompile = (program, renderer) => {
          inner.call(m, program, renderer)
          program.uniforms.uDim = level[layer]
          if (indoors) program.uniforms.uPower = mainsPower
          if (indoors || platform) program.uniforms.uEvening = twilight
          program.fragmentShader = (indoors ? supply : '') +
            (indoors || platform ? 'uniform float uEvening;\n' : '') + grade + program.fragmentShader
            .replace('#include <colorspace_fragment>', (indoors ? `
              gl_FragColor.rgb *= mix(vec3(1.),mix(vec3(.46,.543,.79),vec3(1.47,1.20,1.04),feed(-50.)),uEvening);
            ` : platform ? `
              gl_FragColor.rgb *= mix(vec3(1.),vec3(1.96,1.75,1.28),uEvening);
            ` : '') +
              'gl_FragColor.rgb = gradeCityLayer(gl_FragColor.rgb);\n#include <colorspace_fragment>')
          if (!open) return
          program.uniforms.uGap = gap
          // The inside of a cut pipe is darker than its skin.
          program.fragmentShader = 'uniform float uGap;\n' + program.fragmentShader
            .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n' + cutOpen)
            .replace('gl_FragColor.rgb = gradeCityLayer(', 'if (!gl_FrontFacing) gl_FragColor.rgb *= .3;\ngl_FragColor.rgb = gradeCityLayer(')
        }
        m.needsUpdate = true
      }
    })
    return root
  }
  return {
    belong,
    update(stage: StepId, at: Layer | undefined, live: number, dt: number, snap: boolean, watching: StepId) {
      const f = snap ? 1 : 1 - Math.exp(-dt * 5.2)
      gap.value += ((stage === 'storm' || stage === 'tide' || stage === 'outfall' ? 1 : 0) - gap.value) * f
      for (const id of layers) {
        const weight = dimming(stage, id, at, live, watching)
        const goal = weight || (stage === 'street' || stage === 'return' ? 0 : -1)
        const next = level[id].value + (goal - level[id].value) * f
        level[id].value = Math.abs(goal - next) < .002 ? goal : next
      }
    },
  }
}
