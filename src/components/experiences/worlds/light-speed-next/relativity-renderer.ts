import * as THREE from 'three'

import {
  abeamAberrationAngleRad,
  clamp,
  clampBeta,
  createProceduralStarCatalog,
} from './relativity-physics'

export type FlightCameraPreset = 'cockpit' | 'cube' | 'aft'

export type FlightRenderState = {
  beta: number
  relativistic: boolean
  doppler: boolean
  paused: boolean
  cameraPreset: FlightCameraPreset
  reducedMotion: boolean
}

export type RelativityRendererHandle = {
  updateState: (next: FlightRenderState) => void
  resetView: () => void
  getLookAngles: () => { yaw: number; pitch: number }
  captureDataUrl: () => string | null
  resize: () => void
  dispose: () => void
}

const GLSL_PLANCK_AND_RELATIVITY = /* glsl */ `
float safeGamma(float beta) {
  return inversesqrt(max(1e-5, 1.0 - beta * beta));
}

// Smooth Planckian blackbody RGB fit (800 K → 80,000 K) with subtle UV/IR aesthetic fade
vec3 blackbodyColor(float kelvin, float visMix) {
  float k = clamp(kelvin, 800.0, 80000.0);
  float t = k * 0.01;
  float r;
  float g;
  float b;

  if (t <= 66.0) {
    r = 255.0;
    g = t <= 1.0 ? 0.0 : 99.4708025861 * log(t) - 161.1195681661;
    b = t <= 19.0 ? 0.0 : 138.5177312231 * log(t - 10.0) - 305.0447927307;
  } else {
    r = 329.698727446 * pow(t - 60.0, -0.1332047592);
    g = 288.1221695283 * pow(t - 60.0, -0.0755148492);
    b = 255.0;
  }

  vec3 col = clamp(vec3(r, g, b) / 255.0, 0.0, 1.0);

  // Deep infrared crimson shift below 2,300 K
  if (k < 2300.0) {
    float ir = clamp((2300.0 - k) / 1500.0, 0.0, 1.0);
    col.r *= (1.0 - 0.34 * ir);
    col.g *= (1.0 - 0.72 * ir);
    col.b = 0.0;
  }

  // Intense sapphire-violet tail as spectrum shifts past 24,000 K into UV
  if (k > 24000.0) {
    float uv = clamp((log(k) - log(24000.0)) / 1.55, 0.0, 1.0);
    col = mix(col, vec3(0.46, 0.70, 1.0), uv * 0.72);
    col = mix(col, vec3(0.62, 0.56, 1.0), max(0.0, uv - 0.45) * 0.48);
  }

  float vis = 1.0;
  if (k < 2400.0) {
    vis = exp(-pow((2400.0 - k) / 980.0, 1.45));
  } else if (k > 28000.0) {
    vis = pow(28000.0 / k, 0.42);
  }
  return col * mix(1.0, clamp(vis, 0.14, 1.0), visMix);
}

// Ship flies along Three.js -Z, so physics +Z is -z_three.
// Returns apparent retarded-time vertex displacement relative to observer at origin.
vec3 terrellTransform(vec3 relThreePos, float beta, float relMix, out float dopplerOut, out float ctRetOut) {
  float b = clamp(beta * relMix, 0.0, 0.996);
  float g = safeGamma(b);
  vec3 physPos = vec3(relThreePos.x, relThreePos.y, -relThreePos.z);
  float r = length(physPos);
  float cosRest = r > 1e-4 ? physPos.z / r : 1.0;
  float zPrime = g * (physPos.z + b * r);
  ctRetOut = -g * (r + b * physPos.z);
  dopplerOut = g * (1.0 + b * cosRest);
  vec3 apparentThree = vec3(physPos.x, physPos.y, -zPrime);
  return mix(relThreePos, apparentThree, relMix);
}
`

