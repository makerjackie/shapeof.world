/**
 * The Earth (s ≈ 5–13) and the Moon, lit by the one Sun.
 *
 * Earth sphere: NASA imagery (earth-imagery.ts, the same function the ground patch uses), day
 * side Lambert with a soft terminator, ocean glint, city lights on the night side, NASA
 * clouds (thinned over East China: a clear mid-October day at the field), and an atmosphere
 * shell 60 km thick whose optical depth is integrated analytically per pixel (Rayleigh-blue,
 * lit by the Sun at the point it scatters). The shell is drawn from its back faces without a
 * depth test, so it is the same function from outside (the limb, the haze over the disc) and
 * from inside (the haze below an eye a few kilometres up). There is no rim line and no grid.
 *
 * Moon: NASA LRO/LROC colour mosaic (public/assets/solar-system), at its true place for the
 * epoch (engine/ephemeris.ts) and its true size. A thin Earth–Moon line (示意) shows the
 * pair while both are small; its weight follows its projected length (weights.ts rule:
 * size-driven, never an s band).
 */
import { AdditiveBlending, BufferAttribute, BufferGeometry, Group, Line, LinearMipmapLinearFilter, Mesh, SphereGeometry, SRGBColorSpace, TextureLoader, Vector3, type ShaderMaterial, type Texture } from 'three'
import type { FrameDraw } from '../../engine/frame'
import { getNode } from '../../engine/scale-graph'
import { pointSprite } from '../cosmos'
import { EARTH_GLSL } from '../earth-glsl'
import { FRAG_END, FRAG_HEAD, FRAG_START, LIT_VERT, VERT_HEAD, VERT_TAIL, worldMaterial } from '../shaders'
import { earthFrameUniforms } from '../solar'
import type { FrameContext, VisualContext, VisualFactory } from '../visual-types'
import { smoothstep } from '../weights'
import { ATMOSPHERE_TOP_M, EARTH_IMAGERY_GLSL, earthImageryUniforms, SUN_E, tickImagery } from './earth-imagery'

const sphereCache = new Map<string, SphereGeometry>()
function zUpSphere(radius: number, w: number, h: number): SphereGeometry {
  const key = `${radius}/${w}/${h}`
  let g = sphereCache.get(key)
  if (!g) {
    g = new SphereGeometry(radius, w, h)
    g.rotateX(Math.PI / 2)
    sphereCache.set(key, g)
  }
  return g
}

// ---- Earth surface ----
const EARTH_FRAG = /* glsl */ `
${FRAG_HEAD}
${EARTH_GLSL}
varying vec3 vViewPos;
varying vec3 vViewNormal;
varying vec3 vObjPos;
uniform float uPatchHalf;
uniform float uBigmesh;
uniform float uUnitM;
uniform float uRadius;
void main() {
  ${FRAG_START}
  vec3 rel = vObjPos - uHome * uRadius;
  if (uBigmesh < 0.5 && dot(vObjPos, uHome) > 0.0 && abs(dot(rel, uHomeEast)) < 0.98 * uPatchHalf && abs(dot(rel, uHomeNorth)) < 0.98 * uPatchHalf) discard;
  vec3 dir = normalize(vObjPos);
  float fwRad = length(fwidth(dir));
  vec4 base = earthAlbedo(dir);
  vec2 pM = vec2(dot(rel, uHomeEast), dot(rel, uHomeNorth)) * uUnitM - uPersonM;
  float fw = max(length(fwidth(pM)), 1e-9);
  float nearHome = smoothstep(0.2, 0.6, dot(dir, uHome));
  vec3 albedo = groundAlbedo(base, groundDetail(pM, fw) * nearHome);
  vec3 n = normalize(vViewNormal);
  vec3 v = normalize(-vViewPos);
  float mu = dot(n, uSunDir);
  vec3 col = eiSurfaceLight(albedo, n, uSunDir);
  // Ocean glint (water from the imagery's own land mask).
  float water = (1.0 - clamp(base.a / 0.3, 0.0, 1.0)) * uImageryMix;
  vec3 h = normalize(uSunDir + v);
  float nh = max(dot(n, h), 0.0);
  float spec = pow(nh, 220.0) * 1.6 + pow(nh, 22.0) * 0.04;
  col += vec3(1.0, 0.95, 0.85) * spec * water * smoothstep(0.0, 0.1, mu) * EI_SUN_E;
  // Clouds: thinned over East China (a clear day at the field); a bright diffuse layer.
  float cl = eiClouds(dir, fwRad) * uImageryMix;
  float clear = 1.0 - 0.92 * exp(-pow(length(dir - uHome) / 0.17, 2.0) * (0.8 + 0.4 * vnoise3(dir * 9.0)));
  cl = smoothstep(0.12, 1.0, cl) * 0.92 * clear;
  vec3 cloudCol = vec3(0.80, 0.81, 0.83) * (smoothstep(-0.05, 0.1, mu) * max(mu, 0.0) + 0.004) * EI_SUN_E;
  col = mix(col, cloudCol, cl);
  // City lights on the night side (Black Marble), dimmed under clouds.
  float night = eiNight(dir, fwRad) * uImageryMix;
  col += vec3(1.0, 0.72, 0.38) * pow(night, 2.2) * 0.06 * (1.0 - smoothstep(-0.08, 0.02, mu)) * (1.0 - cl);
  col = eiAerial(col, vViewPos, uSunDir, EI_SUN_E);
  gl_FragColor = vec4(col, 1.0);
  ${FRAG_END}
}
`

