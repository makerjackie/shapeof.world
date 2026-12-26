import * as THREE from 'three'
import { clamp, mix } from './model'
import { studioPixels } from './studio'

/** Studio sky around a tabletop model. A row of broad softboxes produces
 * visible edges on glass, metal and the folded coating of a milk carton. */
function sky() {
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 256
  const g = c.getContext('2d')!
  const gradient = g.createLinearGradient(0, 0, 0, 256)
  gradient.addColorStop(0, '#e9fcff')
  gradient.addColorStop(0.24, '#c4d4e0')
  gradient.addColorStop(0.49, '#738991')
  gradient.addColorStop(0.51, '#4e615f')
  gradient.addColorStop(1, '#ead6c3')
  g.fillStyle = gradient
  g.fillRect(0, 0, 512, 256)
  g.fillStyle = '#ffffff'
  for (let i = 0; i < 9; i++) g.fillRect(11 + i * 62, 51, 36, 51)
  const { image, width, height } = studioPixels(g.getImageData(0, 0, c.width, c.height).data, c.width, c.height)
  const map = new THREE.DataTexture(image, width, height)
  map.mapping = THREE.CubeUVReflectionMapping
  map.minFilter = map.magFilter = THREE.LinearFilter
  map.colorSpace = THREE.LinearSRGBColorSpace
  map.needsUpdate = true
  return map
}

function backdrop() {
  const c = document.createElement('canvas')
  c.width = c.height = 768
  const g = c.getContext('2d')!
  const grad = g.createRadialGradient(455, 342, 90, 397, 365, 560)
  grad.addColorStop(0, '#56999a')
  grad.addColorStop(0.62, '#25545f')
  grad.addColorStop(1, '#0c202e')
  g.fillStyle = grad
  g.fillRect(0, 0, 768, 768)
  const bg = new THREE.CanvasTexture(c)
  bg.colorSpace = THREE.SRGBColorSpace
  return bg
}

export function lightStore(renderer: THREE.WebGLRenderer, scene: THREE.Scene, small: boolean, economy = false) {
  const hemisphere = new THREE.HemisphereLight(0xfffcf5, 0xadbdc3, 1.51)
  const key = new THREE.DirectionalLight(0xfff1d9, 1.94)
  const fill = new THREE.DirectionalLight(0xd4f4ff, 0.41)
  fill.position.set(9, 10, -13)
  key.position.set(-13, 24, 13)
  key.target.position.set(-1, 0, 0)
  key.castShadow = true
  key.shadow.mapSize.setScalar(small ? 1024 : 2048)
  Object.assign(key.shadow.camera, { left: -20, right: 20, bottom: -19, top: 19, near: 1, far: 64 })
  key.shadow.camera.updateProjectionMatrix()
  key.shadow.bias = -0.00038
  key.shadow.normalBias = 0.024
  key.shadow.radius = 2.15
  key.shadow.intensity = 0.62
  scene.add(hemisphere, key, fill, key.target)
  scene.background = backdrop()
  if (!economy) scene.environment = sky()
  scene.environmentIntensity = 0.29
  renderer.shadowMap.enabled = !economy
  renderer.shadowMap.type = THREE.PCFShadowMap
  // Keep shadows for the stationary fittings. The crowd has moving contact
  // shadows, avoiding a second rendering of the entire store every frame.
  renderer.shadowMap.autoUpdate = false
  renderer.shadowMap.needsUpdate = true
  const noon = new THREE.Color(0xfff2dd),
    dusk = new THREE.Color(0xffc29c)
  const ambient = new THREE.Color(0xfffcf5),
    evening = new THREE.Color(0xd6e6ff)
  return {
    setTime(t: number) {
      const amount = clamp((t / 3600 - 8) / 4)
      key.color.copy(noon).lerp(dusk, amount)
      key.intensity = mix(1.94, 1.29, amount)
      hemisphere.color.copy(ambient).lerp(evening, amount)
      hemisphere.intensity = mix(1.51, 1.84, amount)
    },
    update() {
      renderer.shadowMap.needsUpdate = true
    },
    dispose() {
      scene.environment?.dispose()
      ;(scene.background as THREE.Texture).dispose()
      key.shadow.dispose()
    },
  }
}

