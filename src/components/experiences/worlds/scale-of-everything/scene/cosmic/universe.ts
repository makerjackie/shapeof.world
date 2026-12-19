/**
 * The universe beyond the Local Group: the cosmic web as a glowing volume, and the edge of the
 * observable universe (the cosmic microwave background) as the backdrop once the eye is out
 * near it. One sky pass, ray-marched per pixel from the eye's true place (no points, no swap).
 *
 * - Web: a periodic 256 Mpc box of Zel'dovich-approximation density (tools/cosmic/make_web.py,
 *   2 Mpc cells; 示意: realistic statistics, not the real sky's structures), tiled through space
 *   and modulated by the same field at 8× scale (superclusters) so the tiling does not show.
 *   Its light falls with distance from us like a flux-limited galaxy survey (r0 = 400 Mpc):
 *   the structures we can see crowd around us. The Local Group's own 3 Mpc is left to its nodes.
 * - Edge: the WMAP 9-year ILC map (NASA, public domain) on the sphere of the observable universe
 *   (radius 14.3 Gpc comoving), in galactic axes, faded in as the eye approaches the sphere.
 *
 * The march samples the density at the pixel's footprint (explicit mip level), so no detail
 * below ~1.5 px survives, and the steps are spaced in log distance from the eye.
 */
import { AdditiveBlending, BufferAttribute, BufferGeometry, Data3DTexture, LinearFilter, LinearMipmapLinearFilter, Matrix3, Mesh, NoColorSpace, RedFormat, RepeatWrapping, ShaderMaterial, TextureLoader, UnsignedByteType, Vector2, Vector3, type Texture } from 'three'
import type { FrameDraw } from '../../engine/frame'
import { getNode } from '../../engine/scale-graph'
import { MPC_M, R_OBSERVABLE_UNIVERSE_M } from '../../engine/spike-graph'
import type { FrameContext, VisualContext, VisualFactory, VisualInstance } from '../visual-types'
import { smoothstep } from '../weights'
import cmbUrl from '../../assets/cosmic/cmb.webp?url'
import webUrl from '../../assets/cosmic/web.webp?url'
import { eyeInNode } from './galaxy'

const WEB_N = 128
const WEB_BOX_MPC = 256

let webTex: Data3DTexture | null = null
let webAt = -1
let webLoading = false
function loadWeb() {
  if (webLoading) return
  webLoading = true
  const img = new Image()
  img.crossOrigin = 'anonymous'
  img.src = webUrl
  img
    .decode()
    .then(() => {
      const c = document.createElement('canvas')
      c.width = img.width
      c.height = img.height
      const g = c.getContext('2d', { willReadFrequently: true })!
      g.drawImage(img, 0, 0)
      const px = g.getImageData(0, 0, c.width, c.height).data
      const N = WEB_N
      const data = new Uint8Array(N * N * N)
      // Atlas: slice k at column k % 16, row k / 16; within a slice x → column, y → row.
      for (let k = 0; k < N; k++) {
        const ox = (k % 16) * N
        const oy = Math.floor(k / 16) * N
        for (let y = 0; y < N; y++) {
          const row = ((oy + y) * c.width + ox) * 4
          const base = (k * N + y) * N
          for (let x = 0; x < N; x++) data[base + x] = px[row + x * 4]
        }
      }
      const t = new Data3DTexture(data, N, N, N)
      t.format = RedFormat
      t.type = UnsignedByteType
      t.wrapS = t.wrapT = t.wrapR = RepeatWrapping
      t.minFilter = LinearMipmapLinearFilter
      t.magFilter = LinearFilter
      t.generateMipmaps = true
      t.unpackAlignment = 1
      t.needsUpdate = true
      webTex = t
      webAt = performance.now()
    })
    .catch(() => {
      webLoading = false
    })
}

let cmbTex: Texture | null = null
function cmbTexture(): Texture {
  if (!cmbTex) {
    cmbTex = new TextureLoader().load(cmbUrl)
    cmbTex.colorSpace = NoColorSpace
    cmbTex.wrapS = RepeatWrapping
    cmbTex.minFilter = LinearMipmapLinearFilter
  }
  return cmbTex
}

