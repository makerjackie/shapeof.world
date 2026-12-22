import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import {
  DEFAULT_DX,
  DEFAULT_NX,
  DEFAULT_NY,
  QuantumTDSESolver,
  getOrbitalMeta,
  type OrbitalId,
  type SimulationPreset,
  type SlitMode,
  type TDSLMetrics,
} from './quantum-physics'

export type QuantumMode = 'double-slit' | 'tunneling' | 'hydrogen'

export interface QuantumRenderState {
  mode: QuantumMode
  preset: SimulationPreset
  slitMode: SlitMode
  slitSeparation: number
  barrierRatio: number
  barrierWidth: number
  orbitalId: OrbitalId
  sliceEnabled: boolean
  slicePos: number // -1 .. 1 normalized
  showPhase: boolean
  drawMode: boolean
  playing: boolean
  reducedMotion: boolean
}

export interface QuantumRendererCallbacks {
  onMetrics?: (metrics: TDSLMetrics) => void
  onInteract?: () => void
}

/* ============================================================================
 * GLSL Shaders — Wavefunction Surface, Optical Bench Floor, Detector Screen
 * ========================================================================== */

const WAVE_SURFACE_VERT = /* glsl */ `
  attribute float aAmp;
  attribute vec2 aPhaseVec;
  attribute float aPot;

  varying float vAmp;
  varying vec2 vPhaseVec;
  varying float vPot;
  varying vec3 vNormalW;
  varying vec3 vWorldPos;

  void main() {
    vAmp = aAmp;
    vPhaseVec = aPhaseVec;
    vPot = aPot;

    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vWorldPos = worldPos.xyz;
    vNormalW = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`

const WAVE_SURFACE_FRAG = /* glsl */ `
  precision highp float;

  uniform float uShowPhase;
  uniform float uTime;
  uniform vec3 uCameraPos;

  varying float vAmp;
  varying vec2 vPhaseVec;
  varying float vPot;
  varying vec3 vNormalW;
  varying vec3 vWorldPos;

  vec3 softShoulder(vec3 c) {
    // Filmic shoulder prevents flat pure-white crest blowout while preserving crisp peaks
    return c / (vec3(1.0) + c * 0.62);
  }

  // Restrained optical instrument palette: deep sapphire -> electric cyan -> champagne gold
  vec3 phasePalette(float angle) {
    float w = 0.5 + 0.5 * cos(angle);
    float s = 0.5 + 0.5 * sin(angle - 0.5);
    vec3 indigo = vec3(0.16, 0.30, 0.68);
    vec3 cyan = vec3(0.08, 0.72, 0.92);
    vec3 gold = vec3(0.95, 0.74, 0.34);
    vec3 base = mix(indigo, cyan, smoothstep(0.05, 0.92, w));
    return mix(base, gold, smoothstep(0.55, 1.0, s) * 0.62);
  }

  vec3 intensityPalette(float a) {
    vec3 lo = vec3(0.04, 0.24, 0.50);
    vec3 mid = vec3(0.12, 0.72, 0.90);
    vec3 hi = vec3(0.96, 0.80, 0.42);
    if (a < 0.45) return mix(lo, mid, a / 0.45);
    return mix(mid, hi, (a - 0.45) / 0.55);
  }

  void main() {
    float a = clamp(vAmp, 0.0, 1.35);
    if (a < 0.02) discard;

    vec3 N = normalize(vNormalW);
    if (!gl_FrontFacing) N = -N;
    vec3 V = normalize(uCameraPos - vWorldPos);
    vec3 L1 = normalize(vec3(-0.32, 0.90, 0.45));
    vec3 L2 = normalize(vec3(0.65, 0.50, -0.45));

    float diff = 0.44 + 0.56 * max(dot(N, L1), 0.0);
    vec3 H = normalize(L1 + V);
    float spec = pow(max(dot(N, H), 0.0), 60.0) * 0.55;
    float fresnel = pow(1.0 - max(dot(N, V), 0.0), 2.8);
    float rim = max(dot(N, L2), 0.0) * 0.24;

    float angle = atan(vPhaseVec.y, vPhaseVec.x);
    vec3 pCol = phasePalette(angle);
    vec3 iCol = intensityPalette(clamp(a * 0.88, 0.0, 1.0));
    vec3 crestLift = mix(pCol, vec3(0.86, 0.92, 0.98), smoothstep(0.75, 1.32, a) * 0.45);
    vec3 baseCol = mix(iCol, crestLift, uShowPhase * 0.80);

    // Subtle anti-aliased interferometric contours
    float hPhase = abs(fract(vWorldPos.y * 1.4) - 0.5);
    float contour = (1.0 - smoothstep(0.0, 0.04, hPhase)) * smoothstep(0.14, 0.36, a) * 0.16;

    // Warm evanescent glow when inside a potential barrier
    float inBarrier = smoothstep(0.08, 0.42, vPot);
    baseCol = mix(baseCol, mix(baseCol, vec3(1.0, 0.68, 0.20), 0.62), inBarrier * 0.78);

    vec3 col = baseCol * (diff + 0.24 * a) + vec3(0.78, 0.90, 1.0) * (spec + fresnel * 0.34 + rim);
    col += mix(vec3(0.36, 0.84, 0.96), vec3(0.98, 0.82, 0.42), clamp(a, 0.0, 1.0)) * contour;
    col = softShoulder(col * (0.95 + smoothstep(0.35, 1.15, a) * 0.32)) * 1.24;

    float alpha = smoothstep(0.02, 0.18, a) * mix(0.74, 0.96, smoothstep(0.22, 0.75, a));
    gl_FragColor = vec4(col, alpha);
  }
`

const BENCH_FLOOR_VERT = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorldPos;
  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`

const BENCH_FLOOR_FRAG = /* glsl */ `
  precision highp float;

  uniform sampler2D uFieldTex;
  uniform float uShowPhase;
  uniform vec2 uSize;

  varying vec2 vUv;
  varying vec3 vWorldPos;

  vec3 phasePalette(float t) {
    vec3 c0 = vec3(0.08, 0.72, 0.94);
    vec3 c1 = vec3(0.35, 0.42, 0.92);
    vec3 c2 = vec3(0.72, 0.38, 0.88);
    vec3 c3 = vec3(0.98, 0.78, 0.36);
    if (t < 0.25) return mix(c0, c1, t * 4.0);
    if (t < 0.5)  return mix(c1, c2, (t - 0.25) * 4.0);
    if (t < 0.75) return mix(c2, c3, (t - 0.5) * 4.0);
    return mix(c3, c0, (t - 0.75) * 4.0);
  }

  void main() {
    vec4 field = texture2D(uFieldTex, vUv);
    float amp = field.r;
    float phaseT = field.g;
    float pot = field.b;
    float customPot = field.a;

    // Anodized slate optical bench base
    vec3 bg = vec3(0.025, 0.036, 0.058);

    // Subtle radial optical vignette on bench
    float rad = length(vWorldPos.xz / (uSize * 0.6));
    bg *= mix(1.22, 0.72, smoothstep(0.15, 1.1, rad));

    // Etched coordinate grid
    vec2 p = vWorldPos.xz;
    vec2 minorD = abs(fract(p * 0.5 + 0.5) - 0.5);
    float minorLine = 1.0 - smoothstep(0.015, 0.045, min(minorD.x, minorD.y));
    vec2 majorD = abs(fract(p * 0.125 + 0.5) - 0.5);
    float majorLine = 1.0 - smoothstep(0.005, 0.018, min(majorD.x, majorD.y));
    float centerAxis = 1.0 - smoothstep(0.0, 0.07, abs(p.y));

    vec3 col = bg;
    col += vec3(0.16, 0.24, 0.36) * minorLine * 0.22;
    col += vec3(0.32, 0.45, 0.62) * majorLine * 0.34;
    col += vec3(0.95, 0.78, 0.40) * centerAxis * 0.16;

    // Subtle probability-density projection under the elevated 3D wave
    vec3 glowCol = mix(vec3(0.10, 0.70, 0.94), phasePalette(phaseT), uShowPhase * 0.65);
    float glow = pow(amp, 1.15) * 0.58;
    col += glowCol * glow;

    // Highlight potential barrier / drawn custom walls footprint
    float barrierFoot = smoothstep(0.08, 0.3, pot);
    col = mix(col, mix(col, vec3(0.98, 0.68, 0.22), 0.36), barrierFoot);
    if (customPot > 0.1) {
      col += vec3(1.0, 0.76, 0.28) * 0.32 * smoothstep(0.1, 0.5, customPot);
    }

    // Crisp gold-slate outer bench hairline border
    vec2 edge = min(vUv, 1.0 - vUv);
    float border = 1.0 - smoothstep(0.002, 0.007, min(edge.x, edge.y));
    col += vec3(0.75, 0.68, 0.48) * border * 0.42;

    gl_FragColor = vec4(col, 1.0);
  }