// ---- Atmosphere beyond the disc: the limb (front faces of the shell; rays that hit the
// planet are the surface shader's, which adds the same air in front of the ground) ----
const ATMO_VERT = /* glsl */ `
${VERT_HEAD}
varying vec3 vViewPos;
uniform float uTopScale;
void main() {
  vec4 mvPosition = modelViewMatrix * vec4(position * uTopScale, 1.0);
  vViewPos = mvPosition.xyz;
  gl_Position = projectionMatrix * mvPosition;
  ${VERT_TAIL}
}
`
const ATMO_FRAG = /* glsl */ `
${FRAG_HEAD}
${EARTH_IMAGERY_GLSL}
varying vec3 vViewPos;
void main() {
  ${FRAG_START}
  vec3 d = normalize(vViewPos);
  vec2 tp = eiHitSphere(uEarthC, uEarthR, d);
  if (tp.x < tp.y && tp.y > 0.0) discard;
  vec3 trans;
  vec3 add = eiScatter(d, eiShellPath(d, 1e30), uSunDir, EI_SUN_E, trans);
  gl_FragColor = vec4(add, 1.0);
  ${FRAG_END}
}
`

export const earthVisual = (bigmesh: { value: number }): VisualFactory => (draw: FrameDraw, ctx: VisualContext) => {
  const node = getNode(ctx.graph, draw.id)
  const r = node.radiusM / node.unitM
  if (draw.rep === 'point') return earthPoint(ctx)
  const ground = getNode(ctx.graph, 'ground')
  const half = ground.radiusM / Math.SQRT2 / node.unitM
  const m = worldMaterial({
    vertexShader: LIT_VERT,
    fragmentShader: EARTH_FRAG,
    uniforms: {
      ...earthFrameUniforms(ctx.graph),
      uPatchHalf: { value: half },
      uBigmesh: bigmesh,
      uUnitM: { value: node.unitM },
      uRadius: { value: r },
    },
  })
  const am = worldMaterial({
    vertexShader: ATMO_VERT,
    fragmentShader: ATMO_FRAG,
    uniforms: { ...earthImageryUniforms(), uTopScale: { value: 1 + ATMOSPHERE_TOP_M / node.radiusM } },
    depthWrite: false,
    blending: AdditiveBlending,
    transparent: true,
  })
  const g = new Group()
  g.add(new Mesh(zUpSphere(r, 384, 192), m))
  const shell = new Mesh(zUpSphere(r, 192, 96), am)
  shell.renderOrder = 20
  g.add(shell)
  const line = earthMoonLine(ctx)
  g.add(line.line)
  return {
    object: g,
    update: (_d: FrameDraw, fc: FrameContext) => (tickImagery(ctx.graph, fc.view), line.update(fc)),
    dispose: () => (m.dispose(), am.dispose(), line.dispose()),
  }
}

// ---- Moon ----
let moonTex: Texture | null = null
function moonTexture(): Texture {
  if (!moonTex) {
    moonTex = new TextureLoader().load('/assets/solar-system/moon-lroc-2k.jpg')
    moonTex.colorSpace = SRGBColorSpace
    moonTex.minFilter = LinearMipmapLinearFilter
    moonTex.anisotropy = 4
  }
  return moonTex
}

