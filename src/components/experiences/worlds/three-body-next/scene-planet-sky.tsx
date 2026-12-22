import { useEffect, useMemo, useRef, type ComponentRef, type MutableRefObject } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import * as THREE from 'three'

import {
  TRIPLE_SUN_SPECS,
  stepPlanetSkySim,
  type PlanetSkySim,
  type ThermalBand,
} from './three-body-extra'

export type PlanetSkyHudSample = {
  t: number
  tempK: number
  tempEqK: number
  totalFluxWm2: number
  band: ThermalBand
  suns: Array<{ elevation: number; distanceAu: number; fluxWm2: number }>
  tempHistory: Array<{ t: number; tempK: number }>
  relErr: number
}

export type PlanetSkyLoopState = {
  playing: boolean
  speed: number
  sim: PlanetSkySim
  hudAt: number
}

const SKY_VERT = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    vec4 wp = modelMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`

const SKY_FRAG = /* glsl */ `
  uniform vec3 uSun0;
  uniform vec3 uSun1;
  uniform vec3 uSun2;
  uniform vec3 uCol0;
  uniform vec3 uCol1;
  uniform vec3 uCol2;
  uniform float uLum0;
  uniform float uLum1;
  uniform float uLum2;
  uniform float uRad0;
  uniform float uRad1;
  uniform float uRad2;
  uniform float uTime;
  varying vec3 vDir;

  float hash(vec3 p) {
    p = fract(p * 0.3183099 + 0.1);
    p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
  }

  vec3 sunContrib(vec3 d, vec3 sunDir, vec3 sunCol, float lum, float rad) {
    float elev = sunDir.y;
    float day = smoothstep(-0.22, 0.24, elev);
    float twilight = exp(-pow((elev - 0.02) * 5.0, 2.0));
    float cosTheta = max(dot(d, sunDir), 0.0);
    float mie = pow(cosTheta, 28.0) * 0.14 + pow(cosTheta, 160.0) * 0.32;
    float horizon = pow(1.0 - max(d.y, 0.0), 3.1);

    // Rayleigh blue-indigo sky + warm Mie sunset band
    vec3 rayleigh = mix(vec3(0.05, 0.13, 0.36), sunCol, 0.18) * (0.28 + 0.42 * day);
    vec3 scatter = (rayleigh * (0.22 + 0.48 * max(d.y, 0.0)) + sunCol * horizon * (0.08 + 0.24 * twilight)) * min(lum, 0.9) * (0.22 + 0.36 * day);
    vec3 aura = sunCol * mie * min(lum, 0.85) * smoothstep(-0.14, 0.06, elev);

    // Crisp solar disc + tight limb glow
    float ang = acos(clamp(dot(d, sunDir), -1.0, 1.0));
    float disc = smoothstep(rad * 1.18, rad * 0.56, ang);
    float corona = exp(-ang / (rad * 2.2)) * 0.58 + exp(-ang / (rad * 5.2)) * 0.18;
    float above = smoothstep(-0.08, 0.01, d.y);
    vec3 sunLight = (mix(sunCol, vec3(1.0, 0.99, 0.96), 0.42) * disc * 3.1 + sunCol * corona * 0.9) * above;

    return scatter + aura + sunLight;
  }

  void main() {
    vec3 d = normalize(vDir);
    vec3 col = mix(vec3(0.09, 0.075, 0.19), vec3(0.008, 0.025, 0.095), smoothstep(0.0, 0.52, max(d.y, 0.0)));

    col += sunContrib(d, normalize(uSun0), uCol0, uLum0, uRad0);
    col += sunContrib(d, normalize(uSun1), uCol1, uLum1, uRad1);
    col += sunContrib(d, normalize(uSun2), uCol2, uLum2, uRad2);

    // Background stars fade in naturally during twilight / dim sky
    float brightness = dot(col, vec3(0.299, 0.587, 0.114));
    float starVis = smoothstep(0.52, 0.08, brightness) * smoothstep(-0.02, 0.25, d.y);
    vec3 p = d * 118.0;
    vec3 cell = floor(p);
    vec3 f = fract(p) - 0.5;
    float h = hash(cell);
    if (h > 0.968) {
      float starDist = length(f);
      float dotMask = smoothstep(0.16, 0.02, starDist);
      float tw = 0.75 + 0.25 * sin(uTime * 1.7 + h * 90.0);
      vec3 sCol = mix(vec3(0.82, 0.9, 1.0), vec3(1.0, 0.92, 0.78), fract(h * 17.3));
      col += sCol * dotMask * starVis * tw * (0.45 + 0.75 * fract(h * 31.7));
    }

    // Subtle tone-compression so bright overlapping suns feel HDR instead of flat clip
    col = col / (1.0 + col * 0.42);
    // Warm desert dust veil right along horizon
    float haze = exp(-abs(d.y) * 16.0);
    col = mix(col, col * 1.12 + vec3(0.08, 0.045, 0.03), haze * 0.26);
    gl_FragColor = vec4(col, 1.0);
  }
