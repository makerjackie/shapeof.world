/**
 * The carbon-12 nucleus (c12.ts): twelve soft nucleons, each a Gaussian density with the
 * proton's rms charge radius, composited front to back along each view ray. While the whole
 * nucleus is smaller than a pixel it is the one bright point inside the atom: every nucleon is
 * drawn at least as wide as the pixel spread (peak kept), so the point never vanishes or
 * flickers, and it grows continuously into the resolved cluster. Protons are a shade warmer
 * than neutrons (a convention: neither has a colour).
 */
import { BufferAttribute, BufferGeometry, CustomBlending, Mesh, OneFactor, OneMinusSrcAlphaFactor, Vector2, Vector3 } from 'three'
import type { FrameDraw } from '../../engine/frame'
import { FRAG_END, FRAG_HEAD, FRAG_START, VERT_HEAD, VERT_TAIL, worldMaterial } from '../shaders'
import type { FrameContext, VisualContext, VisualFactory } from '../visual-types'
import { c12Nucleons, NUCLEON_SIGMA_FM } from './c12'

const N = 12
const EXTENT_FM = 4.2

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
const vec3 PROTON = vec3(1.0, 0.86, 0.70);
const vec3 NEUTRON = vec3(0.93, 0.90, 0.84);
void main() {
  ${FRAG_START}
  vec2 ndc = gl_FragCoord.xy / uRes * 2.0 - 1.0;
  vec3 dir = normalize(vec3(ndc.x / projectionMatrix[0][0], ndc.y / projectionMatrix[1][1], -1.0));
  vec3 acc = vec3(0.0);
  float T = 1.0;
  for (int i = 0; i < ${N}; i++) {
    vec3 c = uPos[i];
    float b = dot(dir, c);
    vec3 off = dir * b - c;
    float s = sqrt(uSigma * uSigma + pow(uPsfPerDepth * b, 2.0));
    float g = exp(-dot(off, off) / (2.0 * s * s));
    float a = 1.0 - exp(-uKappa * g);
    vec3 o2 = off / (2.0 * s);
    float nz = sqrt(max(0.0, 1.0 - dot(o2, o2)));
    float lit = 0.82 + 0.18 * max(0.0, dot(normalize(o2 - dir * nz + 1e-6), uSunDir));
    vec3 col = mix(NEUTRON, PROTON, uProton[i]) * lit;
    acc += T * a * col;
    T *= 1.0 - a;
  }
  float alpha = 1.0 - T;
  if (alpha < 0.002) discard;
  vec3 col = acc / alpha;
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
    uKappa: { value: 2.5 },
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
      const v: [number, number, number] = [M[0] * p[0] + M[4] * p[1] + M[8] * p[2] + M[12], M[1] * p[0] + M[5] * p[1] + M[9] * p[2] + M[13], M[2] * p[0] + M[6] * p[1] + M[10] * p[2] + M[14]]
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
