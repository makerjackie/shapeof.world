import * as T from 'three'
import { texture } from './geometry'
import { clamp } from './model'

/** Original studio and sky reflection map, locally rasterised. The large light cards
 * give the steel, terrazzo and curved scanner covers different specular footprints. */
function softboxes() {
  const map = texture(384, 192, (c, w, h) => {
    const sky = c.createLinearGradient(0, 0, 0, h)
    sky.addColorStop(0, '#b8d6e5')
    sky.addColorStop(.48, '#55728b')
    sky.addColorStop(.5, '#192b3e')
    sky.addColorStop(.72, '#656c6b')
    sky.addColorStop(1, '#2b3642')
    c.fillStyle = sky; c.fillRect(0, 0, w, h)
    for (const [x, y, dx, dy] of [[15, 32, 78, 32], [142, 24, 51, 51], [280, 41, 29, 49], [315, 48, 41, 14]]) {
      c.fillStyle = '#fff4e2'; c.fillRect(x, y, dx, dy)
    }
    for (let i = 0; i < 17; i++) {
      c.fillStyle = i % 3 ? '#89b1bc' : '#e4ede6'; c.fillRect(i * 22, 90, 5, 24)
    }
  })
  map.mapping = T.EquirectangularReflectionMapping
  return map
}

export function setLights(scene: T.Scene) {
  const env = softboxes()
  scene.environment = env
  scene.environmentIntensity = .48
  scene.fog = new T.Fog(0x1b334b, 51, 153)
  const ambient = new T.HemisphereLight(0xebf8ff, 0xc1a997, 1.025)
  const key = new T.DirectionalLight(0xfff1dc, 2.03)
  key.position.set(-5, 8, 4)
  const fill = new T.DirectionalLight(0xb4e1ff, .827)
  fill.position.set(6, 4, 1)
  const rim = new T.DirectionalLight(0x9fe5ff, 1.172)
  rim.position.set(3, 4, -6)
  // Only the current room and mobile objects cast. A slab on the next
  // storey should never mask the room lights by shadowing the floor below.
  key.castShadow = true
  key.shadow.mapSize.set(1024, 1024)
  key.shadow.bias = -.00028
  key.shadow.normalBias = .018
  key.shadow.radius = 2.54
  key.shadow.intensity = .77
  const aim = new T.Vector3()
  const offset = new T.Vector3(-9, 14, 6.3)
  scene.add(ambient, key, key.target, fill, rim)
  function frame(cam: T.PerspectiveCamera, distance: number, all: boolean) {
    cam.getWorldDirection(aim).multiplyScalar(distance).add(cam.position)
    if (all) aim.set(0, 5.86, 1.783)
    key.target.position.copy(aim)
    key.position.copy(aim).add(offset)
    const shadow = key.shadow.camera
    const radius = all ? 24 : clamp(distance * .79, 3.783, 24)
    shadow.left = shadow.bottom = -radius
    shadow.top = shadow.right = radius
    shadow.near = .1; shadow.far = 61
    shadow.updateProjectionMatrix()
    key.shadow.normalBias = all ? .047 : .013
    key.shadow.radius = all ? 1.77 : 3.15
  }
  return { env, frame, key }
}