const vertexShader = 'varying vec2 v; void main(){v=uv; gl_Position=vec4(position.xy,0.,1.);}'
// Sample base-level render targets explicitly in divergent depth and blur
// branches. Their textures have no mip chain and need no screen gradients.
const depthSource = [
  'varying vec2 v;',
  'uniform sampler2D zBuffer;',
  'uniform float nearPlane, farPlane, focus, blur, tanY, aspect, spread;',
  'uniform vec2 pixel, shift;',
  'float depth(vec2 p){return nearPlane*farPlane/(farPlane-textureLod(zBuffer,p,0.).r*(farPlane-nearPlane));}',
  'vec3 eye(vec2 uv,float d){ return vec3((2.*uv-1.+shift)*vec2(aspect,1.)*tanY*d,-d); }',
].join('\n')

/** A half-resolution ambient pass softens the contacts between food, furniture
 * and floor. Sample over a short world-space radius, including at the macro lens.
 * The bilateral upsample rejects a neighbouring surface across an aisle edge. */
const ambientShader = [
  depthSource,
  'void main(){',
  '  float d=depth(v);',
  '  if (d>farPlane*.99) {gl_FragColor=vec4(1.); return;}',
  '  vec3 c=eye(v,d);',
  '  vec2 dx=vec2(pixel.x*1.5,0.), dy=vec2(0.,pixel.y*1.5);',
  '  vec3 l=c-eye(v-dx,depth(v-dx)), r=eye(v+dx,depth(v+dx))-c;',
  '  vec3 b=c-eye(v-dy,depth(v-dy)), t=eye(v+dy,depth(v+dy))-c;',
  '  vec3 n=normalize(cross(abs(l.z)<abs(r.z)?l:r,abs(b.z)<abs(t.z)?b:t));',
  '  float radius=clamp(d*.047,.022,.57);',
  '  vec2 radiusUV=radius/(2.*d*tanY*vec2(aspect,1.));',
  '  float angle=6.2831853*fract(dot(gl_FragCoord.xy,vec2(.75488,.56984)));',
  '  vec2 ray=vec2(cos(angle),sin(angle));',
  '  float occ=0.;',
  '  for(int i=0;i<12;i++){',
  '    ray=mat2(-.73737,.67549,-.67549,-.73737)*ray;',
  '    float r=(float(i)+.8)/12.;',
  '    vec2 p=v+ray*radiusUV*(.09+.91*r*r);',
  '    vec3 diff=eye(p,depth(p))-c;',
  '    float distance=max(length(diff),.0001);',
  '    float a=max(0.,dot(n,diff)/distance-.10);',
  '    occ+=a*(1.-smoothstep(.18,1.1,distance/radius));',
  '  }',
  '  float shade=1.-min(.68,occ*.195);',
  '  gl_FragColor=vec4(shade,shade,shade,1.);',
  '}',
].join('\n')