const VERT = /* glsl */ `
varying vec2 vNdc;
void main() {
  vNdc = position.xy;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`

const FRAG = /* glsl */ `
uniform highp sampler3D uWeb;
uniform sampler2D uCmb;
uniform mat3 uViewToNode;
uniform vec3 uEye;       // Mpc, node (galactic) axes, origin at the observer
uniform vec2 uTanHalf;
uniform float uPxAngle;
uniform float uWebMix;
uniform float uCmbMix;
uniform float uExposure;
uniform float uR;        // radius of the observable universe, Mpc
varying vec2 vNdc;
const float BOX = ${WEB_BOX_MPC.toFixed(1)};
const float CELL = ${(WEB_BOX_MPC / WEB_N).toFixed(3)};
const float R0 = 400.0;
const float RW = 6000.0;
vec2 hitSphere(vec3 o, vec3 d, float r) {
  float b = dot(o, d);
  float c = dot(o, o) - r * r;
  float h = b * b - c;
  if (h < 0.0) return vec2(1.0, -1.0);
  h = sqrt(h);
  return vec2(-b - h, -b + h);
}
float webAt(vec3 p, float lod) {
  // Slightly turned so the box axes never align with the galactic ones.
  vec3 q = vec3(0.8 * p.x - 0.6 * p.z, p.y, 0.6 * p.x + 0.8 * p.z);
  float v = textureLod(uWeb, q / BOX, lod).r;
  float big = textureLod(uWeb, vec3(q.y, q.z, q.x) / (BOX * 8.0) + 0.37, max(lod - 3.0, 0.0)).r;
  float rho = pow(10.0, 3.0 * v - 1.0);
  float sc = pow(10.0, 3.0 * big - 1.0);
  return rho * clamp(0.6 + 0.4 * sc, 0.4, 2.0);
}
void main() {
  vec3 dv = normalize(vec3(vNdc.x * uTanHalf.x, vNdc.y * uTanHalf.y, -1.0));
  vec3 d = normalize(uViewToNode * dv);
  vec3 col = vec3(0.0);
  if (uWebMix > 0.0) {
    vec2 tw = hitSphere(uEye, d, RW);
    if (tw.y > 0.0) {
      float ta = max(tw.x, 0.3);
      float tb = tw.y;
      if (tb > ta) {
        const int N = 128;
        float lr = log(tb / ta);
        float S = 0.0;
        float tPrev = ta;
        for (int i = 1; i <= N; i++) {
          float t = ta * exp(lr * float(i) / float(N));
          float dt = t - tPrev;
          float tm = 0.5 * (t + tPrev);
          tPrev = t;
          vec3 p = uEye + d * tm;
          float r = length(p);
          // Footprint: the pixel's width and half the step, in cells.
          float lod = log2(max(max(tm * uPxAngle, 0.5 * dt) / CELL, 1.0));
          float rho = webAt(p, lod);
          // Only the overdense web glows (filaments, walls, knots; voids stay black). Cells nearer
          // than their data can resolve (a 2 Mpc cell wider than ~40–160 px) fade instead of
          // swelling into fog.
          float cellPx = CELL / max(tm * uPxAngle, 1e-9);
          float near = 1.0 - smoothstep(40.0, 160.0, cellPx);
          float j = pow(max(rho - 1.5, 0.0), 1.5) / (1.0 + (r / R0) * (r / R0)) * smoothstep(1.5, 4.0, r) * (1.0 - smoothstep(0.5 * RW, RW, r)) * near;
          S += j * dt;
        }
        float x = S * uExposure;
        float L = pow(log(1.0 + x) / log(1.0 + 60.0), 1.25);
        col += vec3(0.78, 0.82, 1.0) * L * uWebMix;
      }
    }
  }
  if (uCmbMix > 0.0) {
    vec2 tc = hitSphere(uEye, d, uR);
    if (tc.y > 0.0) {
      vec3 n = normalize(uEye + d * tc.y);
      float l = atan(n.y, n.x);
      float b = asin(clamp(n.z, -1.0, 1.0));
      vec2 uv = vec2((l + 3.14159265) / 6.2831853, (b + 1.5707963) / 3.14159265);
      float g = texture2D(uCmb, uv).r;
      // A restrained two-colour ramp around a dim mean (art; the pattern is the data).
      vec3 cold = vec3(0.10, 0.16, 0.34);
      vec3 hot = vec3(0.62, 0.36, 0.16);
      vec3 c = mix(cold, hot, smoothstep(0.2, 0.8, g)) * (0.55 + 0.6 * abs(g - 0.5));
      // Antialiased silhouette of the sphere (distance of the ray from the centre, in px).
      float bperp = sqrt(max(dot(uEye, uEye) - pow(dot(uEye, d), 2.0), 0.0));
      float edge = clamp((uR - bperp) / max(length(uEye) * uPxAngle, 1e-6), 0.0, 1.0);
      col += c * 0.45 * uCmbMix * edge;
    }
  }
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}
`

