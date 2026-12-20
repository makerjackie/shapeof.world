/**
 * The carbon-12 nucleus (c12.ts): twelve nucleons, each a soft Gaussian density whose rms radius
 * is the proton's charge radius (a nucleon has no surface); their columns are summed into one
 * glowing nucleus, value only (no surface shading). While the whole nucleus is smaller than a
 * pixel it is the one bright point inside the atom: the pixel spread widens each Gaussian (peak
 * kept), so the point never vanishes or flickers, and it grows continuously into the cluster.
 * Protons are a shade warmer than neutrons (a convention: neither has a colour; 示意).
 */
import { BufferAttribute, BufferGeometry, CustomBlending, Mesh, OneFactor, OneMinusSrcAlphaFactor, Vector2, Vector3 } from 'three'
import type { FrameDraw } from '../../engine/frame'
import { FRAG_END, FRAG_HEAD, FRAG_START, VERT_HEAD, VERT_TAIL, worldMaterial } from '../shaders'
import type { FrameContext, VisualContext, VisualFactory } from '../visual-types'
import { c12Nucleons, NUCLEON_SIGMA_FM } from './c12'

const N = 12
/** Quad half-size (fm): the cluster plus the nucleons' wings. */
const EXTENT_FM = 6.5

const VERT = /* glsl */ `
${VERT_HEAD}
uniform float uHalf;
void main() {
  vec4 cv = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  float d = length(cv.xyz);
  vec3 dir = cv.xyz / d;
  // (ux, uy) counter-clockwise as seen from the eye, so the quad is front-facing.
  vec3 ux = normalize(cross(dir, abs(dir.y) < 0.99 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0)));
  vec3 uy = cross(ux, dir);
  vec4 mvPosition = vec4(cv.xyz + (ux * position.x + uy * position.y) * uHalf, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  ${VERT_TAIL}
}
`

const FRAG = /* glsl */ `
${FRAG_HEAD}
uniform mat4 projectionMatrix;
uniform vec2 uRes;
uniform vec3 uPos[${N}];
uniform float uProton[${N}];
uniform float uSigma;
uniform float uPsfPerDepth;
uniform float uKappa;
uniform float uSat;
const vec3 PROTON = vec3(1.0, 0.84, 0.66);
const vec3 NEUTRON = vec3(0.95, 0.90, 0.82);
void main() {
  ${FRAG_START}
  vec2 ndc = gl_FragCoord.xy / uRes * 2.0 - 1.0;
  vec3 dir = normalize(vec3(ndc.x / projectionMatrix[0][0], ndc.y / projectionMatrix[1][1], -1.0));
  // Each nucleon is a Gaussian density (rms radius = the proton's charge radius): its column along
  // the view ray is a 2D Gaussian of the same sigma. The twelve columns are summed (they overlap
  // into one nucleus) and shown as an emission, value only: no surface, no rim, no light term
  // (C1 review round 3: hard, shaded balls are a banned look). Under a pixel the pixel spread is
  // added in quadrature with the peak kept, so the nucleus is one bright point inside the atom and
  // grows continuously into the cluster.
  float sum = 0.0;
  vec3 tint = vec3(0.0);
  for (int i = 0; i < ${N}; i++) {
    vec3 c = uPos[i];
    float b = dot(dir, c);
    vec3 off = dir * b - c;
    float psf = uPsfPerDepth * max(b, 0.0);
    float s2 = uSigma * uSigma + psf * psf;
    float r2 = dot(off, off);
    // the Gaussian plus a faint wide wing (the eye's own scatter): soft, never a disc edge
    float w = exp(-0.5 * r2 / s2) + 0.05 * exp(-0.5 * r2 / (6.25 * s2));
    sum += w;
    tint += w * mix(NEUTRON, PROTON, uProton[i]);
  }
  if (sum < 1e-4) discard;
  vec3 col = tint / sum;
  float alpha = 1.0 - exp(-uKappa * sum);
  // Dense overlaps go toward white (light adding up), not toward a flat disc.
  col = mix(col, vec3(1.0, 0.97, 0.92), 0.6 * smoothstep(1.0, 3.0, uKappa * sum));
  alpha = clamp(alpha + (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) / 255.0, 0.0, 1.0);
  if (alpha < 0.002) discard;
  float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
  gl_FragColor = vec4(mix(vec3(lum), col, max(uSat, 0.6)), 1.0);
  ${FRAG_END}
  gl_FragColor = vec4(gl_FragColor.rgb * alpha, alpha);
}
`

export const c12Visual: VisualFactory = (_draw: FrameDraw, ctx: VisualContext) => {
  const nucleons = c12Nucleons()
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3))
  g.setIndex([0, 1, 2, 0, 2, 3])
  const pos = Array.from({ length: N }, () => new Vector3())
  const u = {
    uRes: { value: new Vector2(1, 1) },
    uHalf: { value: 1 },
    uPos: { value: pos },
    uProton: { value: new Array(N).fill(0) },
    uSigma: { value: 1 },
    uPsfPerDepth: { value: 0 },
    uKappa: { value: 1.4 },
    uSat: { value: 1 },
  }
  const mat = worldMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: u, transparent: true, depthWrite: false })
  mat.blending = CustomBlending
  mat.blendSrc = OneFactor
  mat.blendDst = OneMinusSrcAlphaFactor
  mat.blendSrcAlpha = OneFactor
  mat.blendDstAlpha = OneMinusSrcAlphaFactor
  const mesh = new Mesh(g, mat)
  mesh.frustumCulled = false
  mesh.renderOrder = 1
  const update = (d: FrameDraw, fc: FrameContext) => {
    const M = d.matrix
    const k = Math.hypot(M[0], M[1], M[2])
    const focal = fc.vp.height / (2 * Math.tan(fc.vp.fovY / 2))
    const dpr = ctx.pxScale.value
    const psfPx = 0.9 * dpr
    const depth = Math.max(1e-30, -M[14])
    u.uRes.value.set(fc.vp.width, fc.vp.height)
    u.uSigma.value = NUCLEON_SIGMA_FM * k
    u.uPsfPerDepth.value = psfPx / focal
    u.uHalf.value = EXTENT_FM * k + (4 * psfPx * depth) / focal
    u.uSat.value = 1
    // Front to back.
    const view = nucleons.map((n) => {
      const p = n.p
      // Laid out in view axes (schematic: the model faces the viewer, c12.ts).
      const v: [number, number, number] = [M[12] + k * p[0], M[13] + k * p[1], M[14] + k * p[2]]
      return { v, proton: n.proton }
    })
    view.sort((a, b) => b.v[2] - a.v[2])
    view.forEach((n, i) => {
      pos[i].set(n.v[0], n.v[1], n.v[2])
      u.uProton.value[i] = n.proton ? 1 : 0
    })
  }
  return { object: mesh, update, dispose: () => (g.dispose(), mat.dispose()) }
}
