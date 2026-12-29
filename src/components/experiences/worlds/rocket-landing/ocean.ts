/**
 * The sea around the droneship.
 *
 * Waves: a Phillips spectrum (wind speed and direction from SEA in vehicle-spec.ts, scaled to
 * the sea-state-3 significant wave height) evolved with the deep-water dispersion relation and
 * turned into height, slopes and the divergence of the horizontal displacement by an inverse
 * FFT on the GPU every frame (Tessendorf, "Simulating Ocean Water", 2001). Two real fields are
 * packed into each complex transform, so one RGBA texture carries all four.
 *
 * Reflections, glitter and distance fog use the same sky as the camera.
 */

import * as T from 'three'
import { NOISE_GLSL } from './glsl'
import { SEA, DRONESHIP } from './vehicle-spec'
import { AIR, type Atmosphere } from './sky'

const FULLSCREEN = new T.BufferGeometry()
FULLSCREEN.setAttribute('position', new T.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3))

const PASS_VERT = /* glsl */ `
in vec3 position;
void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }
`

const CMUL = /* glsl */ `
vec2 cmul(vec2 a, vec2 b) { return vec2(a.x * b.x - a.y * b.y, a.x * b.y + a.y * b.x); }
`

const SPECTRUM_FRAG = /* glsl */ `
precision highp float;
uniform sampler2D h0Tex;
uniform float uTime;
uniform float uN;
uniform float uL;
out vec4 outColor;
${CMUL}
void main() {
  vec2 coord = floor(gl_FragCoord.xy);
  vec2 n = vec2(coord.x < uN * 0.5 ? coord.x : coord.x - uN, coord.y < uN * 0.5 ? coord.y : coord.y - uN);
  vec2 k = 6.283185307 * n / uL;
  float kl = max(length(k), 1e-6);
  vec4 h0 = texelFetch(h0Tex, ivec2(coord), 0);
  float w = sqrt(9.81 * kl);
  float c = cos(w * uTime);
  float s = sin(w * uTime);
  vec2 hk = cmul(h0.xy, vec2(c, s)) + cmul(h0.zw, vec2(c, -s));
  vec2 ikx = vec2(-k.x * hk.y, k.x * hk.x);
  vec2 ikz = vec2(-k.y * hk.y, k.y * hk.x);
  vec2 dv = kl * hk;
  // Two real fields per complex transform: A + iB.
  vec2 c1 = hk + vec2(-ikx.y, ikx.x);
  vec2 c2 = ikz + vec2(-dv.y, dv.x);
  if (n.x == 0.0 && n.y == 0.0) { c1 = vec2(0.0); c2 = vec2(0.0); }
  outColor = vec4(c1, c2);
}
`

const BUTTERFLY_FRAG = /* glsl */ `
precision highp float;
uniform sampler2D uInput;
uniform float uN;
uniform float uSub;
out vec4 outColor;
${CMUL}
void main() {
  #ifdef HORIZONTAL
  float index = floor(gl_FragCoord.x);
  #else
  float index = floor(gl_FragCoord.y);
  #endif
  float halfSub = uSub * 0.5;
  float evenIndex = floor(index / uSub) * halfSub + mod(index, halfSub);
  #ifdef HORIZONTAL
  vec4 even = texelFetch(uInput, ivec2(int(evenIndex), int(gl_FragCoord.y)), 0);
  vec4 odd = texelFetch(uInput, ivec2(int(evenIndex + uN * 0.5), int(gl_FragCoord.y)), 0);
  #else
  vec4 even = texelFetch(uInput, ivec2(int(gl_FragCoord.x), int(evenIndex)), 0);
  vec4 odd = texelFetch(uInput, ivec2(int(gl_FragCoord.x), int(evenIndex + uN * 0.5)), 0);
  #endif
  // Inverse transform: positive exponent.
  float arg = 6.283185307 * index / uSub;
  vec2 tw = vec2(cos(arg), sin(arg));
  outColor = vec4(even.xy + cmul(tw, odd.xy), even.zw + cmul(tw, odd.zw));
}
`