const finalShader = [
  depthSource,
  'uniform sampler2D image, ambient;',
  'uniform float ao;',
  'void main(){',
  '  float center=depth(v);',
  '  float delta=max(0.,abs(1.-focus/center)-.156);',
  '  float radius=blur*min(1.,1.6*delta);',
  '  vec3 sum=texture2D(image,v).rgb; float count=1.;',
  '  if(radius>0.33){',
  '    vec2 dir=vec2(0.,1.); mat2 angle=mat2(-.73737,.67549,-.67549,-.73737);',
  '    for(int i=1;i<=16;i++) {',
  '      dir=angle*dir;',
  '      vec2 uv2=v+dir*pixel*radius*sqrt(float(i)/16.);',
  '      float m=smoothstep(-.13,0.,(depth(uv2)-center)/center);',
  '      sum+=textureLod(image,uv2,0.).rgb*m; count+=m;',
  '    }',
  '  }',
  '  vec3 result=sum/count;',
  '  if(ao>.01&&center<farPlane*.99){',
  '    float occlusion=textureLod(ambient,v,0.).r*1.5, weights=1.5;',
  '    for (int j=0;j<4;j++){',
  '      vec2 p=v+vec2(float(j%2)*2.-1.,float(j/2)*2.-1.)*pixel*1.65;',
  '      float w=1.-smoothstep(.001,.013,abs(depth(p)-center)/center);',
  '      occlusion+=textureLod(ambient,p,0.).r*w; weights+=w;',
  '    }',
  '    float light=mix(1.,occlusion/weights,ao);',
  '    result*=vec3(light,light,light*.96+.04);',
  '  }',
  '  float luminance=dot(result,vec3(.2126,.7152,.0722));',
  '  result=mix(vec3(luminance),result,1.08);',
  '  result*=1.-.34*dot(v-.5,v-.5);',
  '  result=pow(max(result,vec3(0.)),vec3(1.045));',
  '  gl_FragColor=vec4(result,1.);',
  '  #include <colorspace_fragment>',
  '}',
].join('\n')

export function closeLens(renderer: THREE.WebGLRenderer, small = false) {
  const screen = new THREE.Scene(),
    camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 2)
  camera.position.z = 1
  const target = new THREE.WebGLRenderTarget(1, 1, {
    depthTexture: new THREE.DepthTexture(1, 1),
    samples: small ? 0 : Math.min(4, renderer.capabilities.maxSamples),
    colorSpace: THREE.SRGBColorSpace,
  })
  const ao = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false })
  const uniforms = {
    image: { value: target.texture },
    zBuffer: { value: target.depthTexture },
    focus: { value: 0.6 },
    nearPlane: { value: 0.012 },
    farPlane: { value: 100 },
    pixel: { value: new THREE.Vector2(1, 1) },
    blur: { value: 1 },
    ambient: { value: ao.texture },
    ao: { value: 1 },
    tanY: { value: 1 },
    aspect: { value: 1 },
    shift: { value: new THREE.Vector2() },
  }
  const shader = (fragmentShader: string) =>
    new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms,
      vertexShader,
      fragmentShader,
    })
  const ambient = shader(ambientShader),
    final = shader(finalShader)
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), ambient)
  screen.add(quad)
  return {
    render(scene: THREE.Scene, cam: THREE.PerspectiveCamera, focus: number, strength: number, quality = 1) {
      if (quality < 0.3 && strength < 0.1) {
        renderer.render(scene, cam)
        return
      }
      const { width, height } = renderer.domElement
      if (width !== target.width || height !== target.height) {
        target.setSize(width, height)
        ao.setSize(Math.ceil(width / 2), Math.ceil(height / 2))
      }
      const u = uniforms
      u.pixel.value.set(1 / width, 1 / height)
      u.focus.value = focus
      u.blur.value = Math.min(9, Math.min(width, height) * 0.009) * strength
      u.nearPlane.value = cam.near
      u.farPlane.value = cam.far
      u.aspect.value = cam.aspect
      u.shift.value.set(cam.projectionMatrix.elements[8], cam.projectionMatrix.elements[9])
      u.tanY.value = Math.tan((cam.fov * Math.PI) / 360)
      u.ao.value = quality < 0.65 ? 0 : 1
      renderer.setRenderTarget(target)
      renderer.render(scene, cam)
      if (u.ao.value) {
        quad.material = ambient
        renderer.setRenderTarget(ao)
        renderer.render(screen, camera)
      }
      quad.material = final
      renderer.setRenderTarget(null)
      renderer.render(screen, camera)
    },
    dispose() {
      target.dispose()
      ao.dispose()
      ambient.dispose()
      final.dispose()
      quad.geometry.dispose()
    },
  }
}