`

const TERRAIN_VERT = /* glsl */ `
  varying vec3 vWorldPos;
  varying vec3 vNormalW;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vNormalW = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`

const TERRAIN_FRAG = /* glsl */ `
  uniform vec3 uSun0;
  uniform vec3 uSun1;
  uniform vec3 uSun2;
  uniform vec3 uCol0;
  uniform vec3 uCol1;
  uniform vec3 uCol2;
  uniform float uLum0;
  uniform float uLum1;
  uniform float uLum2;
  varying vec3 vWorldPos;
  varying vec3 vNormalW;

  vec3 shadeFromSun(vec3 n, vec3 v, vec3 sunDir, vec3 sunCol, float lum, vec3 albedo) {
    float vis = smoothstep(-0.08, 0.08, sunDir.y);
    float ndl = max(dot(n, sunDir), 0.0);
    vec3 h = normalize(sunDir + v);
    float spec = pow(max(dot(n, h), 0.0), 34.0) * 0.28;
    float rim = pow(1.0 - max(dot(n, v), 0.0), 3.0) * max(dot(-v, sunDir), 0.0) * 0.25;
    return (albedo * ndl * 1.15 + spec + rim) * sunCol * lum * vis;
  }

  void main() {
    // Micro-relief basalt rock bump derived procedurally from world XZ
    float rx = vWorldPos.x * 1.15;
    float rz = vWorldPos.z * 1.15;
    float bx = cos(rx * 2.1 + sin(rz * 1.7)) * 0.12 + cos(rx * 5.3 - rz * 4.1) * 0.05;
    float bz = sin(rz * 2.3 + cos(rx * 1.9)) * 0.12 + sin(rz * 4.9 + rx * 3.7) * 0.05;
    vec3 n = normalize(vNormalW + vec3(bx, 0.0, bz));
    vec3 v = normalize(cameraPosition - vWorldPos);
    float dist = length(vWorldPos.xz);

    // Basalt-ochre rocky stratification
    float strata = 0.5 + 0.5 * sin(vWorldPos.y * 5.2 + sin(vWorldPos.x * 0.25) * 1.8);
    float slope = clamp(n.y, 0.0, 1.0);
    float grit = 0.88 + 0.24 * sin(vWorldPos.x * 3.7 + vWorldPos.z * 2.9) * cos(vWorldPos.z * 4.3 - vWorldPos.x * 2.1);
    vec3 sand = vec3(0.42, 0.26, 0.18) * grit;
    vec3 rock = vec3(0.18, 0.13, 0.12) * grit;
    vec3 albedo = mix(rock, sand, smoothstep(0.55, 0.9, slope)) * (0.85 + 0.28 * strata);

    vec3 light = albedo * vec3(0.24, 0.22, 0.30);
    light += shadeFromSun(n, v, normalize(uSun0), uCol0, uLum0, albedo);
    light += shadeFromSun(n, v, normalize(uSun1), uCol1, uLum1, albedo);
    light += shadeFromSun(n, v, normalize(uSun2), uCol2, uLum2, albedo);

    // Aerial perspective haze matching sky horizon
    float fog = 1.0 - exp(-dist * 0.024);
    vec3 hazeCol = (uCol0 * max(uSun0.y + 0.15, 0.0) * uLum0
      + uCol1 * max(uSun1.y + 0.15, 0.0) * uLum1
      + uCol2 * max(uSun2.y + 0.15, 0.0) * uLum2) * 0.18 + vec3(0.025, 0.032, 0.058);
    vec3 col = mix(light, hazeCol, clamp(fog, 0.0, 0.88));
    col = col / (1.0 + col * 0.35);
    gl_FragColor = vec4(col, 1.0);
  }
