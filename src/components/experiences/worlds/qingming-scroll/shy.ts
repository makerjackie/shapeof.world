import type * as T from 'three'

/**
 * People thin out as the visitor's eyes come right up to them and are gone
 * before an arm or the back of a head fills the picture. Whoever reaches into
 * the picture from further away loses only that hand.
 */
export function shy<M extends T.Material>(m: M): M {
  const paint = m.onBeforeCompile, key = m.customProgramCacheKey; m.alphaToCoverage = true; m.customProgramCacheKey = () => `${key.call(m)}-shy`
  m.onBeforeCompile = (s, r) => {
    paint.call(m, s, r); const at = /\biA\b/.test(s.vertexShader) ? 'iA.xyz' : 'instanceMatrix[3].xyz'
    s.vertexShader = s.vertexShader.replace('#include <common>', 'varying float vShy;\n#include <common>').replace('#include <project_vertex>', `#include <project_vertex>
      { vec3 q = cameraPosition - ${at}; q.y = max(0., abs(q.y - .9) - 1.1); vShy = smoothstep(.75, 1.2, length(q)); }`)
    s.fragmentShader = s.fragmentShader.replace('#include <common>', 'varying float vShy;\n#include <common>').replace('#include <alphatest_fragment>', `#include <alphatest_fragment>
      diffuseColor.a *= vShy * smoothstep(.3, .65, distance(vAt, cameraPosition)); if (diffuseColor.a < .06) discard;`)
  }
  return m
}
