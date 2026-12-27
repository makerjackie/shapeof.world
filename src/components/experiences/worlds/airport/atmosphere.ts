import * as T from 'three'
import { Batch, group, painted, pi, random, tau, vec } from './craft'
import { clamp, fade, lerp } from './model'
import { skyline } from './skyline'

const direction = vec(.68, .292, .79).normalize()

/** A repeating noise tile for the sky and sea. Only sampled where the
 * background is visible, not an extra pass through the whole framebuffer. */
function noiseMap() {
  const rand = random(213)
  const map = painted(256, 256, (g, w, h) => {
    const img = g.createImageData(w, h)
    for (let i = 0; i < img.data.length; i += 4) {
      img.data[i] = rand() * 256; img.data[i + 1] = rand() * 256
      img.data[i + 2] = rand() * 256; img.data[i + 3] = 255
    }
    g.putImageData(img, 0, 0)
  }, true)
  map.colorSpace = T.NoColorSpace
  map.anisotropy = 1
  return map
}

const skyVertex = `
varying vec3 dir;
void main() {
  dir = position;
  vec4 local = projectionMatrix * vec4(mat3(viewMatrix)*position, 1.);
  gl_Position = local.xyww;
}`
const skyFragment = `
varying vec3 dir;
uniform sampler2D noiseMap;
uniform vec3 sun;
uniform float clock;
uniform float night;
uniform float sea;
float fbm(vec2 p) {
  mat2 m = mat2(1.76, 1.15,-1.15,1.76);
  float a = texture2D(noiseMap,p).r*.50;
  p=m*p; a += texture2D(noiseMap,p).g*.26;
  p=m*p; a += texture2D(noiseMap,p).b*.14;
  p=m*p; a += texture2D(noiseMap,p).r*.07;
  p=m*p; a += texture2D(noiseMap,p).g*.03;
  return a;
}
void main() {
  vec3 d=normalize(dir);
  vec3 sunDir=normalize(vec3(sun.x,sun.y*.476,sun.z));
  float v=max(.0,d.y), s=clamp(dot(d,sunDir),0.,1.);
  float haze=exp(-v*8.3);
  vec3 blue=mix(vec3(.065,.237,.442),vec3(.016,.075,.218),smoothstep(.1,.95,v));
  vec3 horizon=mix(vec3(.628,.775,.88),vec3(1.88,.79,.216),pow(s,4.));
  vec3 color=mix(blue,horizon,haze);
  color += vec3(1.,.583,.235)*(.14*pow(s,4.)+.31*pow(s,26.)+.36*pow(s,100.)+1.95*pow(s,1600.));
  vec2 uv=d.xz / max(.12, v+.098)*.0141 + vec2(.217+clock*.00004, .283);
  float body=fbm(uv*vec2(1.1,1.7));
  float edge=fbm(uv*vec2(1.1,1.7)+sun.xz*.0016);
  float cirrus=fbm(uv*vec2(.55,3.2)+.45);
  float cover=smoothstep(.47,.692,body)*smoothstep(.036,.16,v);
  vec3 cloud=mix(vec3(.205,.315,.408),vec3(1.12,1.03,.871),clamp(1.18-edge+3.*(body-edge),0.,1.));
  cloud *= 1.+.78*pow(s,6.);
  color=mix(color,cloud,cover*.72);
  color+=smoothstep(.56,.77,cirrus)*vec3(.24,.27,.31)*smoothstep(.06,.28,v);
  float angular=length(d-sunDir);
  color+=vec3(16.,11.,7.)*(1.-smoothstep(.0061,.008,angular));
  color+=vec3(1.81,1.04,.62)*exp(-angular*44.);
  color+=vec3(.34,.18,.076)*exp(-abs(d.y-sunDir.y)*330.-angular*4.);
  vec3 twilight=mix(vec3(.012,.029,.091),vec3(.19,.18,.27)+vec3(.35,.13,.05)*pow(s,5.),exp(-v*7.));
  twilight=mix(twilight,vec3(.075,.105,.17),cover*.5);
  color=mix(color,twilight,night);
  if(d.y<-.001 && sea>.1){
    vec2 uvSea=d.xz/max(.001,-d.y)*.022;
    float ripples=fbm(uvSea*vec2(2.,12.)+clock*.0029);
    vec3 reflectD=reflect(d,normalize(vec3(0.,1.,(ripples-.5)*.45)));
    float sparkle=pow(max(.0,dot(reflectD,sun)),90.);
    vec3 water=mix(vec3(.042,.2,.256),vec3(.33,.49,.50),ripples)*(.94-.77*night);
    color=mix(color,water+vec3(2.9,1.8,.79)*sparkle*(1.-night),smoothstep(.0,.1,-d.y));
  }
  gl_FragColor=vec4(color,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`

/** The specular panorama includes deep hangar shadows and the warm solar
 * strip. It is generated locally, and is only used for surface reflections. */
function panorama() {
  const map = painted(512, 256, (g, w, h) => {
    const grad = g.createLinearGradient(0, 0, 0, h)
    for (const [p, v] of [[0,'#679bdb'],[.36,'#c0dff8'],[.486,'#fff5e7'],[.5,'#606977'],[.525,'#384353'],[.56,'#a4a39e'],[1,'#81786f']] as const)
      grad.addColorStop(p, v)
    g.fillStyle = grad; g.fillRect(0, 0, w, h)
    const rand = random(44)
    for (let i = 0; i < w; i += 4) {
      const height = rand() ** 3 * 13
      g.fillStyle = rand() > .64 ? '#f1d4a8' : '#444950'
      g.fillRect(i, 126 - height, 4, height + 5)
    }
    g.fillStyle = '#ffffff'
    g.fillRect(168, 69, 36, 46); g.fillRect(34, 63, 65, 11)
  })
  map.mapping = T.EquirectangularReflectionMapping
  return map
}