const vertex = [
  'varying vec2 coord;',
  'void main(){ coord=uv; gl_Position=vec4(position.xy,0.,1.); }',
].join('\n')
const fragment = [
  'uniform sampler2D pic; uniform sampler2D depthBuffer;',
  'uniform vec2 resolution; uniform mat4 inverseLens;',
  'uniform float focus; uniform float contrast; uniform float indoors;',
  'uniform float focalPx; uniform float gallery; varying vec2 coord;',
  'vec3 pointAt(vec2 uv){',
  '  float z=textureLod(depthBuffer,uv,0.).r;',
  '  vec4 p = inverseLens*vec4(uv*2.-1.,z*2.-1.,1.);',
  '  return p.xyz/p.w;',
  '}',
  'float cornerShade(vec3 p, vec3 n){',
  '  float dist=length(p);',
  '  if(dist > 102. || contrast<.01) return 0.;',
  '  float radius=clamp(.020*dist, .115, 1.28);',
  '  vec2 ray=vec2(.765,.643);',
  '  float span=clamp(radius*focalPx/max(.06,-p.z),4.,42.);',
  '  float sum=0.;',
  '  for(int i=0;i<15;++i){',
  '    float k=(float(i)+1.)/15.;',
  '    vec2 off=ray*(1.55+k*k*span)/resolution;',
  '    vec3 d=pointAt(coord+off)-p;',
  '    float len=max(length(d),.0001);',
  '    float h=max(dot(d,n)/len-.079,0.);',
  '    sum+=h*(1.-smoothstep(.07,1.8,len/radius));',
  '    ray=mat2(-.73737,-.67549,.67549,-.73737)*ray;',
  '  }',
  '  return min(.56,sum*.147)*contrast;',
  '}',
  'vec3 defocus(vec3 base, float depth) {',
  '  float ratio = abs(depth-focus)/max(1.,focus);',
  '  float strength=smoothstep(.15,.56,ratio)*(1.-gallery);',
  '  if(strength<.07) return base;',
  '  vec2 dir=vec2(.473,-.881);',
  '  float r = min(resolution.y*.0047, 6.5)*strength;',
  '  vec3 sum=base; float weight=1.;',
  '  for(int i=0;i<11;i++){',
  '    vec2 q=coord+dir*sqrt((float(i)+.5)/11.)*r/resolution;',
  '    vec3 c=textureLod(pic,q,0.).rgb;',
  '    float f=1.+smoothstep(.22,.9,max(max(c.r,c.g),c.b));',
  '    sum+=c*f; weight+=f;',
  '    dir=mat2(-.73737,-.67549,.67549,-.73737)*dir;',
  '  }',
  '  return mix(base,sum/weight,smoothstep(.04,.48,strength));',
  '}',
  'void main(){',
  '  vec3 p=pointAt(coord);',
  '  vec3 n=normalize(cross(dFdx(p), dFdy(p)));',
  '  vec3 base=defocus(texture2D(pic,coord).rgb,-p.z);',
  '  float distanceToFocus=abs(-p.z-focus);',
  '  float perimeter=smoothstep(.34,.8,length(coord-.5));',
  '  float mist=smoothstep(12.,58.,distanceToFocus)*indoors;',
  '  float ao=cornerShade(p,n);',
  '  vec3 c=base*(vec3(1.)-ao*vec3(1.,.94,.87));',
  '  c=mix(c,c*vec3(.31,.424,.52),mist);',
  '  if (gallery<.5 && -p.z>focus+140.) {',
  '    vec3 sky = mix(vec3(.006,.015,.03),vec3(.034,.083,.127),(1.-smoothstep(.18,.99,coord.y)));',
  '    c=mix(sky,vec3(.0042,.012,.022),indoors*.73);',
  '  }',
  '  c*=1.-.227*perimeter;',
  '  c*=mix(vec3(1.022,1.003,.973),vec3(.945,.992,1.035),smoothstep(.13,.86,coord.y)*.571)*(1.-gallery)+gallery;',
  '  c=max(vec3(0.),c);',
  '  gl_FragColor=vec4(c,1.);',
  '  #include <colorspace_fragment>',
  '  gl_FragColor.rgb += (fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))))-.5)/255.;',
  '}',
].join('\n')

/** A single depth-aware finishing pass. No render-to-texture history survives a resize.
 * Each sample is in view space, so a room and a whole building use the same shader. */