function createCubeFaceCanvasTexture(kind: 'front' | 'rear' | 'side'): THREE.CanvasTexture {
  const size = 512
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')!

  if (kind === 'rear') {
    // Trailing face (-Z_three / +Z_phys): unmistakable luminous amber-coral Terrell indicator
    ctx.fillStyle = '#2d1512'
    ctx.fillRect(0, 0, size, size)
    const cells = 6
    const step = size / cells
    for (let y = 0; y < cells; y++) {
      for (let x = 0; x < cells; x++) {
        const checker = (x + y) % 2 === 0
        ctx.fillStyle = checker ? '#f2784b' : '#4a1d17'
        ctx.fillRect(x * step, y * step, step, step)
      }
    }
    ctx.strokeStyle = 'rgba(255, 224, 180, 0.65)'
    ctx.lineWidth = 4
    ctx.strokeRect(18, 18, size - 36, size - 36)
    // Center glowing diamond & crisp label
    ctx.fillStyle = 'rgba(20, 8, 6, 0.82)'
    ctx.fillRect(92, 188, size - 184, 136)
    ctx.strokeStyle = '#ffd166'
    ctx.lineWidth = 4
    ctx.strokeRect(92, 188, size - 184, 136)
    ctx.fillStyle = '#ffd166'
    ctx.font = '700 54px ui-monospace, SFMono-Regular, Menlo, monospace'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('REAR', size / 2, 238)
    ctx.fillStyle = '#ff9f76'
    ctx.font = '600 28px ui-monospace, SFMono-Regular, Menlo, monospace'
    ctx.fillText('TERRELL -Z', size / 2, 290)
  } else if (kind === 'front') {
    // Leading face (+Z_three / -Z_phys): cool electric cyan
    ctx.fillStyle = '#0c1f2e'
    ctx.fillRect(0, 0, size, size)
    const cells = 6
    const step = size / cells
    for (let y = 0; y < cells; y++) {
      for (let x = 0; x < cells; x++) {
        const checker = (x + y) % 2 === 0
        ctx.fillStyle = checker ? '#3ba3d9' : '#10293d'
        ctx.fillRect(x * step, y * step, step, step)
      }
    }
    ctx.strokeStyle = 'rgba(180, 238, 255, 0.65)'
    ctx.lineWidth = 4
    ctx.strokeRect(18, 18, size - 36, size - 36)
    ctx.fillStyle = 'rgba(5, 14, 24, 0.82)'
    ctx.fillRect(92, 188, size - 184, 136)
    ctx.strokeStyle = '#7cd7ff'
    ctx.lineWidth = 4
    ctx.strokeRect(92, 188, size - 184, 136)
    ctx.fillStyle = '#e6f8ff'
    ctx.font = '700 52px ui-monospace, SFMono-Regular, Menlo, monospace'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('FRONT', size / 2, 238)
    ctx.fillStyle = '#7cd7ff'
    ctx.font = '600 28px ui-monospace, SFMono-Regular, Menlo, monospace'
    ctx.fillText('LEADING +Z', size / 2, 290)
  } else {
    // Side faces (±X, ±Y): architectural titanium + warm alabaster-gold grid
    ctx.fillStyle = '#181e2b'
    ctx.fillRect(0, 0, size, size)
    const cells = 6
    const step = size / cells
    for (let y = 0; y < cells; y++) {
      for (let x = 0; x < cells; x++) {
        const checker = (x + y) % 2 === 0
        ctx.fillStyle = checker ? '#d8d2c5' : '#222b3d'
        ctx.fillRect(x * step, y * step, step, step)
      }
    }
    ctx.strokeStyle = 'rgba(255, 209, 102, 0.62)'
    ctx.lineWidth = 4
    ctx.strokeRect(14, 14, size - 28, size - 28)
    // Center precision reticle cross
    ctx.strokeStyle = 'rgba(255, 209, 102, 0.8)'
    ctx.lineWidth = 3
    ctx.beginPath()
    ctx.moveTo(size / 2 - 42, size / 2)
    ctx.lineTo(size / 2 + 42, size / 2)
    ctx.moveTo(size / 2, size / 2 - 42)
    ctx.lineTo(size / 2, size / 2 + 42)
    ctx.stroke()
    ctx.beginPath()
    ctx.arc(size / 2, size / 2, 68, 0, Math.PI * 2)
    ctx.stroke()
  }

  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  texture.needsUpdate = true
  return texture
}