/** Distant scenery has no individual draw calls or shadow maps per building. */
function coast(root: T.Scene) {
  const rand = random(3328)
  const city = group(root), blocks = new Batch()
  // Low coastal ridges, with gaps revealing the open water.
  for (let ridge = 0; ridge < 3; ridge++) {
    const phase = rand() * tau
    const at = (i: number, r: number): [number, number, number] => {
      const theta = i * tau / 720
      const radius = 2200 + 600 * ridge + Math.sin(theta * 4) * 260 + r * 620
      // Each headland must meet the water before its last segment ends.
      // A fixed angular cut leaves a vertical cliff visible from the tug.
      const opening = fade(Math.cos(theta), -.79 - .02 * ridge, -.6)
      const h = 114 + 66 * ridge + 57 * Math.sin(5 * theta + phase)
        + 42 * Math.sin(11 * theta - phase) + 26 * Math.cos(34 * theta + phase)
        + 16 * Math.sin(87 * theta) + 4 * Math.cos(157 * theta - phase)
      return [Math.cos(theta) * radius, r ? Math.max(5, h) * opening - 1 : -8, Math.sin(theta) * radius]
    }
    for (let i = 0; i < 720; i++) {
      const here = at(i, 1), next = at(i + 1, 1)
      if (here[1] <= -1 && next[1] <= -1) continue
      const shade = new T.Color(['#4c6b74', '#556c80', '#778998'][ridge])
      shade.multiplyScalar(.92 + rand() * .08)
      blocks.quad(here, at(i, 0), at(i + 1, 0), next, shade, 'matte')
    }
  }
  for (let i = 0; i < 30; i++) {
    const x = -850 - rand() * 2400, z = (rand() - .5) * 5200, scale = .4 + rand()
    blocks.box(x, -1, z, 18 * scale, 8 * scale, 118 * scale, '#415363')
    blocks.box(x, 6, z + 35 * scale, 14 * scale, 14, 16, '#d6d2c7')
    for (let j = -4; j < 2; j++)
      blocks.box(x, 3.6, z + j * 10, 14 * scale, 8 * rand() + 1, 9, j % 2 ? '#976353' : '#637a8b')
  }
  blocks.finish(city, false, true)
}

export function atmosphere(scene: T.Scene, renderer: T.WebGLRenderer, compact: boolean) {
  const sky = new T.Mesh(new T.SphereGeometry(10, 30, 16), new T.ShaderMaterial({
    uniforms: { noiseMap: { value: noiseMap() }, sun: { value: direction }, night: { value: 0 }, clock: { value: 0 }, sea: { value: 1 } },
    vertexShader: skyVertex, fragmentShader: skyFragment, side: T.BackSide,
    depthWrite: false, fog: false,
  }))
  sky.frustumCulled = false
  sky.renderOrder = 20
  scene.add(sky)
  const fog = new T.FogExp2(0xe1e6e6, .00069)
  scene.fog = fog
  const env = panorama()
  scene.environment = env
  const hemi = new T.HemisphereLight(0xfff7ef, 0x8a8889, 1.55)
  const key = new T.DirectionalLight(0xffe0ad, 3.45)
  key.castShadow = true
  key.shadow.mapSize.setScalar(compact ? 1024 : 2048)
  key.shadow.camera.near = .6; key.shadow.camera.far = 390
  key.shadow.bias = -.00015; key.shadow.normalBias = .015
  key.shadow.radius = 2
  const bounce = new T.DirectionalLight(0xa7d2ff, .47)
  bounce.position.set(-.8, .5, -.4)
  scene.add(hemi, key, key.target, bounce)
  const day = new T.Color('#ffce8a'), dusk = new T.Color('#9cb9f7')
  const haze = new T.Color('#d7d6cd'), mist = new T.Color('#495471')
  const noon = new T.Color('#b9d4f7'), blue = new T.Color('#879dda')
  const spot = vec()
  let dim = -1
  coast(scene)
  const city = skyline(scene)
  return {
    update(t: number, night: number, center: T.Vector3, radius: number, inside: boolean) {
      const shader = sky.material.uniforms
      shader.clock.value = t; shader.night.value = night
      spot.copy(center)
      spot.y = clamp(spot.y, 0, 9)
      key.position.copy(spot).addScaledVector(direction, 188)
      key.target.position.copy(spot)
      if (key.shadow.camera.right !== radius) {
        const cam = key.shadow.camera
        cam.left = cam.bottom = -radius; cam.right = cam.top = radius
        cam.updateProjectionMatrix()
        key.shadow.normalBias = clamp(radius / 2400, .004, .055)
      }
      const lux = inside ? 1.12 : 1
      if (dim !== night) {
        dim = night
        city(night)
        scene.environmentIntensity = lerp(.39, .14, night)
        key.color.lerpColors(day, dusk, night)
        key.intensity = lerp(4.5, .92, night)
        hemi.color.lerpColors(noon, blue, night)
        bounce.intensity = lerp(.32, .29, night)
        fog.color.lerpColors(haze, mist, night)
        fog.density = lerp(.0007, .00086, night)
      }
      hemi.intensity = lerp(1.13, .76, night) * lux
      renderer.toneMappingExposure = lerp(1.01, 1.15, night) * lux
    },
    destroy() { env.dispose() },
  }
}