`

const DETECTOR_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`

const DETECTOR_FRAG = /* glsl */ `
  precision highp float;

  uniform sampler2D uDetectorTex;
  varying vec2 vUv;

  void main() {
    // vUv.x spans along screen width (mapped to solver y)
    vec2 d = texture2D(uDetectorTex, vec2(vUv.x, 0.5)).rg;
    float accum = d.r;
    float instant = d.g;

    // Dark smoked optical glass base
    vec3 col = vec3(0.025, 0.035, 0.055);

    // Subtle calibration ticks
    float tick = 1.0 - smoothstep(0.0, 0.008, abs(fract(vUv.x * 16.0) - 0.5));
    col += vec3(0.25, 0.35, 0.5) * tick * 0.18;

    // Vertical interference fringe bands (bright center, smooth decay top/bottom)
    float vMask = smoothstep(0.0, 0.12, vUv.y) * smoothstep(1.0, 0.88, vUv.y);
    float fringe = clamp(accum * 1.15, 0.0, 1.0);
    vec3 fringeCol = mix(vec3(0.06, 0.62, 0.94), vec3(1.0, 0.80, 0.34), smoothstep(0.32, 0.96, fringe));
    col += fringeCol * (pow(fringe, 1.05) * 0.72 + instant * 0.48) * vMask;

    // Restrained warm core along fringe peaks without blowing out to solid white
    col += vec3(0.98, 0.95, 0.86) * pow(fringe, 3.0) * 0.34 * vMask;

    // Crisp live |psi|^2 intensity curve graph overlaid on the detector screen
    float curveY = 0.12 + accum * 0.72;
    float dist = abs(vUv.y - curveY);
    float line = 1.0 - smoothstep(0.005, 0.022, dist);
    float fill = step(vUv.y, curveY) * smoothstep(0.08, curveY, vUv.y) * 0.14;
    col += vec3(1.0, 0.90, 0.62) * line * 1.15;
    col += vec3(0.25, 0.80, 1.0) * fill;

    // Glass rim highlight
    float rim = (1.0 - smoothstep(0.0, 0.018, vUv.y)) + (1.0 - smoothstep(0.0, 0.018, 1.0 - vUv.y));
    col += vec3(0.85, 0.72, 0.42) * rim * 0.55;

    float alpha = clamp(0.62 + fringe * 0.34 + instant * 0.25 + line * 0.35, 0.62, 0.98);
    gl_FragColor = vec4(col, alpha);
  }
`

const BARRIER_VERT = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormalW;
  varying vec3 vWorldPos;
  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vNormalW = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`

const BARRIER_FRAG = /* glsl */ `
  precision highp float;

  uniform float uRatio; // V0 / E
  uniform float uTime;
  uniform vec3 uCameraPos;

  varying vec2 vUv;
  varying vec3 vNormalW;
  varying vec3 vWorldPos;

  void main() {
    vec3 N = normalize(vNormalW);
    vec3 V = normalize(uCameraPos - vWorldPos);
    float fresnel = pow(1.0 - abs(dot(N, V)), 2.2);

    vec3 amber = vec3(1.0, 0.72, 0.22);
    vec3 deepAmber = vec3(0.45, 0.20, 0.04);

    // Subtle energy scanlines
    float scan = 0.5 + 0.5 * sin(vWorldPos.y * 12.0 - uTime * 2.2);
    float rimTop = smoothstep(0.92, 1.0, vUv.y);

    // Dashed white E = 1 reference line on barrier when V0 > E
    float eLine = 0.0;
    if (uRatio > 0.25) {
      float eFrac = clamp(1.0 / max(0.25, uRatio), 0.0, 0.98);
      if (abs(N.x) > 0.5) {
        float dash = step(0.4, fract(vWorldPos.z * 1.4));
        eLine = (1.0 - smoothstep(0.0, 0.025, abs(vUv.y - eFrac))) * dash;
      }
    }

    vec3 col = mix(deepAmber, amber, 0.35 + fresnel * 0.65 + scan * 0.14);
    col += vec3(1.0, 0.90, 0.58) * rimTop * 0.9;
    col += vec3(0.65, 0.92, 1.0) * eLine * 0.95;

    float alpha = clamp(0.18 + fresnel * 0.32 + rimTop * 0.32 + eLine * 0.55 + scan * 0.04, 0.16, 0.72);
    gl_FragColor = vec4(col, alpha);
  }
