/**
 * Andromeda (M31) at its true place and orientation, ray-marched with the same galaxy model as
 * the Milky Way (scene/cosmic/galaxy.ts) inside a sphere of the node's radius: disc, bulge,
 * arms and dust, inclined 77° with its major axis at position angle 38° (de Vaucouleurs 1958;
 * Walterbos & Kennicutt 1987), scaled ×1.25 (its disc is larger than ours). The arm pattern is
 * the Milky Way model's, not M31's own (示意): shape, size, place and tilt are M31's.
 *
 * Exposure follows the Milky Way pass (the eye's height above our disc), so seen from inside
 * our disc it is the faint smudge of the night sky and from outside it is a galaxy.
 */
import { AdditiveBlending, BackSide, Group, Matrix3, Mesh, Points, ShaderMaterial, SphereGeometry, Vector3 } from 'three'
import { smoothstep } from '../weights'
import type { FrameDraw } from '../../engine/frame'
import { convertPoint } from '../../engine/relative'
import { getNode } from '../../engine/scale-graph'
import { KPC_M } from '../../engine/spike-graph'
import { pointSprite } from '../cosmos'
import type { FrameContext, VisualContext, VisualFactory, VisualInstance } from '../visual-types'
import { eyeInNode, GALAXY_GLSL, galaxyExposure, galaxyMap, galaxyMapMix, MAP_LEVELS, smallGalaxyBoost } from './galaxy'
import { diskAxes } from './satellites'
import { loadGalaxies } from './universe'

/** M31 disc axes in galactic coordinates: x = major axis, y = minor axis, z = disc normal. */
export const m31Axes = () => diskAxes(10.6847, 41.269, 38, 77)

/** M31's disc relative to the Milky Way model (kpc per model kpc). */
const M31_SCALE = 1.25

const VERT = /* glsl */ `
uniform vec3 uEyeNode;
varying vec3 vRay;
void main() {
  vRay = position - uEyeNode;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`

const FRAG = /* glsl */ `
uniform vec3 uEyeLocal;     // eye in the M31 model frame (model kpc)
uniform mat3 uNodeToLocal;  // node (galactic) axes → M31 disc axes
uniform float uPxAngle;
uniform float uExposure;
varying vec3 vRay;
${GALAXY_GLSL}
void main() {
  vec3 d = normalize(uNodeToLocal * vRay);
  vec3 L = marchGalaxy(uEyeLocal, d, uPxAngle);
  // M31's light is a little redder than ours (older disc, larger bulge).
  L *= vec3(1.05, 0.98, 0.9);
  gl_FragColor = vec4(galaxyTone(L, uExposure), 1.0);
  #include <colorspace_fragment>
}
`

export const andromedaVisual: VisualFactory = (draw: FrameDraw, ctx: VisualContext): VisualInstance | null => {
  // The galaxy catalogue is needed from s ≈ 21.5 (the Local Group's background): fetch it now.
  loadGalaxies()
  if (draw.rep === 'point') return pointSprite(ctx, [0.85, 0.82, 0.78], 2.4, draw.id)
  const node = getNode(ctx.graph, draw.id)
  const kpcPerUnit = node.unitM / KPC_M
  const ax = m31Axes()
  // Row-major node → local: rows are the local axes.
  const rows = [...ax.x, ...ax.y, ...ax.z]
  // M31's centre in the Milky Way frame (for the shared exposure: our eye's height above our disc).
  const m31InMw = convertPoint(ctx.graph, [0, 0, 0], draw.id, 'milky-way')
  const mwNode = getNode(ctx.graph, 'milky-way')
  const r = node.radiusM / node.unitM
  const m = new ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: FRAG,
    uniforms: {
      uMap: { value: galaxyMap() },
      uMapMix: { value: 0 },
      uMapLevels: { value: MAP_LEVELS },
      uEyeNode: { value: new Vector3() },
      uEyeLocal: { value: new Vector3() },
      uNodeToLocal: { value: new Matrix3().set(rows[0], rows[1], rows[2], rows[3], rows[4], rows[5], rows[6], rows[7], rows[8]) },
      uPxAngle: { value: 1e-3 },
      uExposure: { value: 1 },
    },
    side: BackSide,
    depthWrite: false,
    transparent: true,
    blending: AdditiveBlending,
  })
  const mesh = new Mesh(new SphereGeometry(r, 48, 24), m)
  // Under ~30 px the ray-marched disc is a few faint pixels: a soft glow of its integrated light
  // keeps it findable beside its label (示意), gone by 60 px.
  const glow = pointSprite(ctx, [0.95, 0.88, 0.78], 7)
  const glowMat = (glow.object as Points).material as ShaderMaterial
  const group = new Group()
  group.add(mesh, glow.object)
  mesh.frustumCulled = false
  return {
    object: group,
    update: (d: FrameDraw, fc: FrameContext) => {
      const { eye } = eyeInNode(d)
      ;(m.uniforms.uEyeNode.value as Vector3).set(eye[0], eye[1], eye[2])
      const k = kpcPerUnit / M31_SCALE
      ;(m.uniforms.uEyeLocal.value as Vector3).set(
        (rows[0] * eye[0] + rows[1] * eye[1] + rows[2] * eye[2]) * k,
        (rows[3] * eye[0] + rows[4] * eye[1] + rows[5] * eye[2]) * k,
        (rows[6] * eye[0] + rows[7] * eye[1] + rows[8] * eye[2]) * k,
      )
      m.uniforms.uPxAngle.value = (2 * Math.tan(fc.vp.fovY / 2)) / fc.vp.height
      m.uniforms.uMapMix.value = galaxyMapMix()
      // Our eye's height above our own disc (Milky Way frame, kpc), as in the Milky Way pass.
      const eyeMwZ = (eye[2] * node.unitM) / mwNode.unitM + m31InMw[2]
      m.uniforms.uExposure.value = galaxyExposure((eyeMwZ * mwNode.unitM) / KPC_M) * smallGalaxyBoost(fc.pxOf(d.id))
      const px = fc.pxOf(d.id)
      glowMat.uniforms.uGain.value = Number.isFinite(px) ? 0.8 * (1 - smoothstep(30, 60, px)) : 0
    },
    dispose: () => {
      mesh.geometry.dispose()
      glow.dispose?.()
      m.dispose()
    },
  }
}