function buildRelativisticCubeMaterial(
  faceMap: THREE.Texture,
  faceKind: number, // 0 = side, 1 = rear (-Z_three), 2 = front (+Z_three)
  sharedUniforms: {
    uBeta: { value: number }
    uRelativistic: { value: number }
    uDoppler: { value: number }
    uTime: { value: number }
  },
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uBeta: sharedUniforms.uBeta,
      uRelativistic: sharedUniforms.uRelativistic,
      uDoppler: sharedUniforms.uDoppler,
      uTime: sharedUniforms.uTime,
      uMap: { value: faceMap },
      uFaceKind: { value: faceKind },
      uOffset: { value: new THREE.Vector3(0, 0, 0) },
    },
    vertexShader: /* glsl */ `
      ${GLSL_PLANCK_AND_RELATIVITY}
      uniform float uBeta;
      uniform float uRelativistic;
      uniform float uDoppler;
      uniform vec3 uOffset;

      varying vec2 vUv;
      varying vec3 vNormalWorld;
      varying vec3 vApparentPos;
      varying float vDoppler;
      varying float vCtRet;

      void main() {
        vUv = uv;
        vec3 relPos = position + uOffset;
        float doppler;
        float ctRet;
        vec3 apparent = terrellTransform(relPos, uBeta, uRelativistic, doppler, ctRet);
        vDoppler = mix(1.0, doppler, uRelativistic);
        vCtRet = ctRet;
        vApparentPos = apparent;
        vNormalWorld = normal;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(apparent, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      ${GLSL_PLANCK_AND_RELATIVITY}
      uniform sampler2D uMap;
      uniform float uDoppler;
      uniform float uRelativistic;
      uniform float uFaceKind;

      varying vec2 vUv;
      varying vec3 vNormalWorld;
      varying vec3 vApparentPos;
      varying float vDoppler;
      varying float vCtRet;

      void main() {
        vec3 tex = texture2D(uMap, vUv).rgb;

        // Compute true rotated geometric normal using screen-space derivatives of apparent surface!
        vec3 dx = dFdx(vApparentPos);
        vec3 dy = dFdy(vApparentPos);
        vec3 geomNormal = normalize(cross(dx, dy));
        if (!gl_FrontFacing) geomNormal = -geomNormal;

        vec3 keyLight = normalize(vec3(-0.6, 0.72, 0.55));
        vec3 fillLight = normalize(vec3(0.7, -0.3, -0.5));
        vec3 viewDir = normalize(-vApparentPos);

        float diffKey = max(0.0, dot(geomNormal, keyLight));
        float diffFill = max(0.0, dot(geomNormal, fillLight));
        float rim = pow(max(0.0, 1.0 - max(0.0, dot(geomNormal, viewDir))), 2.4);

        vec3 lit = tex * (0.48 + 0.62 * diffKey + 0.22 * diffFill);
        lit += vec3(0.95, 0.85, 0.68) * rim * (uFaceKind == 1.0 ? 0.34 : 0.22);

        // Make the rear Terrell indicator subtly emissive so it pops clearly against the void
        if (uFaceKind == 1.0) {
          lit += vec3(0.96, 0.42, 0.18) * 0.16;
        } else if (uFaceKind == 2.0) {
          lit += vec3(0.20, 0.72, 0.98) * 0.14;
        }

        // Apply Doppler blackbody color tint & moderate beaming for readability
        float dMix = uDoppler * uRelativistic;
        if (dMix > 0.001) {
          float tempK = clamp(6200.0 * vDoppler, 1200.0, 42000.0);
          vec3 shiftCol = blackbodyColor(tempK, 0.55);
          // Blend gently on face colors so REAR amber / FRONT cyan stay distinguishable!
          lit *= mix(vec3(1.0), shiftCol * 1.18, dMix * 0.48);
          float beam = clamp(pow(max(0.02, vDoppler), 0.52), 0.32, 1.85);
          lit *= mix(1.0, beam, dMix * 0.65);
        }

        // Fade distant cubes smoothly into transparency so they never occlude bright cone stars as dark silhouettes
        float dist = length(vApparentPos);
        float alpha = smoothstep(230.0, 52.0, dist);
        if (alpha < 0.015) discard;
        lit *= mix(0.35, 1.0, smoothstep(210.0, 65.0, dist));

        gl_FragColor = vec4(lit, alpha);
      }
    `,
    side: THREE.FrontSide,
    transparent: true,
  })
}