const FINAL_FRAG = /* glsl */ `
precision highp float;
uniform sampler2D uInput;
out vec4 outColor;
void main() {
  vec4 r = texelFetch(uInput, ivec2(gl_FragCoord.xy), 0);
  // (dh/dx, dh/dz, h, divergence of the horizontal displacement)
  outColor = vec4(r.y, r.z, r.x, r.w);
}
`

function mulberry32(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Initial spectrum h0(k) and conj(h0(−k)), scaled to the significant wave height. */
export function buildSpectrum(size: number, patch: number) {
  const random = mulberry32(20261219)
  const gauss = () => {
    const u = Math.max(1e-9, random())
    const v = random()
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v)
  }
  const g = 9.81
  const windLength = (SEA.windSpeed * SEA.windSpeed) / g
  const toward = (SEA.windTowardDeg * Math.PI) / 180
  // Ship frame: X north, Z east. Texture u follows X, v follows Z.
  const wx = Math.cos(toward)
  const wz = Math.sin(toward)
  const small = 0.4 // m, suppress capillary-scale waves
  const h0re = new Float32Array(size * size)
  const h0im = new Float32Array(size * size)
  let variance = 0
  for (let m = 0; m < size; m++) {
    for (let n = 0; n < size; n++) {
      const kx = (2 * Math.PI * (n < size / 2 ? n : n - size)) / patch
      const kz = (2 * Math.PI * (m < size / 2 ? m : m - size)) / patch
      const k = Math.hypot(kx, kz)
      let p = 0
      if (k > 1e-6) {
        const cos = (kx * wx + kz * wz) / k
        p = (Math.exp(-1 / ((k * windLength) ** 2)) / k ** 4) * cos * cos * Math.exp(-((k * small) ** 2))
        if (cos < 0) p *= 0.2
      }
      const amp = Math.sqrt(p / 2)
      const i = m * size + n
      h0re[i] = gauss() * amp
      h0im[i] = gauss() * amp
      variance += 2 * (h0re[i] ** 2 + h0im[i] ** 2)
    }
  }
  const scale = SEA.significantWaveHeight / 4 / Math.sqrt(Math.max(variance, 1e-12))
  const data = new Float32Array(size * size * 4)
  for (let m = 0; m < size; m++) {
    for (let n = 0; n < size; n++) {
      const i = m * size + n
      const j = ((size - m) % size) * size + ((size - n) % size)
      data[i * 4] = h0re[i] * scale
      data[i * 4 + 1] = h0im[i] * scale
      data[i * 4 + 2] = h0re[j] * scale
      data[i * 4 + 3] = -h0im[j] * scale
    }
  }
  return data
}

/** GPU inverse FFT of the evolving spectrum. */
export class OceanWaves {
  readonly size: number
  readonly patch: number
  readonly texture: T.Texture
  private readonly h0: T.DataTexture
  private readonly ping: T.WebGLRenderTarget
  private readonly pong: T.WebGLRenderTarget
  private readonly output: T.WebGLRenderTarget
  private readonly scene = new T.Scene()
  private readonly camera = new T.Camera()
  private readonly quad: T.Mesh
  private readonly spectrum: T.RawShaderMaterial
  private readonly horizontal: T.RawShaderMaterial
  private readonly vertical: T.RawShaderMaterial
  private readonly finalize: T.RawShaderMaterial