/** Brightness scale of the web (with the log stretch in the shader). */
export const WEB_EXPOSURE = 0.03

/**
 * The camera's exposure for the web, from the eye's distance to us (Mpc): inside the Local
 * Group it is adapted to the galaxies and the web's faint glow is black; it opens over a decade
 * of distance (0.8 → 8 Mpc). Continuous in the eye's place, zero at the node's band start.
 */
export function webWeight(eyeMpc: number): number {
  if (!(eyeMpc > 0)) return 0
  const l = Math.log10(eyeMpc)
  // … and closes again as the eye leaves for the edge (1.5 → 6 Gpc), where the CMB takes over.
  return smoothstep(Math.log10(0.8), Math.log10(8), l) * (1 - smoothstep(Math.log10(1500), Math.log10(6000), l))
}

export const universeVisual: VisualFactory = (draw: FrameDraw, ctx: VisualContext): VisualInstance | null => {
  if (draw.rep !== 'sky') return null
  const node = getNode(ctx.graph, draw.id)
  const mpcPerUnit = node.unitM / MPC_M
  const rMpc = R_OBSERVABLE_UNIVERSE_M / MPC_M
  loadWeb()
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3))
  const m = new ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: FRAG,
    uniforms: {
      uWeb: { value: null },
      uCmb: { value: cmbTexture() },
      uViewToNode: { value: new Matrix3() },
      uEye: { value: new Vector3() },
      uTanHalf: { value: new Vector2(1, 1) },
      uPxAngle: { value: 1e-3 },
      uWebMix: { value: 0 },
      uCmbMix: { value: 0 },
      uExposure: { value: WEB_EXPOSURE },
      uR: { value: rMpc },
    },
    depthTest: false,
    depthWrite: false,
    transparent: true,
    blending: AdditiveBlending,
  })
  const mesh = new Mesh(g, m)
  mesh.frustumCulled = false
  mesh.renderOrder = 1
  return {
    object: mesh,
    update: (d: FrameDraw, fc: FrameContext) => {
      const { eye, viewToNode } = eyeInNode(d)
      const u = m.uniforms
      ;(u.uEye.value as Vector3).set(eye[0] * mpcPerUnit, eye[1] * mpcPerUnit, eye[2] * mpcPerUnit)
      const r = viewToNode
      ;(u.uViewToNode.value as Matrix3).set(r[0], r[1], r[2], r[3], r[4], r[5], r[6], r[7], r[8])
      const tanY = Math.tan(fc.vp.fovY / 2)
      ;(u.uTanHalf.value as Vector2).set(tanY * (fc.vp.width / fc.vp.height), tanY)
      u.uPxAngle.value = (2 * tanY) / fc.vp.height
      u.uWeb.value = webTex
      const t = webTex ? Math.min(1, (performance.now() - webAt) / 1000) : 0
      const eyeMpc = Math.hypot(eye[0], eye[1], eye[2]) * mpcPerUnit
      u.uWebMix.value = t * t * (3 - 2 * t) * webWeight(eyeMpc)
      // The edge comes in as the eye nears it (continuous in the eye's distance, not in s).
      u.uCmbMix.value = smoothstep(0.45, 1.0, eyeMpc / rMpc)
    },
    dispose: () => {
      g.dispose()
      m.dispose()
    },
  }
}