function buildRelativisticCorridorMaterial(
  baseColor: THREE.Color,
  emissiveStrength: number,
  sharedUniforms: {
    uBeta: { value: number }
    uRelativistic: { value: number }
    uDoppler: { value: number }
  },
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uBeta: sharedUniforms.uBeta,
      uRelativistic: sharedUniforms.uRelativistic,
      uDoppler: sharedUniforms.uDoppler,
      uBaseColor: { value: baseColor },
      uEmissive: { value: emissiveStrength },
      uZOffset: { value: 0 },
    },
    vertexShader: /* glsl */ `
      ${GLSL_PLANCK_AND_RELATIVITY}
      uniform float uBeta;
      uniform float uRelativistic;
      uniform float uZOffset;

      varying float vDoppler;
      varying vec3 vApparentPos;

      void main() {
        vec3 relPos = (modelMatrix * vec4(position, 1.0)).xyz + vec3(0.0, 0.0, uZOffset);
        float doppler;
        float ctRet;
        vec3 apparent = terrellTransform(relPos, uBeta, uRelativistic, doppler, ctRet);
        vDoppler = mix(1.0, doppler, uRelativistic);
        vApparentPos = apparent;
        gl_Position = projectionMatrix * viewMatrix * vec4(apparent, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      ${GLSL_PLANCK_AND_RELATIVITY}
      uniform vec3 uBaseColor;
      uniform float uEmissive;
      uniform float uDoppler;
      uniform float uRelativistic;

      varying float vDoppler;
      varying vec3 vApparentPos;

      void main() {
        float dMix = uDoppler * uRelativistic;
        float tempK = clamp(5800.0 * vDoppler, 1000.0, 46000.0);
        vec3 shiftCol = blackbodyColor(tempK, 0.65);
        vec3 col = uBaseColor * uEmissive;

        // Strong readable Doppler color shift on luminous navigation rings & guide rails
        col = mix(col, col * shiftCol * 1.45 + shiftCol * 0.28 * uEmissive, dMix * 0.82);

        float beam = clamp(pow(max(0.02, vDoppler), 0.85), 0.16, 2.25);
        col *= mix(1.0, beam, dMix * 0.72);

        float dist = length(vApparentPos);
        float alpha = smoothstep(240.0, 12.0, dist) * 0.92;
        if (dist < 0.8) alpha *= smoothstep(0.2, 0.8, dist);
        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  })
}

export function createRelativityRenderer(
  canvas: HTMLCanvasElement,
  initialState: FlightRenderState,
  onLookChange?: (yaw: number, pitch: number) => void,
): RelativityRendererHandle {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: false,
    alpha: false,
  })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
  renderer.setClearColor(0x05070c, 1)
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.08

  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(62, 1, 0.08, 600)
  camera.rotation.order = 'YXZ'

  const state: FlightRenderState = { ...initialState }
  let smoothedBeta = clampBeta(state.beta, 0.996)
  let smoothedRel = state.relativistic ? 1 : 0
  let smoothedDoppler = state.doppler ? 1 : 0
  let travelZ = 0
  let simTime = 0
  let yaw = 0
  let pitch = 0
  let targetYaw = 0
  let targetPitch = 0
  let disposed = false
  let rafId = 0

  const sharedUniforms = {
    uBeta: { value: smoothedBeta },
    uRelativistic: { value: smoothedRel },
    uDoppler: { value: smoothedDoppler },
    uTime: { value: 0 },
  }

  // ── 1. Relativistic aberration sky dome ────────────────────────────────────
  const skyGeo = new THREE.SphereGeometry(280, 48, 32)
  const skyMat = new THREE.ShaderMaterial({
    uniforms: {
      uBeta: sharedUniforms.uBeta,
      uRelativistic: sharedUniforms.uRelativistic,
      uDoppler: sharedUniforms.uDoppler,
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uBeta;
      uniform float uRelativistic;
      uniform float uDoppler;
      varying vec3 vDir;

      void main() {
        // Ship forward is -Z
        float cosObs = clamp(-vDir.z, -1.0, 1.0);
        float intensity = uBeta * uRelativistic;
        float dop = uDoppler * intensity;

        vec3 base = vec3(0.015, 0.022, 0.038);
        // Subtle electric sapphire headlight glow concentrated in the forward aberration cone
        float fwd = pow(max(0.0, cosObs), mix(2.0, 9.0, intensity));
        float midRing = exp(-pow((cosObs - uBeta * 0.85) / 0.28, 2.0));
        // Subtle ember-crimson receding wake glow behind ship
        float aft = pow(max(0.0, -cosObs), 2.6);

        vec3 fwdGlow = vec3(0.05, 0.20, 0.56) * fwd * (0.24 + 0.72 * dop);
        vec3 ringGlow = vec3(0.06, 0.14, 0.30) * midRing * intensity * 0.32;
        vec3 aftGlow = vec3(0.28, 0.055, 0.035) * aft * (0.20 + 0.62 * dop);

        gl_FragColor = vec4(base + fwdGlow + ringGlow + aftGlow, 1.0);
      }
    `,
    side: THREE.BackSide,
    depthWrite: false,
  })
  const skyMesh = new THREE.Mesh(skyGeo, skyMat)
  scene.add(skyMesh)

  // ── 2. Procedural Harvard O–M blackbody starfield + Milky Way band ─────────
  const stars = createProceduralStarCatalog(8800, 20261222)
  const starPos = new Float32Array(stars.length * 3)
  const starTemp = new Float32Array(stars.length)
  const starLum = new Float32Array(stars.length)
  const starSize = new Float32Array(stars.length)
  const starGal = new Float32Array(stars.length)

  for (let i = 0; i < stars.length; i++) {
    const s = stars[i]
    starPos[i * 3] = s.dx
    starPos[i * 3 + 1] = s.dy
    starPos[i * 3 + 2] = -s.dz // physics +Z → Three.js -Z
    starTemp[i] = s.temperatureK
    starLum[i] = s.luminance
    starSize[i] = s.size
    starGal[i] = s.galactic ? 1 : 0
  }

  const starGeo = new THREE.BufferGeometry()
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3))
  starGeo.setAttribute('aTemp', new THREE.BufferAttribute(starTemp, 1))
  starGeo.setAttribute('aLum', new THREE.BufferAttribute(starLum, 1))
  starGeo.setAttribute('aSize', new THREE.BufferAttribute(starSize, 1))
  starGeo.setAttribute('aGal', new THREE.BufferAttribute(starGal, 1))

  const starMat = new THREE.ShaderMaterial({
    uniforms: {
      uBeta: sharedUniforms.uBeta,
      uRelativistic: sharedUniforms.uRelativistic,
      uDoppler: sharedUniforms.uDoppler,
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
    },
    vertexShader: /* glsl */ `
      ${GLSL_PLANCK_AND_RELATIVITY}
      attribute float aTemp;
      attribute float aLum;
      attribute float aSize;
      attribute float aGal;

      uniform float uBeta;
      uniform float uRelativistic;
      uniform float uDoppler;
      uniform float uPixelRatio;

      varying vec3 vColor;
      varying float vBright;
      varying float vFlare;

      void main() {
        vec3 dirRest = normalize(position);
        float cosRest = -dirRest.z; // +1 dead ahead (-Z)
        float b = clamp(uBeta * uRelativistic, 0.0, 0.996);
        float g = safeGamma(b);

        // Exact relativistic aberration on the celestial sphere
        float cosObs = (cosRest + b) / (1.0 + b * cosRest);
        float sinRest = sqrt(max(0.0, 1.0 - cosRest * cosRest));
        float sinObs = sqrt(max(0.0, 1.0 - cosObs * cosObs));

        vec2 xyUnit = sinRest > 1e-5 ? dirRest.xy / sinRest : vec2(1.0, 0.0);
        vec3 dirObs = vec3(xyUnit * sinObs, -cosObs);
        vec3 worldDir = normalize(mix(dirRest, dirObs, uRelativistic));

        // Exact Doppler factor D = γ(1 + β cosθ_rest)
        float doppler = g * (1.0 + b * cosRest);
        float activeDoppler = mix(1.0, doppler, uDoppler * uRelativistic);
        float shiftedTemp = aTemp * activeDoppler;

        // Planckian blackbody color + UV/IR rolloff
        vColor = blackbodyColor(shiftedTemp, uDoppler * uRelativistic * 0.72);

        // Exact D³ beaming compressed gently via HDR shoulder so bright nose cone sparkles
        float rawBeam = pow(max(0.08, doppler), 3.0);
        float softBeam = mix(1.0, clamp(pow(rawBeam, 0.42), 0.16, 4.2), uDoppler * uRelativistic);
        vBright = aLum * softBeam;
        vFlare = smoothstep(0.66, 1.0, aLum) * (1.0 + 0.35 * uRelativistic * max(0.0, cosObs));

        vec4 mvPosition = modelViewMatrix * vec4(worldDir * 210.0, 1.0);
        gl_Position = projectionMatrix * mvPosition;

        float sizeBoost = mix(1.0, clamp(pow(doppler, 0.32), 0.65, 2.2), uDoppler * uRelativistic);
        float galacticSoft = aGal > 0.5 ? 1.15 : 1.0;
        gl_PointSize = clamp(aSize * galacticSoft * sizeBoost * uPixelRatio * 1.28, 1.1, 16.5);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vColor;
      varying float vBright;
      varying float vFlare;

      void main() {
        vec2 uv = gl_PointCoord * 2.0 - 1.0;
        float r2 = dot(uv, uv);
        if (r2 > 1.0) discard;

        float core = exp(-r2 * 17.5);
        float halo = exp(-r2 * 4.2) * 0.34;
        // Subtle diffraction cross spikes for brightest stars
        float spike = (exp(-abs(uv.x) * 14.0) * exp(-abs(uv.y) * 2.6) +
                       exp(-abs(uv.y) * 14.0) * exp(-abs(uv.x) * 2.6)) * vFlare * 0.42;

        float intensity = (core + halo + spike) * vBright;
        vec3 col = vColor * intensity * 1.65 + vec3(1.0) * core * vBright * 0.42;
        gl_FragColor = vec4(col, clamp(intensity * 1.15, 0.0, 1.0));
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  })
  const starPoints = new THREE.Points(starGeo, starMat)
  starPoints.frustumCulled = false
  scene.add(starPoints)

  // ── 3. Subtle luminous Milky Way nebula mist wisps (aberration warped!) ────
  const mistCount = 650
  const mistPos = new Float32Array(mistCount * 3)
  const mistSize = new Float32Array(mistCount)
  const mistLum = new Float32Array(mistCount)
  const mistStars = createProceduralStarCatalog(mistCount, 9876543)
  for (let i = 0; i < mistCount; i++) {
    const s = mistStars[i]
    // Keep nebula wisps strictly along the galactic plane for a silky band
    const wisp = s.galactic ? s : mistStars[i % Math.floor(mistCount * 0.34)]
    mistPos[i * 3] = wisp.dx
    mistPos[i * 3 + 1] = wisp.dy
    mistPos[i * 3 + 2] = -wisp.dz
    mistSize[i] = 16 + wisp.size * 18
    mistLum[i] = 0.025 + wisp.luminance * 0.045
  }
  const mistGeo = new THREE.BufferGeometry()
  mistGeo.setAttribute('position', new THREE.BufferAttribute(mistPos, 3))
  mistGeo.setAttribute('aSize', new THREE.BufferAttribute(mistSize, 1))
  mistGeo.setAttribute('aLum', new THREE.BufferAttribute(mistLum, 1))
  const mistMat = new THREE.ShaderMaterial({
    uniforms: {
      uBeta: sharedUniforms.uBeta,
      uRelativistic: sharedUniforms.uRelativistic,
      uDoppler: sharedUniforms.uDoppler,
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
    },
    vertexShader: /* glsl */ `
      ${GLSL_PLANCK_AND_RELATIVITY}
      attribute float aSize;
      attribute float aLum;
      uniform float uBeta;
      uniform float uRelativistic;
      uniform float uDoppler;
      uniform float uPixelRatio;
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        vec3 dirRest = normalize(position);
        float cosRest = -dirRest.z;
        float b = clamp(uBeta * uRelativistic, 0.0, 0.996);
        float g = safeGamma(b);
        float cosObs = (cosRest + b) / (1.0 + b * cosRest);
        float sinRest = sqrt(max(0.0, 1.0 - cosRest * cosRest));
        float sinObs = sqrt(max(0.0, 1.0 - cosObs * cosObs));
        vec2 xyUnit = sinRest > 1e-5 ? dirRest.xy / sinRest : vec2(1.0, 0.0);
        vec3 dirObs = vec3(xyUnit * sinObs, -cosObs);
        vec3 worldDir = normalize(mix(dirRest, dirObs, uRelativistic));

        float doppler = g * (1.0 + b * cosRest);
        float tempK = 7800.0 * mix(1.0, doppler, uDoppler * uRelativistic);
        vColor = blackbodyColor(tempK, uDoppler * uRelativistic * 0.65);
        vAlpha = aLum * mix(1.0, clamp(pow(doppler, 0.72), 0.25, 2.2), uDoppler * uRelativistic);

        vec4 mvPosition = modelViewMatrix * vec4(worldDir * 225.0, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        gl_PointSize = clamp(aSize * uPixelRatio * 1.4, 8.0, 74.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        vec2 uv = gl_PointCoord * 2.0 - 1.0;
        float r2 = dot(uv, uv);
        if (r2 > 1.0) discard;
        float soft = pow(1.0 - r2, 2.2);
        gl_FragColor = vec4(vColor * soft, soft * vAlpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  })
  const mistPoints = new THREE.Points(mistGeo, mistMat)
  mistPoints.frustumCulled = false
  scene.add(mistPoints)

  // ── 4. Architectural Relativistic Gate Corridor (subdivided Terrell shader) ─
  const CORRIDOR_SPACING = 22
  const GATE_COUNT = 14
  const CORRIDOR_SPAN = CORRIDOR_SPACING * GATE_COUNT

  const gateGeo = new THREE.TorusGeometry(9.6, 0.095, 10, 96)
  const gateOuterGeo = new THREE.TorusGeometry(10.15, 0.032, 8, 96)

  const gateMaterials: Array<THREE.ShaderMaterial> = []
  const gateMeshes: Array<{ mesh: THREE.Mesh; baseZ: number; mat: THREE.ShaderMaterial }> = []
  const gateOuterMeshes: Array<{ mesh: THREE.Mesh; baseZ: number; mat: THREE.ShaderMaterial }> = []

  for (let i = 0; i < GATE_COUNT; i++) {
    const baseZ = -i * CORRIDOR_SPACING + 22
    const innerMat = buildRelativisticCorridorMaterial(
      new THREE.Color('#c8e1ff'),
      0.46,
      sharedUniforms,
    )
    const outerMat = buildRelativisticCorridorMaterial(
      new THREE.Color('#ffd166'),
      0.32,
      sharedUniforms,
    )
    const innerMesh = new THREE.Mesh(gateGeo, innerMat)
    innerMesh.frustumCulled = false
    scene.add(innerMesh)
    gateMaterials.push(innerMat)
    gateMeshes.push({ mesh: innerMesh, baseZ, mat: innerMat })

    const outerMesh = new THREE.Mesh(gateOuterGeo, outerMat)
    outerMesh.frustumCulled = false
    scene.add(outerMesh)
    gateMaterials.push(outerMat)
    gateOuterMeshes.push({ mesh: outerMesh, baseZ, mat: outerMat })
  }

  // Heavily subdivided longitudinal rails curving vividly under retarded-time delay
  const railPts: Array<THREE.Vector3> = []
  const railSegments = 160
  for (let i = 0; i <= railSegments; i++) {
    const z = 45 - (i / railSegments) * 280
    railPts.push(new THREE.Vector3(0, 0, z))
  }
  const railOffsets = [
    new THREE.Vector3(-9.5, -2.8, 0),
    new THREE.Vector3(9.5, -2.8, 0),
    new THREE.Vector3(-9.5, 2.8, 0),
    new THREE.Vector3(9.5, 2.8, 0),
  ]
  const railGeo = new THREE.BufferGeometry().setFromPoints(railPts)
  const railMat = buildRelativisticCorridorMaterial(
    new THREE.Color('#7cd7ff'),
    0.26,
    sharedUniforms,
  )
  const railLines: Array<THREE.Line> = []
  for (const offset of railOffsets) {
    const line = new THREE.Line(railGeo, railMat)
    line.position.copy(offset)
    line.frustumCulled = false
    scene.add(line)
    railLines.push(line)
  }

  // ── 5. Subdivided Terrell-Penrose Metallic Reference Cubes ─────────────────
  const texSide = createCubeFaceCanvasTexture('side')
  const texRear = createCubeFaceCanvasTexture('rear')
  const texFront = createCubeFaceCanvasTexture('front')

  const cubeGeo = new THREE.BoxGeometry(2.35, 2.35, 2.35, 16, 16, 16)

  // Material array order for Three.js BoxGeometry: +X, -X, +Y, -Y, +Z (front/leading), -Z (rear/trailing)
  type CubeRig = {
    mesh: THREE.Mesh
    materials: Array<THREE.ShaderMaterial>
    baseX: number
    baseY: number
    baseZ: number
    isHero?: boolean
  }

  const makeCubeRig = (baseX: number, baseY: number, baseZ: number, isHero = false): CubeRig => {
    const mats = [
      buildRelativisticCubeMaterial(texSide, 0, sharedUniforms), // +X
      buildRelativisticCubeMaterial(texSide, 0, sharedUniforms), // -X
      buildRelativisticCubeMaterial(texSide, 0, sharedUniforms), // +Y
      buildRelativisticCubeMaterial(texSide, 0, sharedUniforms), // -Y
      buildRelativisticCubeMaterial(texFront, 2, sharedUniforms), // +Z (leading face)
      buildRelativisticCubeMaterial(texRear, 1, sharedUniforms), // -Z (TRAILING face — revealed by Terrell!)
    ]
    const mesh = new THREE.Mesh(cubeGeo, mats)
    mesh.frustumCulled = false
    scene.add(mesh)
    return { mesh, materials: mats, baseX, baseY, baseZ, isHero }
  }

  const cubes: Array<CubeRig> = []
  // Corridor reference cubes flanking left & right so rotation is always unmistakable
  const cubeSlots: Array<[number, number, number]> = [
    [-5.4, -0.95, -16],
    [5.4, 0.75, -26],
    [-5.6, 1.25, -48],
    [5.3, -1.15, -62],
    [-5.4, -0.75, -86],
    [5.5, 1.1, -98],
    [-5.4, 0.95, -124],
    [5.3, -0.95, -142],
  ]
  for (const [cx, cy, cz] of cubeSlots) {
    cubes.push(makeCubeRig(cx, cy, cz, false))
  }
  // Dedicated Hero Inspection Cube hovering cleanly to starboard in Cube Close-Up preset
  const heroCube = makeCubeRig(4.65, 0.0, 5.4, true)
  cubes.push(heroCube)

  // ── 6. Hairline 3D Aberration Cone Reticle (θ' = acos(β) for 90° abeam) ───
  const coneCirclePts: Array<THREE.Vector3> = []
  const circleSegs = 96
  for (let i = 0; i <= circleSegs; i++) {
    const a = (i / circleSegs) * Math.PI * 2
    coneCirclePts.push(new THREE.Vector3(Math.cos(a), Math.sin(a), 0))
  }
  const coneGeo = new THREE.BufferGeometry().setFromPoints(coneCirclePts)
  const coneMat = new THREE.LineBasicMaterial({
    color: 0xffd166,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
  })
  const coneRing = new THREE.Line(coneGeo, coneMat)
  coneRing.position.set(0, 0, -18)
  coneRing.frustumCulled = false
  scene.add(coneRing)

  // ── 7. Pointer drag look-around ────────────────────────────────────────────
  let dragging = false
  let lastX = 0
  let lastY = 0

  const onPointerDown = (e: PointerEvent) => {
    dragging = true
    lastX = e.clientX
    lastY = e.clientY
    canvas.setPointerCapture?.(e.pointerId)
  }

  const onPointerMove = (e: PointerEvent) => {
    if (!dragging) return
    const dx = e.clientX - lastX
    const dy = e.clientY - lastY
    lastX = e.clientX
    lastY = e.clientY
    targetYaw = clamp(targetYaw - dx * 0.0046, -Math.PI, Math.PI)
    targetPitch = clamp(targetPitch - dy * 0.0038, -1.25, 1.25)
    onLookChange?.(targetYaw, targetPitch)
  }

  const onPointerUp = (e: PointerEvent) => {
    dragging = false
    try {
      canvas.releasePointerCapture?.(e.pointerId)
    } catch {
      // ignore if already released
    }
  }

  canvas.addEventListener('pointerdown', onPointerDown)
  window.addEventListener('pointermove', onPointerMove)
  window.addEventListener('pointerup', onPointerUp)
  window.addEventListener('pointercancel', onPointerUp)

  const applyCameraPreset = (preset: FlightCameraPreset) => {
    if (preset === 'cube') {
      // Look sharply starboard at the hero inspection cube to watch its amber rear face swing open!
      targetYaw = -1.34
      targetPitch = 0.0
    } else if (preset === 'aft') {
      targetYaw = Math.PI
      targetPitch = 0
    } else {
      targetYaw = 0
      targetPitch = 0
    }
    onLookChange?.(targetYaw, targetPitch)
  }

  const resize = () => {
    const parent = canvas.parentElement
    const width = Math.max(1, parent?.clientWidth ?? window.innerWidth)
    const height = Math.max(1, parent?.clientHeight ?? window.innerHeight)
    const pr = Math.min(window.devicePixelRatio || 1, 2)
    renderer.setPixelRatio(pr)
    renderer.setSize(width, height, false)
    camera.aspect = width / height
    camera.updateProjectionMatrix()
    starMat.uniforms.uPixelRatio.value = pr
    mistMat.uniforms.uPixelRatio.value = pr
  }

  const renderFrame = (dt: number) => {
    const smooth = 1 - Math.exp(-dt * 6.5)
    smoothedBeta += (clampBeta(state.beta, 0.996) - smoothedBeta) * smooth
    smoothedRel += ((state.relativistic ? 1 : 0) - smoothedRel) * smooth
    smoothedDoppler += ((state.doppler ? 1 : 0) - smoothedDoppler) * smooth

    const lookSmooth = 1 - Math.exp(-dt * 8.5)
    yaw += (targetYaw - yaw) * lookSmooth
    pitch += (targetPitch - pitch) * lookSmooth

    sharedUniforms.uBeta.value = smoothedBeta
    sharedUniforms.uRelativistic.value = smoothedRel
    sharedUniforms.uDoppler.value = smoothedDoppler
    sharedUniforms.uTime.value = simTime

    if (!state.paused && !state.reducedMotion) {
      // Smoothly scale visual flight speed so low β feels calm and 0.99c feels exhilarating
      const visualSpeed = 2.0 + smoothedBeta * 34.0
      travelZ += visualSpeed * dt
      simTime += dt
    }

    // Update looping gate rings along Z
    for (let i = 0; i < GATE_COUNT; i++) {
      let z = ((gateMeshes[i].baseZ + travelZ) % CORRIDOR_SPAN)
      if (z > 32) z -= CORRIDOR_SPAN
      if (z < -CORRIDOR_SPAN + 32) z += CORRIDOR_SPAN
      gateMeshes[i].mat.uniforms.uZOffset.value = z
      gateOuterMeshes[i].mat.uniforms.uZOffset.value = z
    }

    // Update corridor cubes + hero inspection cube
    const cubeSpan = 164
    for (const c of cubes) {
      let z = c.baseZ
      if (c.isHero) {
        // Keep Hero Cube poised steadily in Terrell sweet spot during inspection (gently alive)
        const bob = state.reducedMotion ? 0 : Math.sin(simTime * 1.1) * 0.14
        const visibleMix = state.cameraPreset === 'cube' ? 1 : 0
        const abeamZ = state.relativistic ? 5.6 : 0.0
        const heroZ = visibleMix > 0.5 ? abeamZ : -14.0
        for (const m of c.materials) {
          m.uniforms.uOffset.value.set(c.baseX, c.baseY + bob, heroZ)
        }
        c.mesh.visible = state.cameraPreset === 'cube'
      } else {
        c.mesh.visible = state.cameraPreset !== 'cube'
        z = ((c.baseZ + travelZ) % cubeSpan)
        if (z > 12) z -= cubeSpan
        if (z < -cubeSpan + 24) z += cubeSpan
        // Freeze corridor gently right when inspecting hero cube so user can compare cleanly
        for (const m of c.materials) {
          m.uniforms.uOffset.value.set(c.baseX, c.baseY, z)
        }
      }
    }

    // Update 90° abeam aberration cone ring radius at distance 18 along -Z
    const effBeta = smoothedBeta * smoothedRel
    const thetaAbeam = abeamAberrationAngleRad(effBeta)
    const ringRadius = Math.tan(Math.min(thetaAbeam, 1.48)) * 18
    coneRing.visible = smoothedRel > 0.05 && smoothedBeta > 0.05 && thetaAbeam < 1.48
    coneRing.scale.set(ringRadius, ringRadius, 1)
    coneMat.opacity = clamp(0.16 + 0.28 * effBeta, 0, 0.42)

    // Subtle cockpit FOV widening at extreme Lorentz boost
    const targetFov = 62 + smoothedBeta * smoothedRel * 8
    if (Math.abs(camera.fov - targetFov) > 0.05) {
      camera.fov += (targetFov - camera.fov) * smooth
      camera.updateProjectionMatrix()
    }

    camera.position.set(0, 0, 0)
    camera.rotation.set(pitch, yaw, 0)
    renderer.render(scene, camera)
  }

  let lastTime = performance.now()
  const animate = (now: number) => {
    if (disposed) return
    const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000))
    lastTime = now
    renderFrame(dt)
    rafId = requestAnimationFrame(animate)
  }

  // Initial layout & immediate crisp hero frame
  resize()
  if (state.cameraPreset !== 'cockpit') applyCameraPreset(state.cameraPreset)
  renderFrame(0.016)
  rafId = requestAnimationFrame(animate)

  return {
    updateState(next: FlightRenderState) {
      const presetChanged = next.cameraPreset !== state.cameraPreset
      Object.assign(state, next)
      if (presetChanged) applyCameraPreset(next.cameraPreset)
    },
    resetView() {
      targetYaw = 0
      targetPitch = 0
      onLookChange?.(0, 0)
    },
    getLookAngles() {
      return { yaw, pitch }
    },
    captureDataUrl() {
      try {
        renderFrame(0.001)
        return canvas.toDataURL('image/jpeg', 0.86)
      } catch {
        return null
      }
    },
    resize,
    dispose() {
      disposed = true
      cancelAnimationFrame(rafId)
      canvas.removeEventListener('pointerdown', onPointerDown)
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerup', onPointerUp)
      window.removeEventListener('pointercancel', onPointerUp)

      skyGeo.dispose()
      skyMat.dispose()
      starGeo.dispose()
      starMat.dispose()
      mistGeo.dispose()
      mistMat.dispose()
      gateGeo.dispose()
      gateOuterGeo.dispose()
      for (const m of gateMaterials) m.dispose()
      railGeo.dispose()
      railMat.dispose()
      cubeGeo.dispose()
      for (const c of cubes) for (const m of c.materials) m.dispose()
      texSide.dispose()
      texRear.dispose()
      texFront.dispose()
      coneGeo.dispose()
      coneMat.dispose()
      renderer.dispose()
    },
  }
}