  constructor(renderer: T.WebGLRenderer, size = 256, patch = 250) {
    this.size = size
    this.patch = patch
    const floatOk = renderer.extensions.has('EXT_color_buffer_float')
    const type = floatOk ? T.FloatType : T.HalfFloatType
    this.h0 = new T.DataTexture(buildSpectrum(size, patch), size, size, T.RGBAFormat, T.FloatType)
    this.h0.minFilter = T.NearestFilter
    this.h0.magFilter = T.NearestFilter
    this.h0.needsUpdate = true
    const target = () =>
      new T.WebGLRenderTarget(size, size, {
        type,
        format: T.RGBAFormat,
        minFilter: T.NearestFilter,
        magFilter: T.NearestFilter,
        depthBuffer: false,
        generateMipmaps: false,
      })
    this.ping = target()
    this.pong = target()
    this.output = new T.WebGLRenderTarget(size, size, {
      type: T.HalfFloatType,
      format: T.RGBAFormat,
      minFilter: T.LinearMipmapLinearFilter,
      magFilter: T.LinearFilter,
      wrapS: T.RepeatWrapping,
      wrapT: T.RepeatWrapping,
      depthBuffer: false,
      generateMipmaps: true,
      anisotropy: Math.min(8, renderer.capabilities.getMaxAnisotropy()),
    })
    this.texture = this.output.texture
    const raw = (fragmentShader: string, uniforms: Record<string, T.IUniform>, defines: Record<string, string> = {}) =>
      new T.RawShaderMaterial({ glslVersion: T.GLSL3, vertexShader: PASS_VERT, fragmentShader, uniforms, defines, depthTest: false, depthWrite: false })
    this.spectrum = raw(SPECTRUM_FRAG, {
      h0Tex: { value: this.h0 },
      uTime: { value: 0 },
      uN: { value: size },
      uL: { value: patch },
    })
    this.horizontal = raw(BUTTERFLY_FRAG, { uInput: { value: null }, uN: { value: size }, uSub: { value: 2 } }, { HORIZONTAL: '1' })
    this.vertical = raw(BUTTERFLY_FRAG, { uInput: { value: null }, uN: { value: size }, uSub: { value: 2 } })
    this.finalize = raw(FINAL_FRAG, { uInput: { value: null } })
    this.quad = new T.Mesh(FULLSCREEN, this.spectrum)
    this.quad.frustumCulled = false
    this.scene.add(this.quad)
  }

  update(renderer: T.WebGLRenderer, time: number) {
    const previous = renderer.getRenderTarget()
    const autoClear = renderer.autoClear
    renderer.autoClear = false
    let read = this.ping
    let write = this.pong
    this.spectrum.uniforms.uTime.value = time
    this.quad.material = this.spectrum
    renderer.setRenderTarget(read)
    renderer.render(this.scene, this.camera)
    const passes = Math.round(Math.log2(this.size))
    for (const material of [this.horizontal, this.vertical]) {
      this.quad.material = material
      for (let i = 0; i < passes; i++) {
        material.uniforms.uInput.value = read.texture
        material.uniforms.uSub.value = 2 ** (i + 1)
        renderer.setRenderTarget(write)
        renderer.render(this.scene, this.camera)
        const swap = read
        read = write
        write = swap
      }
    }
    this.quad.material = this.finalize
    this.finalize.uniforms.uInput.value = read.texture
    renderer.setRenderTarget(this.output)
    renderer.render(this.scene, this.camera)
    renderer.setRenderTarget(previous)
    renderer.autoClear = autoClear
  }

  dispose() {
    this.h0.dispose()
    this.ping.dispose()
    this.pong.dispose()
    this.output.dispose()
    this.spectrum.dispose()
    this.horizontal.dispose()
    this.vertical.dispose()
    this.finalize.dispose()
  }
}