export function createDisplay(canvas: HTMLCanvasElement) {
  const renderer = new T.WebGLRenderer({
    canvas, alpha: false, antialias: false, powerPreference: 'high-performance',
    preserveDrawingBuffer: false, stencil: false,
  })
  renderer.info.autoReset = false
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  const surface = new T.WebGLRenderTarget(1, 1, {
    depthTexture: new T.DepthTexture(1, 1, T.UnsignedIntType),
    samples: Math.min(4, renderer.capabilities.maxSamples),
    colorSpace: T.LinearSRGBColorSpace,
  })
  const screen = new T.Scene()
  const lens = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  const shader = new T.ShaderMaterial({
    depthWrite: false, depthTest: false, vertexShader: vertex, fragmentShader: fragment,
    uniforms: {
      pic: { value: surface.texture }, depthBuffer: { value: surface.depthTexture },
      resolution: { value: new T.Vector2(1, 1) }, inverseLens: { value: new T.Matrix4() },
      focalPx: { value: 0 }, contrast: { value: .91 }, focus: { value: 0 }, indoors: { value: 1 }, gallery: { value: 0 },
    },
  })
  const quad = new T.Mesh(new T.PlaneGeometry(2, 2), shader)
  screen.add(quad)
  let lastW = 0, lastH = 0, frames = 0, elapsed = 0, quality = 1, slow = 0
  function draw(scene: T.Scene, cam: T.PerspectiveCamera, distance: number, gallery: boolean, dt: number, still = false) {
    const sw = canvas.clientWidth, sh = canvas.clientHeight
    if (!sw || !sh) return
    const limit = still ? 4200000 : 2340000
    if (dt > .001 && dt < .23 && !still) {
      frames++; elapsed += dt
      if (elapsed > 2.5 && frames > 12) {
        const fps = frames / elapsed
        if (fps < 28) slow++
        else slow = 0
        if (slow >= 2) { quality = Math.max(.62, quality - .14); slow = 0 }
        if (fps >= 52 && quality < 1) quality = Math.min(1, quality + .08)
        frames = elapsed = 0
      }
    }
    const maxDpr = Math.sqrt(limit / (sw * sh))
    const ratio = Math.min(still ? 3 : 2, devicePixelRatio || 1, maxDpr) * (still ? 1 : quality)
    const w = Math.round(sw * ratio), h = Math.round(sh * ratio)
    if (lastW !== w || lastH !== h) {
      lastW = w; lastH = h
      renderer.setSize(w, h, false); surface.setSize(w, h)
      shader.uniforms.resolution.value.set(w, h)
    }
    renderer.info.reset()
    shader.uniforms.inverseLens.value.copy(cam.projectionMatrixInverse)
    shader.uniforms.focalPx.value = h * cam.projectionMatrix.elements[5] * .5
    shader.uniforms.focus.value = distance
    shader.uniforms.gallery.value = gallery ? 1 : 0
    // Direct links can open in the volume before any depth comparison map exists.
    renderer.shadowMap.enabled = !gallery
    shader.uniforms.contrast.value = gallery || (quality <= .62 && !still) ? 0 : .96
    shader.uniforms.indoors.value = gallery ? 0 : clamp(1.3 - distance / 47)
    renderer.setRenderTarget(surface)
    renderer.render(scene, cam)
    renderer.setRenderTarget(null)
    renderer.render(screen, lens)
  }
  function dispose() {
    surface.dispose(); quad.geometry.dispose(); shader.dispose()
    // Locale changes can rebuild Three on this same canvas. Its next 3D
    // placeholder textures require the WebGL defaults for pixel uploads.
    const gl = renderer.getContext()
    if (!gl.isContextLost()) {
      renderer.resetState()
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0)
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, 0)
    }
    renderer.dispose()
  }
  return { renderer, draw, dispose }
}

export function freeScene(root: T.Object3D) {
  const resources = new Set<T.BufferGeometry | T.Material | T.Texture>()
  root.traverse(obj => {
    if (obj instanceof T.InstancedMesh) obj.dispose()
    const mesh = obj as T.Mesh
    if (mesh.geometry) resources.add(mesh.geometry)
    if (!mesh.material) return
    for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
      resources.add(material)
      for (const value of Object.values(material)) if (value instanceof T.Texture) resources.add(value)
    }
  })
  for (const res of resources) res.dispose()
}