`

/* ============================================================================
 * Volumetric Ray-Marched Hydrogen Electron Cloud Shader (exact Laguerre + Ylm)
 * ========================================================================== */

const HYDROGEN_VERT = /* glsl */ `
  varying vec3 vLocalPos;
  varying vec3 vWorldPos;
  void main() {
    vLocalPos = position;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`

const HYDROGEN_FRAG = /* glsl */ `
  precision highp float;

  uniform vec3 uCameraPos;
  uniform float uTime;
  uniform float uExtent;
  uniform float uGain;
  uniform float uBoxHalf;
  uniform int uOrbital;
  uniform float uSliceEnabled;
  uniform float uSlicePos;
  uniform float uShowPhase;

  varying vec3 vLocalPos;
  varying vec3 vWorldPos;

  const float PI = 3.14159265;

  float R10(float r) { return 2.0 * exp(-r); }
  float R20(float r) { return 0.70710678 * (1.0 - 0.5 * r) * exp(-0.5 * r); }
  float R21(float r) { return 0.20412415 * r * exp(-0.5 * r); }
  float R32(float r) { return 0.00901542 * r * r * exp(-r / 3.0); }
  float R43(float r) { return 0.00022009 * r * r * r * exp(-0.25 * r); }

  vec2 evalPsi(vec3 p) {
    float r = length(p);
    float invR = r > 1e-5 ? 1.0 / r : 0.0;
    float ct = p.y * invR;
    float st = sqrt(max(0.0, 1.0 - ct * ct));
    float phi = atan(p.z, p.x);

    if (uOrbital == 0) return vec2(R10(r) * 0.28209479, 0.0);
    if (uOrbital == 1) return vec2(R20(r) * 0.28209479, 0.0);
    if (uOrbital == 2) return vec2(R21(r) * 0.48860251 * ct, 0.0);
    if (uOrbital == 3) return vec2(R32(r) * 0.31539157 * (3.0 * ct * ct - 1.0), 0.0);
    if (uOrbital == 4) return vec2(R43(r) * 0.37317633 * ct * (5.0 * ct * ct - 3.0), 0.0);
    if (uOrbital == 5) {
      float p1 = R10(r) * 0.28209479;
      float p2 = R21(r) * 0.48860251 * ct * 1.45;
      float wt = uTime * 2.2;
      return vec2(0.70710678 * (p1 + p2 * cos(wt)), 0.70710678 * (-p2 * sin(wt)));
    }
    float a1 = -R21(r) * 0.34549415 * st;
    float a2 = R32(r) * 0.38627420 * st * st * 2.6;
    float phase1 = phi - uTime * 0.55;
    float phase2 = 2.0 * phi - uTime * 1.75;
    return 0.70710678 * vec2(
      a1 * cos(phase1) + a2 * cos(phase2),
      a1 * sin(phase1) + a2 * sin(phase2)
    );
  }

  vec3 phaseHue(float angle) {
    float t = fract((angle + PI) / (2.0 * PI));
    vec3 c0 = vec3(0.10, 0.80, 0.96);
    vec3 c1 = vec3(0.36, 0.46, 0.96);
    vec3 c2 = vec3(0.78, 0.40, 0.90);
    vec3 c3 = vec3(0.96, 0.76, 0.32);
    if (t < 0.25) return mix(c0, c1, t * 4.0);
    if (t < 0.5)  return mix(c1, c2, (t - 0.25) * 4.0);
    if (t < 0.75) return mix(c2, c3, (t - 0.5) * 4.0);
    return mix(c3, c0, (t - 0.75) * 4.0);
  }

  vec3 colorForPsi(vec2 psi, float density) {
    if (uShowPhase > 0.5) {
      if (uOrbital == 6) return phaseHue(atan(psi.y, psi.x));
      float signBlend = smoothstep(-0.012, 0.012, psi.x);
      return mix(vec3(0.96, 0.70, 0.24), vec3(0.10, 0.82, 0.98), signBlend);
    }
    return mix(vec3(0.12, 0.58, 0.92), vec3(0.92, 0.96, 1.0), clamp(density * 0.55, 0.0, 1.0));
  }

  vec2 intersectBox(vec3 orig, vec3 dir, vec3 boxMin, vec3 boxMax) {
    vec3 invDir = 1.0 / dir;
    vec3 t0 = (boxMin - orig) * invDir;
    vec3 t1 = (boxMax - orig) * invDir;
    vec3 tmin = min(t0, t1);
    vec3 tmax = max(t0, t1);
    return vec2(max(max(max(tmin.x, tmin.y), tmin.z), 0.0), min(min(tmax.x, tmax.y), tmax.z));
  }

  void main() {
    vec3 rayOrig = uCameraPos;
    vec3 rayDir = normalize(vWorldPos - uCameraPos);
    vec2 hit = intersectBox(rayOrig, rayDir, vec3(-uBoxHalf), vec3(uBoxHalf));
    if (hit.x >= hit.y) discard;

    float worldToBohr = uExtent / uBoxHalf;
    float sliceZ = uSlicePos * uBoxHalf * 0.65;
    vec3 accumCol = vec3(0.0);
    float alphaAcc = 0.0;

    if (uSliceEnabled > 0.5) {
      // Exact planar cross-section face at z = sliceZ (exposes radial & angular nodes crystal-clear!)
      if (abs(rayDir.z) > 1e-5) {
        float tSlice = (sliceZ - rayOrig.z) / rayDir.z;
        if (rayOrig.z > sliceZ) {
          if (rayDir.z >= 0.0) discard;
          if (tSlice >= hit.x && tSlice <= hit.y) {
            vec3 cutW = rayOrig + rayDir * tSlice;
            vec3 cutB = cutW * worldToBohr;
            vec2 cPsi = evalPsi(cutB);
            float radialBoost = (uOrbital == 1) ? (1.0 + 0.42 * length(cutB)) : (uOrbital == 3 ? 1.0 + 0.14 * length(cutB) : 1.0);
            float cAmp = length(cPsi) * uGain * radialBoost * 1.65;
            // Strict zero at exact nodes — sharp CT-scan contrast!
            float cVal = cAmp / (1.0 + cAmp * 0.65);
            float cDens = pow(cVal, 0.78);
            vec3 cCol = colorForPsi(cPsi, cDens);
            // Crisp dark radial gap for nodes (e.g. 2s at r = 2a₀)
            float mask = smoothstep(0.05, 0.22, cAmp);
            // Faint iso-density contour lines on slice face
            float iso = 1.0 - smoothstep(0.0, 0.06, abs(fract(cVal * 6.0) - 0.5));
            cCol += vec3(0.85, 0.92, 0.98) * iso * 0.16 * mask;
            // Explicit hairline circle on 2s radial node r = 2a₀
            float nodeRing = 0.0;
            if (uOrbital == 1) {
              nodeRing = (1.0 - smoothstep(0.02, 0.12, abs(length(cutB) - 2.0))) * 0.36;
            }
            float cutA = clamp(cDens * 0.92 * mask + nodeRing, 0.0, 0.94);
            // Solid dark backing inside clipped disk so background haze never fills the radial node!
            float bgMask = smoothstep(uExtent * 0.95, uExtent * 0.25, length(cutB));
            vec3 sliceFinal = mix(vec3(0.012, 0.018, 0.030), cCol * 1.38, clamp(cDens * 1.35, 0.0, 1.0) * mask);
            sliceFinal += vec3(0.95, 0.92, 0.84) * nodeRing;
            accumCol += sliceFinal * max(cutA, bgMask * 0.12);
            alphaAcc = max(cutA, bgMask * 0.42);
          }
          hit.x = max(hit.x, tSlice);
        } else {
          if (rayDir.z > 0.0) hit.y = min(hit.y, tSlice);
        }
      } else if (rayOrig.z > sliceZ) {
        discard;
      }
    }

    if (hit.x < hit.y && alphaAcc < 0.94) {
      const int STEPS = 72;
      float dt = (hit.y - hit.x) / float(STEPS);
      float jitter = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
      float t = hit.x + dt * jitter;
      float volScale = uSliceEnabled > 0.5 ? 0.16 : 0.34;

      for (int i = 0; i < STEPS; i++) {
        vec3 posW = rayOrig + rayDir * t;
        vec3 posB = posW * worldToBohr;
        vec2 psi = evalPsi(posB);
        float amp = length(psi) * uGain;
        float compressed = amp / (1.0 + amp * 0.45);
        float density = pow(max(0.0, compressed), 1.32);

        if (density > 0.014) {
          vec3 col = colorForPsi(psi, density);
          col = mix(col, vec3(0.96, 0.97, 1.0), smoothstep(0.55, 1.25, compressed) * 0.42);
          float stepAlpha = 1.0 - exp(-density * dt * volScale);
          accumCol += (1.0 - alphaAcc) * col * stepAlpha * 1.48;
          alphaAcc += (1.0 - alphaAcc) * stepAlpha;
          if (alphaAcc > 0.95) break;
        }
        t += dt;
      }
    }

    if (alphaAcc < 0.01) discard;
    // Soft shoulder avoids chalky whiteout in dense cores
    accumCol = accumCol / (vec3(1.0) + accumCol * 0.35);
    gl_FragColor = vec4(accumCol, alphaAcc);
  }
`

/* ============================================================================
 * QuantumWorldRenderer — Three.js + real-time 2D TDSE + Volumetric Hydrogen
 * ========================================================================== */

export class QuantumWorldRenderer {
  private readonly container: HTMLElement
  private readonly renderer: THREE.WebGLRenderer
  private readonly scene: THREE.Scene
  private readonly camera: THREE.PerspectiveCamera
  private readonly controls: OrbitControls
  private readonly solver: QuantumTDSESolver
  private readonly callbacks: QuantumRendererCallbacks

  private state: QuantumRenderState
  private rafId = 0
  private disposed = false
  private lastFrameMs = 0
  private metricsTimer = 0
  private hydrogenTime = 0

  // Groups for 2D TDSE vs 3D Hydrogen
  private readonly benchGroup = new THREE.Group()
  private readonly slitGroup = new THREE.Group()
  private readonly barrierGroup = new THREE.Group()
  private readonly wellGroup = new THREE.Group()
  private readonly hydrogenGroup = new THREE.Group()
  private readonly customWallGroup = new THREE.Group()

  // Dynamic meshes & textures
  private waveGeo!: THREE.PlaneGeometry
  private waveMat!: THREE.ShaderMaterial
  private waveMesh!: THREE.Mesh
  private waveAmpAttr!: THREE.BufferAttribute
  private wavePhaseVecAttr!: THREE.BufferAttribute
  private wavePotAttr!: THREE.BufferAttribute

  private fieldTexData!: Uint8Array
  private fieldTex!: THREE.DataTexture
  private floorMat!: THREE.ShaderMaterial
  private floorMesh!: THREE.Mesh

  private detectorTexData!: Uint8Array
  private detectorTex!: THREE.DataTexture
  private detectorMat!: THREE.ShaderMaterial
  private detectorMesh!: THREE.Mesh

  private barrierMat!: THREE.ShaderMaterial
  private barrierMesh!: THREE.Mesh

  private hydrogenMat!: THREE.ShaderMaterial
  private hydrogenBox!: THREE.Mesh
  private reticleGroup = new THREE.Group()
  private dustPoints!: THREE.Points

  // Drawing raycaster
  private readonly raycaster = new THREE.Raycaster()
  private readonly pointerNDC = new THREE.Vector2()
  private readonly benchPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)
  private readonly hitPoint = new THREE.Vector3()
  private isDrawing = false
  private resizeObserver?: ResizeObserver

  // Cached buffers for normals/heights
  private customDirty = false
  private customPreviewMesh?: THREE.InstancedMesh

  constructor(
    container: HTMLElement,
    initialState: QuantumRenderState,
    callbacks: QuantumRendererCallbacks = {},
  ) {
    this.container = container
    this.state = { ...initialState }
    this.callbacks = callbacks
    this.solver = new QuantumTDSESolver({
      nx: DEFAULT_NX,
      ny: DEFAULT_NY,
      dx: DEFAULT_DX,
    })

    const w = Math.max(1, container.clientWidth)
    const h = Math.max(1, container.clientHeight)

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true,
    })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5))
    this.renderer.setSize(w, h)
    this.renderer.setClearColor(0x05070c, 1)
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 1.08
    container.appendChild(this.renderer.domElement)

    this.scene = new THREE.Scene()
    this.scene.background = new THREE.Color(0x05070c)
    this.scene.fog = new THREE.FogExp2(0x05070c, 0.0085)

    this.camera = new THREE.PerspectiveCamera(40, w / h, 0.1, 240)
    this.controls = new OrbitControls(this.camera, this.renderer.domElement)
    this.controls.enableDamping = true
    this.controls.dampingFactor = 0.06
    this.controls.minDistance = 8
    this.controls.maxDistance = 68
    this.controls.maxPolarAngle = Math.PI * 0.495
    this.controls.addEventListener('start', () => this.callbacks.onInteract?.())

    this.setupLighting()
    this.setupAmbientDust()
    this.setupOpticalBench()
    this.setupWaveSurface()
    this.setupSlitBaffleAndDetector()
    this.setupBarrierAndWell()
    this.setupHydrogenVolume()

    this.scene.add(this.benchGroup)
    this.scene.add(this.hydrogenGroup)

    // Pre-warm initial simulation so frame 1 is immediately cinematic!
    this.applyMode(this.state.mode, true, true)
    this.bindEvents()
    this.startLoop()
  }

  private setupLighting(): void {
    const hemi = new THREE.HemisphereLight(0x8cb4f5, 0x0a101b, 0.65)
    this.scene.add(hemi)
    const key = new THREE.DirectionalLight(0xeef6ff, 1.35)
    key.position.set(-14, 24, 18)
    this.scene.add(key)
    const rim = new THREE.DirectionalLight(0xffcf6e, 0.78)
    rim.position.set(18, 12, -16)
    this.scene.add(rim)
    const fill = new THREE.DirectionalLight(0x88c8ff, 0.95)
    fill.position.set(-22, 10, 22)
    this.scene.add(fill)
  }

  private setupAmbientDust(): void {
    const count = 260
    const pos = new Float32Array(count * 3)
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 68
      pos[i * 3 + 1] = Math.random() * 26 - 4
      pos[i * 3 + 2] = (Math.random() - 0.5) * 56
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    const sprite = document.createElement('canvas')
    sprite.width = 32; sprite.height = 32
    const sg = sprite.getContext('2d')!
    const grad = sg.createRadialGradient(16, 16, 0, 16, 16, 16)
    grad.addColorStop(0, 'rgba(200, 226, 255, 0.9)')
    grad.addColorStop(0.4, 'rgba(140, 190, 245, 0.35)')
    grad.addColorStop(1, 'rgba(100, 150, 220, 0)')
    sg.fillStyle = grad; sg.fillRect(0, 0, 32, 32)
    const mat = new THREE.PointsMaterial({
      color: 0x9cc7f2,
      size: 0.24,
      map: new THREE.CanvasTexture(sprite),
      transparent: true,
      opacity: 0.35,
      depthWrite: false,
    })
    this.dustPoints = new THREE.Points(geo, mat)
    this.scene.add(this.dustPoints)
  }

  private setupOpticalBench(): void {
    const W = this.solver.width
    const H = this.solver.height

    // Anodized slab base
    const slabGeo = new THREE.BoxGeometry(W + 1.8, 0.9, H + 1.8)
    const slabMat = new THREE.MeshStandardMaterial({
      color: 0x080c14,
      metalness: 0.68,
      roughness: 0.42,
    })
    const slab = new THREE.Mesh(slabGeo, slabMat)
    slab.position.y = -0.52
    this.benchGroup.add(slab)

    // Delicate brushed gold mounting edge rails
    const railGeoX = new THREE.BoxGeometry(W + 1.86, 0.06, 0.08)
    const railMat = new THREE.MeshStandardMaterial({
      color: 0xc9a355,
      metalness: 0.85,
      roughness: 0.28,
      emissive: 0x45320d,
      emissiveIntensity: 0.35,
    })
    for (const zSign of [-1, 1]) {
      const rail = new THREE.Mesh(railGeoX, railMat)
      rail.position.set(0, -0.05, zSign * (H * 0.5 + 0.9))
      this.benchGroup.add(rail)
    }

    // Corner optical bolts
    const boltGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.14, 16)
    const boltMat = new THREE.MeshStandardMaterial({ color: 0x4b5c76, metalness: 0.85, roughness: 0.25 })
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const bolt = new THREE.Mesh(boltGeo, boltMat)
        bolt.position.set(sx * (W * 0.5 + 0.45), -0.03, sz * (H * 0.5 + 0.45))
        this.benchGroup.add(bolt)
      }
    }

    // Field heatmap + etched grid floor
    this.fieldTexData = new Uint8Array(this.solver.size * 4)
    this.fieldTex = new THREE.DataTexture(
      this.fieldTexData,
      this.solver.nx,
      this.solver.ny,
      THREE.RGBAFormat,
      THREE.UnsignedByteType,
    )
    this.fieldTex.magFilter = THREE.LinearFilter
    this.fieldTex.minFilter = THREE.LinearFilter
    this.fieldTex.needsUpdate = true

    const floorGeo = new THREE.PlaneGeometry(W, H)
    floorGeo.rotateX(-Math.PI / 2)
    this.floorMat = new THREE.ShaderMaterial({
      vertexShader: BENCH_FLOOR_VERT,
      fragmentShader: BENCH_FLOOR_FRAG,
      uniforms: {
        uFieldTex: { value: this.fieldTex },
        uShowPhase: { value: this.state.showPhase ? 1 : 0 },
        uSize: { value: new THREE.Vector2(W, H) },
      },
    })
    this.floorMesh = new THREE.Mesh(floorGeo, this.floorMat)
    this.floorMesh.position.y = -0.02
    this.benchGroup.add(this.floorMesh)

    // Custom painted barrier blocks container
    this.benchGroup.add(this.customWallGroup)
  }

  private setupWaveSurface(): void {
    const W = this.solver.width
    const H = this.solver.height
    const segX = this.solver.nx - 1
    const segY = this.solver.ny - 1

    this.waveGeo = new THREE.PlaneGeometry(W, H, segX, segY)
    this.waveGeo.rotateX(-Math.PI / 2)

    const vertCount = this.solver.size
    this.waveAmpAttr = new THREE.BufferAttribute(new Float32Array(vertCount), 1)
    this.wavePhaseVecAttr = new THREE.BufferAttribute(new Float32Array(vertCount * 2), 2)
    this.wavePotAttr = new THREE.BufferAttribute(new Float32Array(vertCount), 1)
    this.waveGeo.setAttribute('aAmp', this.waveAmpAttr)
    this.waveGeo.setAttribute('aPhaseVec', this.wavePhaseVecAttr)
    this.waveGeo.setAttribute('aPot', this.wavePotAttr)

    this.waveMat = new THREE.ShaderMaterial({
      vertexShader: WAVE_SURFACE_VERT,
      fragmentShader: WAVE_SURFACE_FRAG,
      uniforms: {
        uHeightScale: { value: 1.0 },
        uShowPhase: { value: this.state.showPhase ? 1 : 0 },
        uTime: { value: 0 },
        uCameraPos: { value: new THREE.Vector3() },
      },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    })

    this.waveMesh = new THREE.Mesh(this.waveGeo, this.waveMat)
    this.waveMesh.position.y = 0.08
    this.waveMesh.renderOrder = 3
    this.benchGroup.add(this.waveMesh)
  }

  private setupSlitBaffleAndDetector(): void {
    this.benchGroup.add(this.slitGroup)

    // Curved back detector screen displaying live |psi|^2 interference fringes
    const ny = this.solver.ny
    this.detectorTexData = new Uint8Array(ny * 4)
    this.detectorTex = new THREE.DataTexture(
      this.detectorTexData,
      ny,
      1,
      THREE.RGBAFormat,
      THREE.UnsignedByteType,
    )
    this.detectorTex.magFilter = THREE.LinearFilter
    this.detectorTex.minFilter = THREE.LinearFilter
    this.detectorTex.needsUpdate = true

    const screenWidth = this.solver.height * 0.92
    const screenHeight = 8.4
    const screenGeo = new THREE.PlaneGeometry(screenWidth, screenHeight, 48, 1)
    // Gentle concave curve facing left (-X) toward the slits
    const pos = screenGeo.attributes.position as THREE.BufferAttribute
    for (let i = 0; i < pos.count; i++) {
      const lx = pos.getX(i)
      const curve = 1.65 * Math.pow(lx / (screenWidth * 0.5), 2)
      pos.setZ(i, curve)
    }
    screenGeo.computeVertexNormals()
    screenGeo.rotateY(-Math.PI / 2)

    this.detectorMat = new THREE.ShaderMaterial({
      vertexShader: DETECTOR_VERT,
      fragmentShader: DETECTOR_FRAG,
      uniforms: {
        uDetectorTex: { value: this.detectorTex },
      },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    })

    this.detectorMesh = new THREE.Mesh(screenGeo, this.detectorMat)
    this.detectorMesh.position.set(this.solver.detectorX + 1.15, screenHeight * 0.5 + 0.02, 0)
    this.detectorMesh.renderOrder = 4
    this.slitGroup.add(this.detectorMesh)

    // Sleek titanium top/bottom rails for the detector screen
    const railMat = new THREE.MeshStandardMaterial({
      color: 0x202a3b,
      metalness: 0.85,
      roughness: 0.3,
    })
    for (const ry of [0.08, screenHeight + 0.08]) {
      const barGeo = new THREE.PlaneGeometry(screenWidth + 0.2, 0.22, 48, 1)
      const bp = barGeo.attributes.position as THREE.BufferAttribute
      for (let i = 0; i < bp.count; i++) {
        const lx = bp.getX(i)
        bp.setZ(i, 1.65 * Math.pow(lx / (screenWidth * 0.5), 2))
      }
      barGeo.computeVertexNormals()
      barGeo.rotateY(-Math.PI / 2)
      const bar = new THREE.Mesh(barGeo, railMat)
      bar.position.set(this.solver.detectorX + 1.15, ry, 0)
      this.slitGroup.add(bar)
    }

    this.rebuildSlitPlates()
  }

  private rebuildSlitPlates(): void {
    // Keep detector screen meshes; clear only previous baffle plates marked userData.isBaffle
    const toRemove = this.slitGroup.children.filter((c) => c.userData.isBaffle)
    for (const c of toRemove) {
      this.slitGroup.remove(c)
      c.traverse((node) => {
        if (node instanceof THREE.Mesh) {
          node.geometry.dispose()
        }
      })
    }

    const g = this.solver.getSlitGeometry()
    const totalW = this.solver.height
    const yMin = -totalW * 0.5
    const yMax = totalW * 0.5
    const plateH = 3.75
    const plateMat = new THREE.MeshStandardMaterial({
      color: 0x223044,
      metalness: 0.72,
      roughness: 0.30,
      emissive: 0x0c1728,
      emissiveIntensity: 0.55,
      transparent: true,
      opacity: 0.86,
    })
    const capMat = new THREE.MeshStandardMaterial({ color: 0xc9a355, metalness: 0.9, roughness: 0.28, emissive: 0x3b2b0a, emissiveIntensity: 0.38 })
    const edgeGlowMat = new THREE.MeshBasicMaterial({ color: 0x3ac2e8 })

    const segments: Array<[number, number]> = []
    if (this.solver.slitMode === 'double') {
      const hs = g.slitSeparation * 0.5
      const hw = g.slitWidth * 0.5
      segments.push([yMin, -hs - hw])
      segments.push([-hs + hw, hs - hw])
      segments.push([hs + hw, yMax])
    } else {
      const hw = 0.85
      segments.push([yMin, -hw])
      segments.push([hw, yMax])
    }

    for (const [a, b] of segments) {
      const len = b - a
      if (len <= 0.1) continue
      const midZ = 0.5 * (a + b)
      const geo = new THREE.BoxGeometry(g.wallThickness, plateH, len)
      const mesh = new THREE.Mesh(geo, plateMat)
      mesh.position.set(g.wallX, plateH * 0.5, midZ)
      mesh.userData.isBaffle = true
      this.slitGroup.add(mesh)

      // Gold top edge cap for unmistakable optical-bench precision silhouette
      const capGeo = new THREE.BoxGeometry(g.wallThickness + 0.04, 0.055, len + 0.02)
      const cap = new THREE.Mesh(capGeo, capMat)
      cap.position.set(g.wallX, plateH + 0.03, midZ)
      cap.userData.isBaffle = true
      this.slitGroup.add(cap)

      // Glowing cyan catchlight strips facing slit openings
      for (const side of [a, b]) {
        if (Math.abs(side - yMin) > 0.2 && Math.abs(side - yMax) > 0.2) {
          const stripGeo = new THREE.BoxGeometry(g.wallThickness + 0.06, plateH, 0.045)
          const strip = new THREE.Mesh(stripGeo, edgeGlowMat)
          strip.position.set(g.wallX, plateH * 0.5, side)
          strip.userData.isBaffle = true
          this.slitGroup.add(strip)
        }
      }
    }
  }

  private setupBarrierAndWell(): void {
    this.benchGroup.add(this.barrierGroup)
    const bGeo = new THREE.BoxGeometry(1, 1, this.solver.height * 0.94)
    this.barrierMat = new THREE.ShaderMaterial({
      vertexShader: BARRIER_VERT,
      fragmentShader: BARRIER_FRAG,
      uniforms: {
        uRatio: { value: this.state.barrierRatio },
        uTime: { value: 0 },
        uCameraPos: { value: new THREE.Vector3() },
      },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
    this.barrierMesh = new THREE.Mesh(bGeo, this.barrierMat)
    this.barrierMesh.renderOrder = 2
    this.barrierGroup.add(this.barrierMesh)
    this.updateBarrierGeometry()

    // 2D square well frame walls
    this.benchGroup.add(this.wellGroup)
    const boxX = 8.4
    const boxY = 6.6
    const wh = 4.6
    const t = 0.26
    const wellMat = new THREE.MeshStandardMaterial({
      color: 0x0f1826,
      metalness: 0.72,
      roughness: 0.26,
      transparent: true,
      opacity: 0.55,
    })
    const rimMat = new THREE.MeshBasicMaterial({ color: 0xffd166 })

    const addWall = (w: number, d: number, x: number, z: number) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, wh, d), wellMat)
      m.position.set(x, wh * 0.5, z)
      this.wellGroup.add(m)
      const rim = new THREE.Mesh(new THREE.BoxGeometry(w + 0.04, 0.08, d + 0.04), rimMat)
      rim.position.set(x, wh + 0.03, z)
      this.wellGroup.add(rim)
    }
    addWall(boxX * 2 + t * 2, t, 0, -boxY - t * 0.5)
    addWall(boxX * 2 + t * 2, t, 0, boxY + t * 0.5)
    addWall(t, boxY * 2, -boxX - t * 0.5, 0)
    addWall(t, boxY * 2, boxX + t * 0.5, 0)
  }

  private updateBarrierGeometry(): void {
    const g = this.solver.getBarrierGeometry()
    const h = Math.max(1.2, Math.min(8.2, g.ratio * 3.8))
    this.barrierMesh.scale.set(g.width, h, 1)
    this.barrierMesh.position.set(g.startX + g.width * 0.5, h * 0.5, 0)
    this.barrierMat.uniforms.uRatio!.value = g.ratio
  }

  private setupHydrogenVolume(): void {
    const boxHalf = 8.2
    const geo = new THREE.BoxGeometry(boxHalf * 2, boxHalf * 2, boxHalf * 2)
    this.hydrogenMat = new THREE.ShaderMaterial({
      vertexShader: HYDROGEN_VERT,
      fragmentShader: HYDROGEN_FRAG,
      uniforms: {
        uCameraPos: { value: new THREE.Vector3() },
        uTime: { value: 0 },
        uExtent: { value: 5.5 },
        uGain: { value: 2.2 },
        uBoxHalf: { value: boxHalf },
        uOrbital: { value: 0 },
        uSliceEnabled: { value: 0 },
        uSlicePos: { value: 0 },
        uShowPhase: { value: 1 },
      },
      transparent: true,
      depthWrite: false,
      side: THREE.BackSide,
    })
    this.hydrogenBox = new THREE.Mesh(geo, this.hydrogenMat)
    this.hydrogenBox.renderOrder = 3
    this.hydrogenGroup.add(this.hydrogenBox)

    // Delicate soft-glow proton nucleus marker
    const nc = document.createElement('canvas')
    nc.width = 64; nc.height = 64
    const ng = nc.getContext('2d')!
    const nGrad = ng.createRadialGradient(32, 32, 0, 32, 32, 32)
    nGrad.addColorStop(0, 'rgba(255, 240, 198, 0.95)')
    nGrad.addColorStop(0.28, 'rgba(255, 210, 120, 0.55)')
    nGrad.addColorStop(1, 'rgba(255, 190, 90, 0)')
    ng.fillStyle = nGrad; ng.fillRect(0, 0, 64, 64)
    const nuc = new THREE.Sprite(new THREE.SpriteMaterial({
      map: new THREE.CanvasTexture(nc),
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }))
    nuc.scale.set(0.95, 0.95, 1)
    this.hydrogenGroup.add(nuc)

    // Faint precision reference reticle rings (x/y/z coordinate frame)
    this.hydrogenGroup.add(this.reticleGroup)
    this.buildHydrogenReticle(boxHalf)
  }

  private buildHydrogenReticle(boxHalf: number): void {
    const ringMat = new THREE.LineBasicMaterial({
      color: 0x526b8f,
      transparent: true,
      opacity: 0.16,
    })
    const goldRingMat = new THREE.LineBasicMaterial({
      color: 0xffd166,
      transparent: true,
      opacity: 0.16,
    })

    for (const frac of [0.36, 0.72]) {
      const r = boxHalf * frac
      const segs = 96
      const pts: THREE.Vector3[] = []
      for (let i = 0; i <= segs; i++) {
        const a = (i / segs) * Math.PI * 2
        pts.push(new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r))
      }
      const g = new THREE.BufferGeometry().setFromPoints(pts)
      this.reticleGroup.add(new THREE.Line(g, frac < 0.5 ? goldRingMat : ringMat))
    }

    // Minimal axis crosshairs
    const axLen = boxHalf * 0.92
    const axMat = new THREE.LineBasicMaterial({ color: 0x6f8eb6, transparent: true, opacity: 0.13 })
    for (const dir of [
      [new THREE.Vector3(-axLen, 0, 0), new THREE.Vector3(axLen, 0, 0)],
      [new THREE.Vector3(0, -axLen, 0), new THREE.Vector3(0, axLen, 0)],
      [new THREE.Vector3(0, 0, -axLen), new THREE.Vector3(0, 0, axLen)],
    ]) {
      this.reticleGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(dir), axMat))
    }
  }

  private syncCustomWallsVisual(): void {
    if (this.customPreviewMesh) {
      this.customWallGroup.remove(this.customPreviewMesh)
      this.customPreviewMesh.geometry.dispose()
      this.customPreviewMesh = undefined
    }
    const positions: Array<[number, number]> = []
    for (let j = 0; j < this.solver.ny; j += 2) {
      for (let i = 0; i < this.solver.nx; i += 2) {
        if (this.solver.customPotential[j * this.solver.nx + i]! > 1.0) {
          positions.push([this.solver.gridToWorldX(i), this.solver.gridToWorldY(j)])
        }
      }
    }
    if (positions.length === 0) return
    const geo = new THREE.BoxGeometry(this.solver.dx * 1.9, 2.2, this.solver.dx * 1.9)
    const mat = new THREE.MeshStandardMaterial({
      color: 0xffb33d,
      metalness: 0.4,
      roughness: 0.3,
      transparent: true,
      opacity: 0.55,
      emissive: 0x7a4308,
      emissiveIntensity: 0.55,
    })
    const inst = new THREE.InstancedMesh(geo, mat, positions.length)
    const dummy = new THREE.Object3D()
    for (let k = 0; k < positions.length; k++) {
      dummy.position.set(positions[k]![0], 1.1, positions[k]![1])
      dummy.updateMatrix()
      inst.setMatrixAt(k, dummy.matrix)
    }
    inst.instanceMatrix.needsUpdate = true
    this.customPreviewMesh = inst
    this.customWallGroup.add(inst)
  }

  private setCameraForMode(mode: QuantumMode): void {
    const portrait = this.camera.aspect < 0.85
    const zoom = portrait ? 1.92 : 1.0
    if (mode === 'hydrogen') {
      this.camera.position.set(12.0 * (portrait ? 1.4 : 1.0), 7.8 * (portrait ? 1.4 : 1.0), 17.5 * (portrait ? 1.4 : 1.0))
      this.controls.target.set(0, 0, 0)
      this.controls.maxPolarAngle = Math.PI * 0.92
      this.controls.minDistance = 7
      this.controls.maxDistance = 54
    } else if (mode === 'tunneling') {
      this.camera.position.set(-12.5 * zoom, 15.6 * zoom, 32.5 * zoom)
      this.controls.target.set(0.0, 0.8, 0)
      this.controls.maxPolarAngle = Math.PI * 0.48
      this.controls.minDistance = 12
      this.controls.maxDistance = 96
    } else {
      // Hero 3/4 optical-bench view capturing slits + evolving wave + curved detector screen
      this.camera.position.set(-15.5 * zoom, (portrait ? 24.0 : 16.5) * (portrait ? 1.15 : 1.0), 29.5 * zoom)
      this.controls.target.set(portrait ? 0.4 : 2.2, portrait ? 0.2 : 1.3, 0)
      this.controls.maxPolarAngle = Math.PI * 0.48
      this.controls.minDistance = 12
      this.controls.maxDistance = 96
    }
    this.controls.update()
  }

  resetCamera(): void {
    this.setCameraForMode(this.state.mode)
  }

  applyMode(mode: QuantumMode, prewarm = true, moveCamera = true): void {
    this.state.mode = mode
    const isHydrogen = mode === 'hydrogen'
    this.benchGroup.visible = !isHydrogen
    this.hydrogenGroup.visible = isHydrogen

    if (isHydrogen) {
      this.syncHydrogenUniforms()
      if (moveCamera) this.setCameraForMode('hydrogen')
      return
    }

    const preset: SimulationPreset = mode === 'tunneling'
      ? 'tunneling'
      : this.state.preset === 'well'
        ? 'well'
        : this.state.slitMode === 'single'
          ? 'single-slit'
          : 'double-slit'

    this.state.preset = preset
    this.solver.reset({
      preset,
      slitMode: this.state.slitMode,
      slitSeparation: this.state.slitSeparation,
      barrierRatio: this.state.barrierRatio,
      barrierWidth: this.state.barrierWidth,
    })
    this.syncCustomWallsVisual()
    this.updateVisibilityByPreset()

    if (prewarm) {
      if (preset === 'double-slit' || preset === 'single-slit') {
        // Pre-warm so frame 1 shows coherent wavepacket diffracting through BOTH slits
        this.solver.step(300)
      } else if (preset === 'tunneling') {
        // Pre-warm so frame 1 shows collision + evanescent decay + emerging transmitted pulse
        this.solver.step(200)
      } else {
        this.solver.step(60)
      }
    }

    if (moveCamera) this.setCameraForMode(mode)
    this.syncFieldToGPU()
    this.callbacks.onMetrics?.(this.solver.computeMetrics())
  }

  private updateVisibilityByPreset(): void {
    const p = this.solver.preset
    const isSlit = p === 'double-slit' || p === 'single-slit'
    this.slitGroup.visible = isSlit
    this.barrierGroup.visible = p === 'tunneling'
    this.wellGroup.visible = p === 'well'
    if (isSlit) this.rebuildSlitPlates()
    if (p === 'tunneling') this.updateBarrierGeometry()
  }

  private syncHydrogenUniforms(): void {
    const meta = getOrbitalMeta(this.state.orbitalId)
    const orbitalIndexMap: Record<OrbitalId, number> = {
      '1s': 0,
      '2s': 1,
      '2p0': 2,
      '3d0': 3,
      '4f0': 4,
      dipole: 5,
      current: 6,
    }
    this.hydrogenMat.uniforms.uOrbital!.value = orbitalIndexMap[meta.id]
    const gainBoostMap: Record<OrbitalId, number> = {
      '1s': 4.2,
      '2s': 12.5,
      '2p0': 12.0,
      '3d0': 24.0,
      '4f0': 46.0,
      dipole: 8.6,
      current: 20.0,
    }
    this.hydrogenMat.uniforms.uExtent!.value = meta.defaultExtent
    this.hydrogenMat.uniforms.uGain!.value = gainBoostMap[meta.id] ?? meta.defaultGain * 3.0
    this.hydrogenMat.uniforms.uSliceEnabled!.value = this.state.sliceEnabled ? 1 : 0
    this.hydrogenMat.uniforms.uSlicePos!.value = this.state.slicePos
    this.hydrogenMat.uniforms.uShowPhase!.value = this.state.showPhase ? 1 : 0
  }

  updateState(patch: Partial<QuantumRenderState>): void {
    const prev = this.state
    this.state = { ...this.state, ...patch }

    this.floorMat.uniforms.uShowPhase!.value = this.state.showPhase ? 1 : 0
    this.waveMat.uniforms.uShowPhase!.value = this.state.showPhase ? 1 : 0
    this.controls.enabled = !this.state.drawMode || this.state.mode === 'hydrogen'

    if (patch.mode && patch.mode !== prev.mode) {
      this.applyMode(patch.mode, true, true)
      return
    }

    if (this.state.mode === 'hydrogen') {
      this.syncHydrogenUniforms()
      return
    }

    if (patch.preset && patch.preset !== prev.preset) {
      this.solver.reset({
        preset: patch.preset,
        slitMode: this.state.slitMode,
        slitSeparation: this.state.slitSeparation,
        barrierRatio: this.state.barrierRatio,
        barrierWidth: this.state.barrierWidth,
      })
      this.updateVisibilityByPreset()
      this.syncCustomWallsVisual()
      if (patch.preset === 'double-slit' || patch.preset === 'single-slit') this.solver.step(300)
      if (patch.preset === 'tunneling') this.solver.step(200)
      this.syncFieldToGPU()
      this.callbacks.onMetrics?.(this.solver.computeMetrics())
      return
    }

    if (
      (patch.slitMode !== undefined && patch.slitMode !== prev.slitMode) ||
      (patch.slitSeparation !== undefined && Math.abs(patch.slitSeparation - prev.slitSeparation) > 0.001)
    ) {
      this.solver.setSlitParams(this.state.slitMode, this.state.slitSeparation)
      this.state.preset = this.solver.preset
      this.rebuildSlitPlates()
      this.syncFieldToGPU()
    }

    if (
      (patch.barrierRatio !== undefined && Math.abs(patch.barrierRatio - prev.barrierRatio) > 0.001) ||
      (patch.barrierWidth !== undefined && Math.abs(patch.barrierWidth - prev.barrierWidth) > 0.001)
    ) {
      this.solver.setBarrierParams(this.state.barrierRatio, this.state.barrierWidth)
      this.updateBarrierGeometry()
      this.syncFieldToGPU()
      this.callbacks.onMetrics?.(this.solver.computeMetrics())
    }
  }

  relaunch(preserveCustom = false): void {
    if (this.state.mode === 'hydrogen') {
      this.hydrogenTime = 0
      return
    }
    this.solver.reset({
      preset: this.solver.preset,
      slitMode: this.state.slitMode,
      slitSeparation: this.state.slitSeparation,
      barrierRatio: this.state.barrierRatio,
      barrierWidth: this.state.barrierWidth,
      preserveCustomPotential: preserveCustom,
    })
    if (!preserveCustom) this.syncCustomWallsVisual()
    this.syncFieldToGPU()
    this.callbacks.onMetrics?.(this.solver.computeMetrics())
  }

  clearCustomWalls(): void {
    this.solver.clearCustomPotential()
    this.syncCustomWallsVisual()
    this.syncFieldToGPU()
  }

  clearDetector(): void {
    this.solver.clearDetector()
    this.syncFieldToGPU()
  }

  private syncFieldToGPU(): void {
    const nx = this.solver.nx
    const ny = this.solver.ny
    const prob = this.solver.prob
    const phase = this.solver.phase
    const pot = this.solver.potential
    const cPot = this.solver.customPotential

    // Find robust peak so both intense incident wave and delicate tails read clearly
    let pMax = 1e-5
    for (let k = 0; k < this.solver.size; k++) {
      const p = prob[k]!
      if (p > pMax) pMax = p
    }
    const invSqrtMax = 1 / Math.sqrt(Math.max(0.015, pMax))

    const posAttr = this.waveGeo.attributes.position as THREE.BufferAttribute
    const posArr = posAttr.array as Float32Array
    const ampArr = this.waveAmpAttr.array as Float32Array
    const phaseVecArr = this.wavePhaseVecAttr.array as Float32Array
    const potArr = this.wavePotAttr.array as Float32Array
    const texData = this.fieldTexData
    const vNormInv = 1 / 28

    // PlaneGeometry rows go from +Z (top, j=ny-1) to -Z (bottom, j=0) when rotated -PI/2 around X
    for (let j = 0; j < ny; j++) {
      const gridRow = j * nx
      const texRow = (ny - 1 - j) * nx
      for (let i = 0; i < nx; i++) {
        const gIdx = gridRow + i
        const vIdx = gridRow + i
        const rawAmp = Math.sqrt(Math.max(0, prob[gIdx]!)) * invSqrtMax
        // Gentle gamma lifts faint tunneling tails & outer interference fringes nicely
        const visualAmp = Math.pow(Math.min(1.35, rawAmp), 0.72)
        const ph = phase[gIdx]!
        const pv = Math.min(1, pot[gIdx]! * vNormInv)
        const cpv = Math.min(1, cPot[gIdx]! * vNormInv)

        posArr[vIdx * 3 + 1] = visualAmp * 3.85
        ampArr[vIdx] = visualAmp
        phaseVecArr[vIdx * 2] = Math.cos(ph)
        phaseVecArr[vIdx * 2 + 1] = Math.sin(ph)
        potArr[vIdx] = pv

        const t4 = (texRow + i) * 4
        texData[t4] = Math.min(255, Math.round(visualAmp * 220))
        texData[t4 + 1] = Math.round(((ph + Math.PI) / (2 * Math.PI)) * 255)
        texData[t4 + 2] = Math.round(pv * 255)
        texData[t4 + 3] = Math.round(cpv * 255)
      }
    }

    posAttr.needsUpdate = true
    this.waveAmpAttr.needsUpdate = true
    this.wavePhaseVecAttr.needsUpdate = true
    this.wavePotAttr.needsUpdate = true
    this.waveGeo.computeVertexNormals()
    this.fieldTex.needsUpdate = true

    // Update curved detector fringe texture
    let instMax = 1e-6
    for (let j = 0; j < ny; j++) {
      if (this.solver.detectorInstant[j]! > instMax) instMax = this.solver.detectorInstant[j]!
    }
    let accumMax = 1e-5
    for (let j = 0; j < ny; j++) {
      if (this.solver.detectorAccum[j]! > accumMax) accumMax = this.solver.detectorAccum[j]!
    }
    for (let j = 0; j < ny; j++) {
      const uIdx = j * 4
      const jL = Math.max(0, j - 1)
      const jR = Math.min(ny - 1, j + 1)
      const smAcc = 0.25 * this.solver.detectorAccum[jL]! + 0.5 * this.solver.detectorAccum[j]! + 0.25 * this.solver.detectorAccum[jR]!
      const accN = Math.pow(Math.min(1, smAcc / accumMax), 0.80)
      const smIns = 0.25 * this.solver.detectorInstant[jL]! + 0.5 * this.solver.detectorInstant[j]! + 0.25 * this.solver.detectorInstant[jR]!
      const insN = Math.min(1, smIns / instMax)
      this.detectorTexData[uIdx] = Math.round(accN * 255)
      this.detectorTexData[uIdx + 1] = Math.round(insN * 255)
      this.detectorTexData[uIdx + 2] = 0
      this.detectorTexData[uIdx + 3] = 255
    }
    this.detectorTex.needsUpdate = true
  }

  private paintFromPointer(clientX: number, clientY: number, erase: boolean): void {
    const rect = this.renderer.domElement.getBoundingClientRect()
    this.pointerNDC.x = ((clientX - rect.left) / rect.width) * 2 - 1
    this.pointerNDC.y = -((clientY - rect.top) / rect.height) * 2 + 1
    this.raycaster.setFromCamera(this.pointerNDC, this.camera)
    if (this.raycaster.ray.intersectPlane(this.benchPlane, this.hitPoint)) {
      this.solver.paintPotential(this.hitPoint.x, this.hitPoint.z, 0.72, erase ? 0 : 26)
      this.customDirty = true
      this.callbacks.onInteract?.()
    }
  }

  private readonly onPointerDown = (e: PointerEvent) => {
    if (!this.state.drawMode || this.state.mode === 'hydrogen') return
    this.isDrawing = true
    this.paintFromPointer(e.clientX, e.clientY, e.shiftKey || e.button === 2)
  }

  private readonly onPointerMove = (e: PointerEvent) => {
    if (!this.isDrawing || !this.state.drawMode || this.state.mode === 'hydrogen') return
    this.paintFromPointer(e.clientX, e.clientY, e.shiftKey)
  }

  private readonly onPointerUp = () => {
    this.isDrawing = false
  }

  private readonly onResize = () => {
    if (this.disposed) return
    const w = Math.max(1, this.container.clientWidth)
    const h = Math.max(1, this.container.clientHeight)
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
    this.renderer.setSize(w, h)
  }

  private bindEvents(): void {
    const el = this.renderer.domElement
    el.addEventListener('pointerdown', this.onPointerDown)
    window.addEventListener('pointermove', this.onPointerMove)
    window.addEventListener('pointerup', this.onPointerUp)
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(this.onResize)
      this.resizeObserver.observe(this.container)
    } else {
      window.addEventListener('resize', this.onResize)
    }
  }

  private startLoop(): void {
    this.lastFrameMs = performance.now()
    const tick = (now: number) => {
      if (this.disposed) return
      this.rafId = requestAnimationFrame(tick)
      const dtSec = Math.min(0.05, Math.max(0.001, (now - this.lastFrameMs) / 1000))
      this.lastFrameMs = now

      this.controls.update()
      this.dustPoints.rotation.y += dtSec * (this.state.reducedMotion ? 0.004 : 0.015)

      if (this.state.mode === 'hydrogen') {
        if (this.state.playing) {
          this.hydrogenTime += dtSec * (this.state.reducedMotion ? 0.35 : 1.0)
        }
        this.hydrogenMat.uniforms.uTime!.value = this.hydrogenTime
        this.hydrogenMat.uniforms.uCameraPos!.value.copy(this.camera.position)
      } else {
        if (this.customDirty) {
          this.syncCustomWallsVisual()
          this.customDirty = false
        }
        if (this.state.playing) {
          const substeps = this.state.reducedMotion ? 2 : 5
          this.solver.step(substeps)
          // Auto-relaunch fresh wavepacket once current one exits into the sponge boundary
          if (this.solver.preset !== 'well' && this.solver.time > 10.5) {
            const m = this.solver.computeMetrics()
            if (m.norm < 0.08) {
              const savedAccum = new Float32Array(this.solver.detectorAccum)
              const keepCustom = this.solver.customPotential.some((v) => v > 0.01)
              this.solver.reset({
                preset: this.solver.preset,
                slitMode: this.state.slitMode,
                slitSeparation: this.state.slitSeparation,
                barrierRatio: this.state.barrierRatio,
                barrierWidth: this.state.barrierWidth,
                preserveCustomPotential: keepCustom,
              })
              if (this.solver.preset === 'double-slit' || this.solver.preset === 'single-slit') {
                this.solver.detectorAccum.set(savedAccum)
                this.solver.step(200)
              } else if (this.solver.preset === 'tunneling') {
                this.solver.step(170)
              }
            }
          }
        }
        this.waveMat.uniforms.uTime!.value = this.solver.time
        this.waveMat.uniforms.uCameraPos!.value.copy(this.camera.position)
        this.barrierMat.uniforms.uTime!.value = this.solver.time
        this.barrierMat.uniforms.uCameraPos!.value.copy(this.camera.position)
        this.syncFieldToGPU()

        this.metricsTimer += dtSec
        if (this.metricsTimer >= 0.14) {
          this.metricsTimer = 0
          this.callbacks.onMetrics?.(this.solver.computeMetrics())
        }
      }

      this.renderer.render(this.scene, this.camera)
    }
    this.rafId = requestAnimationFrame(tick)
  }

  dispose(): void {
    this.disposed = true
    cancelAnimationFrame(this.rafId)
    const el = this.renderer.domElement
    el.removeEventListener('pointerdown', this.onPointerDown)
    window.removeEventListener('pointermove', this.onPointerMove)
    window.removeEventListener('pointerup', this.onPointerUp)
    this.resizeObserver?.disconnect()
    window.removeEventListener('resize', this.onResize)
    this.controls.dispose()
    this.fieldTex.dispose()
    this.detectorTex.dispose()
    this.scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.Points || obj instanceof THREE.Line) {
        obj.geometry.dispose()
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose())
        else obj.material.dispose()
      }
    })
    this.renderer.dispose()
    el.remove()
  }
}