const MOON_FRAG = /* glsl */ `
${FRAG_HEAD}
varying vec3 vViewPos;
varying vec3 vViewNormal;
varying vec3 vObjPos;
uniform sampler2D uMap;
uniform float uSunE;
void main() {
  ${FRAG_START}
  vec3 p = normalize(vObjPos);
  float lat = asin(clamp(p.z, -1.0, 1.0));
  float lon = atan(p.y, p.x);
  vec3 alb = texture2D(uMap, vec2(lon / 6.2831853 + 0.5, lat / 3.1415927 + 0.5)).rgb;
  // LROC mosaic → albedo (the Moon's mean albedo is ~0.12).
  alb *= 0.55;
  vec3 n = normalize(vViewNormal);
  vec3 v = normalize(-vViewPos);
  float mu0 = max(dot(n, uSunDir), 0.0);
  float mu = max(dot(n, v), 0.0);
  // Lommel–Seeliger: the full Moon's flat, limb-bright look.
  float ls = mu0 / max(mu0 + mu, 1e-4);
  gl_FragColor = vec4(alb * ls * 2.0 * uSunE, 1.0);
  ${FRAG_END}
}
`

const LINE_VERT = /* glsl */ `
${VERT_HEAD}
void main() {
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  ${VERT_TAIL}
}
`
const LINE_FRAG = /* glsl */ `
${FRAG_HEAD}
uniform vec3 uColor;
uniform float uGain;
void main() {
  ${FRAG_START}
  gl_FragColor = vec4(uColor * uGain, 1.0);
  ${FRAG_END}
}
`

/**
 * Weight of the Earth–Moon line (示意) from its projected length L (px) and the Earth's
 * projected radius rE (px): it appears as the pair shrinks below a few hundred px and
 * goes when it is shorter than ~12 px; hidden while the Earth disc is large.
 */
export function earthMoonLineWeight(lengthPx: number, earthPx: number): number {
  return smoothstep(12, 40, lengthPx) * (1 - smoothstep(18, 60, earthPx))
}

/** The Earth–Moon line, authored in Earth units from the Earth's centre (precise near the Earth). */
function earthMoonLine(ctx: VisualContext) {
  const moon = getNode(ctx.graph, 'moon')
  const earth = getNode(ctx.graph, 'earth')
  const off = moon.offset
  const lg = new BufferGeometry()
  lg.setAttribute('position', new BufferAttribute(new Float32Array([0, 0, 0, off[0], off[1], off[2]]), 3))
  const lm = worldMaterial({ vertexShader: LINE_VERT, fragmentShader: LINE_FRAG, uniforms: { uColor: { value: new Vector3(0.3, 0.34, 0.4) }, uGain: { value: 0 } }, additive: true })
  const line = new Line(lg, lm)
  const lenM = Math.hypot(off[0], off[1], off[2]) * earth.unitM
  return {
    line,
    update: (fc: FrameContext) => {
      const f = fc.vp.height / 2 / Math.tan(fc.vp.fovY / 2)
      const L = (lenM / fc.view.U / fc.distOf('earth')) * f
      ;(lm as ShaderMaterial).uniforms.uGain.value = earthMoonLineWeight(L, fc.pxOf('earth'))
    },
    dispose: () => (lm.dispose(), lg.dispose()),
  }
}

/** The Earth as a point (it is < 1.5 px) still carries the Earth–Moon line. */
export function earthPoint(ctx: VisualContext) {
  const p = pointSprite(ctx, [0.25, 0.32, 0.42], 1.8)
  const l = earthMoonLine(ctx)
  const g = new Group()
  g.add(p.object, l.line)
  return { object: g, update: (d: FrameDraw, fc: FrameContext) => (p.update?.(d, fc), l.update(fc)), dispose: () => (p.dispose?.(), l.dispose()) }
}

export const moonVisual: VisualFactory = (draw: FrameDraw, ctx: VisualContext) => {
  if (draw.rep === 'point') return pointSprite(ctx, [0.5, 0.5, 0.48], 2)
  const node = getNode(ctx.graph, draw.id)
  const r = node.radiusM / node.unitM
  const m = worldMaterial({ vertexShader: LIT_VERT, fragmentShader: MOON_FRAG, uniforms: { uMap: { value: moonTexture() }, uSunE: { value: SUN_E } } })
  return { object: new Mesh(zUpSphere(r, 96, 48), m), dispose: () => m.dispose() }
}