`

function terrainHeight(x: number, z: number): number {
  const r = Math.hypot(x, z)
  const basin = Math.max(0, r - 6.5) * 0.035
  const ridge1 = Math.abs(Math.sin(x * 0.075 + Math.cos(z * 0.05) * 1.4))
  const ridge2 = Math.sin(x * 0.18 - z * 0.14) * 0.5 + 0.5
  const fine = Math.sin(x * 0.52 + z * 0.41) * Math.cos(z * 0.37 - x * 0.22)
  const distantRing = Math.exp(-Math.pow((r - 58) / 26, 2.0)) * (3.4 * ridge1 + 1.8 * ridge2)
  const sideButtes = Math.exp(-Math.pow((Math.abs(x) - 24) / 14, 2.0)) * Math.max(0, -z / 30) * 3.8
  // Keep camera basin open right in front (-Z) so all 3 suns stay unobstructed above horizon
  const centerCorridor = 1.0 - 0.65 * Math.exp(-Math.pow(x / 18, 2.0)) * (z < 0 ? 1 : 0.2)
  return (basin + (distantRing + sideButtes) * centerCorridor + fine * 0.25) - 1.85
}

export function PlanetSkyScene({
  loop,
  reducedMotion,
  onHud,
  onInteract,
}: {
  loop: MutableRefObject<PlanetSkyLoopState>
  reducedMotion: boolean
  onHud: (sample: PlanetSkyHudSample) => void
  onInteract: () => void
}) {
  const controlsRef = useRef<ComponentRef<typeof OrbitControls>>(null)
  const { camera } = useThree()

  const assets = useMemo(() => {
    const skyGeo = new THREE.SphereGeometry(140, 64, 48)
    const skyMat = new THREE.ShaderMaterial({
      vertexShader: SKY_VERT,
      fragmentShader: SKY_FRAG,
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uSun0: { value: new THREE.Vector3(0, 0.4, -0.9) },
        uSun1: { value: new THREE.Vector3(0.3, 0.25, -0.9) },
        uSun2: { value: new THREE.Vector3(-0.35, 0.18, -0.9) },
        uCol0: { value: new THREE.Color(TRIPLE_SUN_SPECS[0].colorHex) },
        uCol1: { value: new THREE.Color(TRIPLE_SUN_SPECS[1].colorHex) },
        uCol2: { value: new THREE.Color(TRIPLE_SUN_SPECS[2].colorHex) },
        uLum0: { value: 1.0 },
        uLum1: { value: 0.72 },
        uLum2: { value: 0.45 },
        uRad0: { value: 0.056 },
        uRad1: { value: 0.042 },
        uRad2: { value: 0.030 },
        uTime: { value: 0 },
      },
    })
    const sky = new THREE.Mesh(skyGeo, skyMat)

    const terrainGeo = new THREE.PlaneGeometry(210, 210, 148, 148)
    terrainGeo.rotateX(-Math.PI / 2)
    const pos = terrainGeo.getAttribute('position') as THREE.BufferAttribute
    for (let i = 0; i < pos.count; i += 1) {
      const x = pos.getX(i)
      const z = pos.getZ(i)
      pos.setY(i, terrainHeight(x, z))
    }
    terrainGeo.computeVertexNormals()
    const terrainMat = new THREE.ShaderMaterial({
      vertexShader: TERRAIN_VERT,
      fragmentShader: TERRAIN_FRAG,
      uniforms: {
        uSun0: { value: new THREE.Vector3(0, 0.4, -0.9) },
        uSun1: { value: new THREE.Vector3(0.3, 0.25, -0.9) },
        uSun2: { value: new THREE.Vector3(-0.35, 0.18, -0.9) },
        uCol0: { value: new THREE.Color(TRIPLE_SUN_SPECS[0].colorHex) },
        uCol1: { value: new THREE.Color(TRIPLE_SUN_SPECS[1].colorHex) },
        uCol2: { value: new THREE.Color(TRIPLE_SUN_SPECS[2].colorHex) },
        uLum0: { value: 1.0 },
        uLum1: { value: 0.72 },
        uLum2: { value: 0.45 },
      },
    })
    const terrain = new THREE.Mesh(terrainGeo, terrainMat)

    return { sky, skyMat, terrain, terrainMat }
  }, [])

  useEffect(() => {
    camera.position.set(0, 1.85, 9.2)
    const controls = controlsRef.current
    if (controls) {
      controls.target.set(0, 7.6, -30)
      controls.update()
    }
  }, [camera])

  useFrame(({ clock }, delta) => {
    const state = loop.current
    const sim = state.sim
    if (state.playing) {
      const dt = Math.min(delta, 0.05) * 0.65 * state.speed
      stepPlanetSkySim(sim, dt)
    }

    const keys = ['uSun0', 'uSun1', 'uSun2'] as const
    const lumKeys = ['uLum0', 'uLum1', 'uLum2'] as const
    const radKeys = ['uRad0', 'uRad1', 'uRad2'] as const

    for (let i = 0; i < 3; i += 1) {
      const sun = sim.suns[i]
      const spec = TRIPLE_SUN_SPECS[i]
      const [dx, dy, dz] = sun.dir
      assets.skyMat.uniforms[keys[i]].value.set(dx, dy, dz)
      assets.terrainMat.uniforms[keys[i]].value.set(dx, dy, dz)
      const lum = Math.min(1.6, Math.max(0.28, (sun.fluxWm2 / 650) * 0.85))
      assets.skyMat.uniforms[lumKeys[i]].value = lum
      assets.terrainMat.uniforms[lumKeys[i]].value = lum
      // Angular size scales inversely with distance!
      const rad = [0.031, 0.024, 0.017][i] * Math.min(1.25, Math.max(0.85, 1.3 / Math.max(0.7, sun.distanceAu)))
      assets.skyMat.uniforms[radKeys[i]].value = rad
    }
    assets.skyMat.uniforms.uTime.value = reducedMotion ? 0 : clock.elapsedTime

    const now = performance.now()
    if (now - state.hudAt > 160) {
      state.hudAt = now
      onHud({
        t: sim.t,
        tempK: sim.tempK,
        tempEqK: sim.tempEqK,
        totalFluxWm2: sim.totalFluxWm2,
        band: sim.band,
        suns: sim.suns.map((s) => ({
          elevation: s.elevation,
          distanceAu: s.distanceAu,
          fluxWm2: s.fluxWm2,
        })),
        tempHistory: sim.tempHistory.slice(),
        relErr: sim.relErr,
      })
    }
  })

  return (
    <>
      <color attach="background" args={['#040710']} />
      <primitive object={assets.sky} />
      <primitive object={assets.terrain} />
      <OrbitControls
        ref={controlsRef}
        makeDefault
        enableDamping
        dampingFactor={0.05}
        enablePan={false}
        minDistance={2.5}
        maxDistance={18}
        minPolarAngle={0.45}
        maxPolarAngle={1.68}
        onStart={onInteract}
      />
    </>
  )
}