export function oceanGeometry(rings = 220, segments = 192, growth = 0.045, scale = 10.87) {
  const positions: Array<number> = [0, 0, 0]
  const indices: Array<number> = []
  for (let ring = 1; ring <= rings; ring++) {
    const r = scale * (Math.exp(growth * ring) - 1)
    for (let s = 0; s < segments; s++) {
      const a = ((s + (ring % 2) * 0.5) / segments) * Math.PI * 2
      positions.push(r * Math.cos(a), 0, r * Math.sin(a))
    }
  }
  const at = (ring: number, s: number) => (ring === 0 ? 0 : 1 + (ring - 1) * segments + (((s % segments) + segments) % segments))
  for (let s = 0; s < segments; s++) indices.push(0, at(1, s + 1), at(1, s))
  for (let ring = 1; ring < rings; ring++) {
    for (let s = 0; s < segments; s++) {
      const a = at(ring, s)
      const b = at(ring, s + 1)
      const c = at(ring + 1, s)
      const d = at(ring + 1, s + 1)
      indices.push(a, b, c, b, d, c)
    }
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geometry.setIndex(indices)
  geometry.boundingSphere = new T.Sphere(new T.Vector3(), scale * (Math.exp(growth * rings) - 1))
  return geometry
}

export function buildWater(renderer: T.WebGLRenderer, air: Atmosphere) {
  const waves = new OceanWaves(renderer, 128, 156)
  const geometry = oceanGeometry(133, 160, 0.047, 10)
  const material = new T.ShaderMaterial({
    toneMapped: false,
    uniforms: {
      ...air,
      uVoyage: { value: 0 },
      uSplash: { value: new T.Vector2() },
      mapWave: { value: waves.texture },
      patchSize: { value: waves.patch },
      freeboard: { value: DRONESHIP.freeboard },
    },
    vertexShader: /* glsl */ `
      uniform sampler2D mapWave;
      uniform float uTime, patchSize, freeboard;
      varying vec3 world;
      void main() {
        vec2 xz = position.xz;
        float r = length(xz);
        float lod = log2(max(1.,0.047*(r+10.)*128./patchSize));
        float h = textureLod(mapWave, xz/patchSize, lod).z;
        h += 0.28*sin(dot(xz,vec2(0.007,0.078))-0.878*uTime)
           + 0.17*sin(dot(xz,vec2(0.023,0.05))-0.732*uTime+1.7);
        h = h*(1.0-smoothstep(350.,1400.,r)) - freeboard - r*r/12742000.;
        world = vec3(xz.x,h,xz.y);
        gl_Position = projectionMatrix * viewMatrix * vec4(world,1.);
      }
    `,
    fragmentShader: /* glsl */ `
      ${NOISE_GLSL}
      ${AIR}
      uniform sampler2D mapWave;
      uniform float patchSize;
      varying vec3 world;
      uniform float uVoyage;
      uniform vec2 uSplash;
      void main() {
        vec3 r = world-cameraPosition;
        vec3 rd = normalize(r);
        float d = length(r);
        float az = azimuth(rd);
        vec2 uv = world.xz / patchSize;
        vec4 w = texture2D(mapWave,uv);
        vec2 fine = texture2D(mapWave,uv.yx*6.7+uTime*.033).yx;
        vec2 cap = texture2D(mapWave,uv*21.-uTime*.144).xy;
        vec2 slope = w.xy + fine*.55 + cap*.3;
        slope += vec2(0.005,0.027)*cos(dot(world.xz,vec2(.007,.078))-.878*uTime);
        vec3 normal = normalize(vec3(-slope.x,1.,-slope.y));
        vec3 reflected = reflect(rd,normal);
        float above = rd.y + uDip;
        float row = log(.004+abs(above));
        float turbulence = rlNoise2(vec2(az*90., row*79.)+uTime);
        float fresnel = .03+.97*pow(1.-max(0.,dot(-rd,normal)),5.);
        vec3 reflectedSky = cloudColor(azimuth(reflected),abs(reflected.y));
        vec3 sea = mix(vec3(.047,.126,.185),reflectedSky*vec3(.69,.81,.95),.11+.51*fresnel);
        // At a high look-down angle the facets reflect mostly the blue zenith.
        // Recover contrast from the lee sides of the longer swells.
        float steep = smoothstep(.29,.83,-rd.y);
        sea += steep*(slope.y*.15+.027*w.z+.021*cap.x)*vec3(.86,1.01,1.14);
        sea += steep*(.16+.53*w.z*w.z)*vec3(.019,.042,.066);
        // Sky reflection and a narrow sun path split into wave facets.
        float alpha = mix(.035,.19,smoothstep(105.,3000.,d));
        float spec = max(0.,1.-dot(reflected,uSun));
        vec3 glow = vec3(1.,.67,.32)*(.22*exp(-spec*61.)+1.34*exp(-spec/(alpha*alpha)));
        float hull = max(abs(world.x)-15.,abs(world.z)-45.);
        vec2 local = abs(world.xz)-vec2(15.,39.);
        float wash = length(local*vec2(.93,.75));
        float suds = 1.-smoothstep(1.,11.,wash);
        suds += (1.-smoothstep(0.,3.,hull))*.43;
        float shadow = smoothstep(-1.,3.,max(abs(world.x)-17.,abs(world.z)-46.)+2.*w.z);
        sea *= 1.+uDawn*.097;
        sea += glow * shadow * (1.+uDawn*.31);
        sea *= .39+.61*shadow;
        sea += vec3(.64,.60,.54) * (suds * smoothstep(.35,.8,rlNoise2(world.xz*1.1+w.z*3.))
                                      +.37*smoothstep(.30,.48,-w.w));
        if (uSplash.y > 0.) {
          // Churn on either side of the immersed part, swept into a
          // short wake as the contact line runs down the tank.
          vec2 hit=world.xz-vec2(uSplash.x,0.);
          float streak=rlNoise2(world.xz*vec2(.67,1.13)+w.z+uTime*.83);
          float churn=rlNoise2(world.xz*1.76-uTime*.51);
          float radius=length(vec2(hit.x*mix(.88,.47,step(0.,hit.x)),hit.y));
          float foam=1.-smoothstep(1.6,11.,radius+3.*(streak-.4));
          float froth=smoothstep(.19,.77,.39*streak+.61*churn+.37*w.z);
          sea+=vec3(.747,.846,.854)*uSplash.y*foam*(.27+.84*froth);
        }
        if(uVoyage>.0) {
          float aft=world.z-38.;
          float wake=abs(abs(world.x)-13.-aft*.19+3.4*w.z);
          float flow=exp(-wake*.19)*smoothstep(-4.,9.,aft)*(1.-smoothstep(47.,155.,aft));
          float streaks=rlNoise2(world.xz*vec2(1.1,.52)-vec2(.0,2.7*uTime));
          sea+=vec3(.647,.748,.791)*flow*streaks*uVoyage*.69;
        }
        float alt = min(1.,uDip*26.);
        vec3 distant = deepWater(az,above)*(.71+.46*turbulence);
        distant += vec3(1.,.70,.34)*exp(-abs(az+0.05*(turbulence-.5))*35.)*(.8+1.8*turbulence);
        sea = mix(sea, distant, smoothstep(90.,3500.,d));
        sea = mix(sea, scatter(az), exp(-abs(above)*(33.-alt*18.))*.79);
        gl_FragColor = vec4(develop(min(sea,vec3(1.))),1.);
      }
    `,
  })
  const mesh = new T.Mesh(geometry, material)
  mesh.frustumCulled = false
  mesh.renderOrder = 8
  return {
    mesh,
    update(time: number, cameraHeight: number, wake = 0, pierce = 0, spray = 0) {
      material.uniforms.uVoyage.value = wake
      material.uniforms.uSplash.value.set(pierce, spray)
      mesh.visible = cameraHeight < 1150
      if (mesh.visible) waves.update(renderer, time)
    },
    dispose() {
      material.dispose()
      geometry.dispose()
      waves.dispose()
    },
  }
}
