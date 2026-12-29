import * as T from 'three'
import type { Beat, Lens } from './lens'

const sky: Record<Beat | 'vein', [string, string, string]> = {
  meal: ['#150e10','#71422c','#2b3230'],
  mouth: ['#1b0912','#632c3c','#321928'],
  swallow: ['#0a101b','#552433','#1c353f'],
  stomach: ['#0f0a17','#632d35','#193846'],
  intestine: ['#100d18','#56322a','#123536'],
  colon: ['#0f1019','#634130','#1a3637'],
  villus: ['#180d1d','#82383f','#3e495e'],
  blood: ['#1d0f0c','#7d4424','#8a6434'],
  vein: ['#1b0a10','#6d2a30','#3b1a26'],
  fates: ['#130c08','#4c2f1a','#5e3b21'],
  uptake: ['#061426','#164963','#0b2735'],
  cell: ['#051024','#114558','#1c4758'],
  breath: ['#07182a','#36646d','#1a4257'],
}
const vertex = `varying vec2 st;
  void main() { st = uv; gl_Position = vec4(position.xy, 0., 1.); }`
export function backdrop() {
  const uniforms = {
    base: { value: new T.Color() }, pool: { value: new T.Color() }, rim: { value: new T.Color() },
    center: { value: new T.Vector2() }, aspect: { value: 1 }, light: { value: 1 },
  }
  const material = new T.ShaderMaterial({
    depthWrite: false, depthTest: false, uniforms, vertexShader: vertex,
    fragmentShader: `
      varying vec2 st;
      uniform vec2 center;
      uniform float aspect, light;
      uniform vec3 base, pool, rim;
      void main() {
        vec2 p = (st-center) * vec2(aspect,1.);
        float halo = exp(-3.2 * dot(p,p));
        vec2 q = p - vec2(.18,.29);
        float high = exp(-5.7 * dot(q,q));
        vec3 col = base + pool * halo * (.48 + .42 * light) + rim * high;
        col *= .73+.27*smoothstep(0.,.74,st.y);
        gl_FragColor = vec4(col,1.);
      }`,
  })
  const plane = new T.Mesh(new T.PlaneGeometry(2, 2), material)
  plane.frustumCulled = false
  plane.renderOrder = -1e4
  function set(beat: Beat | 'vein', x: number, y: number, aspect: number, time: number) {
    const [base, pool, rim] = sky[beat]
    uniforms.base.value.set(base)
    uniforms.pool.value.set(pool)
    uniforms.rim.value.set(rim)
    uniforms.center.value.set(x, 1-y)
    uniforms.aspect.value = aspect
    uniforms.light.value = .85 + .15 * Math.sin(time*.57)
  }
  return { plane, set }
}

// A single render on an empty geometry range initializes the material with
// its real instancing, lights and clipping planes, without painting a surface.
// The idle camera lives only in the digestion renderer. The visible camera
// never selects this layer.
const idleLayer = 31
type Stage = Pick<T.WebGLRenderer, 'getRenderTarget' | 'setRenderTarget' | 'render'>

export function prepareSurfaces(renderer: Stage, scene: T.Scene, lens: Lens, fog: T.Fog, buffer: () => T.WebGLRenderTarget) {
  const queue: T.Mesh[] = []
  const materials = new Set<T.Material>()
  const lamps: T.Light[] = []
  // Only the shared room lights and the incoming set. Including the
  // previous shot's lights would compile a second, unused shader variant.
  for (const node of scene.children) if (node instanceof T.Light) lamps.push(node)
  lens.root.traverseVisible(node => {
    if (node instanceof T.Light) lamps.push(node)
    if (!(node instanceof T.Mesh) || Array.isArray(node.material) || !node.material.visible || materials.has(node.material)) return
    materials.add(node.material)
    queue.push(node)
  })
  const eye = new T.PerspectiveCamera()
  eye.layers.set(idleLayer)
  return (deadline: Pick<IdleDeadline, 'timeRemaining'>) => {
    if (!queue.length || deadline.timeRemaining() <= 7) return !!queue.length
    const target = renderer.getRenderTarget(), mist = scene.fog, shown = lens.root.visible
    const masks = lamps.map(light => light.layers.mask)
    try {
      renderer.setRenderTarget(buffer())
      scene.fog = lens.mist ? fog : null
      lens.root.visible = true
      for (const lamp of lamps) lamp.layers.enable(idleLayer)
      while (queue.length && deadline.timeRemaining() > 7) {
        const mesh = queue.shift()!, range = mesh.geometry.drawRange
        const mask = mesh.layers.mask, cull = mesh.frustumCulled, count = range.count
        try {
          range.count = 0
          mesh.layers.set(idleLayer)
          mesh.frustumCulled = false
          renderer.render(scene,eye)
        } finally {
          range.count = count
          mesh.layers.mask = mask
          mesh.frustumCulled = cull
        }
      }
    } finally {
      lamps.forEach((light,i) => { light.layers.mask = masks[i] })
      lens.root.visible = shown
      scene.fog = mist
      renderer.setRenderTarget(target)
    }
    return !!queue.length
  }
}

/** One linear-light pass. Only the out-of-focus parts sample the aperture.
 * A second buffer exists during a scale change so both cameras keep moving. */
export function optics(renderer: T.WebGLRenderer) {
  const gl = renderer.getContext()
  const hdr = !!gl.getExtension('EXT_color_buffer_float')
  const touch = matchMedia('(pointer: coarse)').matches
  const buffer = (depth: boolean) => new T.WebGLRenderTarget(1, 1, {
    type: hdr ? T.HalfFloatType : T.UnsignedByteType,
    depthTexture: depth ? new T.DepthTexture(1, 1, T.UnsignedIntType) : null,
    samples: touch || !depth ? 0 : Math.min(2, renderer.capabilities.maxSamples),
  })
  const image = buffer(true)
  let behind: T.WebGLRenderTarget | undefined
  // Reconstruct view-space neighbours from the depth pass. A half-resolution
  // spiral followed by a soft gather darkens small contact creases instead of
  // drawing shadows on the illustration's backdrop.
  const occlusion = new T.WebGLRenderTarget(1,1,{depthBuffer:false})
  const occUniforms = { depthTex: {value:image.depthTexture}, inverseProjection:{value:new T.Matrix4()}, size:{value:new T.Vector2()}, scale:{value:1}, radius:{value:.1} }
  const ao = new T.ShaderMaterial({
    uniforms:occUniforms, vertexShader:vertex, depthTest:false, depthWrite:false,
    fragmentShader:`
      varying vec2 st;
      uniform sampler2D depthTex;
      uniform mat4 inverseProjection;
      uniform vec2 size;
      uniform float scale, radius;
      vec3 view(vec2 uv) {
        // These targets have only level zero. Fetch it explicitly so that
        // lanes exiting early never affect a neighbour's implicit gradient.
        float depth = textureLod(depthTex,uv,0.).r;
        vec4 p = inverseProjection * vec4(uv*2.-1.,depth*2.-1.,1.);
        return p.xyz/p.w;
      }
      void main() {
        vec3 p = view(st);
        vec3 n = normalize(cross(dFdx(p),dFdy(p)));
        if (p.z < -radius*300. || n.z<0. || !(n.z>=0.)) {gl_FragColor=vec4(1.); return;}
        float angle=6.28318*fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))));
        vec2 dir = vec2(cos(angle),sin(angle));
        float span = clamp(radius*scale/(-p.z),5.,66.);
        mat2 rotate=mat2(-.737369,.675490,-.675490,-.737369);
        float total=0.;
        for (int i=0; i<16; i++) {
          float f=(float(i)+.61)/16.;
          vec2 q=clamp(st+(1.5+f*f*span)*dir/size,vec2(.0005),vec2(.9995));
          vec3 v=view(q)-p;
          float r2 = max(1.e-8,dot(v,v));
          float occ = max(0.,dot(n,v)*inversesqrt(r2)-.077);
          total += occ * max(0.,1.-r2/(radius*radius));
          dir=rotate*dir;
        }
        gl_FragColor=vec4(vec3(exp(-total*.335)),1.);
      }
    `,
  })
  const aoScene = new T.Scene()
  const occPlane = new T.Mesh(new T.PlaneGeometry(2,2),ao)
  occPlane.frustumCulled=false
  aoScene.add(occPlane)
  const uniforms = {
    occlusion: {value:occlusion.texture},
    picture: { value: image.texture }, zmap: { value: image.depthTexture }, other: { value: image.texture },
    pixel: { value: new T.Vector2() }, center: { value: new T.Vector2() },
    fade: { value: 1 }, crossing: {value:1}, near: { value: .01 }, far: { value: 100 }, focal: { value: 1 },
    stop: { value: 0 }, strength: { value: 1 }, falloff: { value: 1 },
  }
  const material = new T.ShaderMaterial({
    uniforms, depthTest: false, depthWrite: false,
    vertexShader: vertex,
    fragmentShader: `
    varying vec2 st;
    uniform vec2 pixel, center;
    uniform sampler2D picture, zmap, other, occlusion;
    uniform float fade, crossing, near, far, focal, stop, strength, falloff;
    vec3 lens(vec2 p, float rad) {
      vec3 sum = texture2D(picture, p).rgb * 1.45;
      if (rad < .42) return sum / 1.45;
      // Two rotated pentagons, the inner one at half the radius.
      vec2 ray = vec2(.0,1.);
      mat2 spin = mat2(.809017,.587785,-.587785,.809017);
      for (int i=0; i<10; i++) {
        // In-focus pixels exit before this loop. No mip derivatives here.
        sum += textureLod(picture, p + pixel * ray * rad * (.5+.5*mod(float(i),2.)), 0.).rgb;
        ray = spin*ray;
      }
      return sum / 11.45;
    }
    void main() {
      vec2 d = st - center;
      float z = texture2D(zmap, st).r;
      float viewZ = near * far / max(far-(far-near)*z, .00001);
      float r = smoothstep(.10,.53,abs(viewZ/focal-1.)) * stop * step(z,.999997);
      vec3 c = lens(st, r);
      vec2 b = pixel * 1.36;
      float ao = .32*texture2D(occlusion,st).r + .17*(
        texture2D(occlusion,st+vec2(b.x,b.y)).r + texture2D(occlusion,st+vec2(-b.x,b.y)).r +
        texture2D(occlusion,st-vec2(b.x,b.y)).r + texture2D(occlusion,st+vec2(b.x,-b.y)).r);
      c *= mix(vec3(.21,.12,.12), vec3(1.), ao);
      if (fade < .9999) {
        float h = crossing*4.*fade*(1.-fade);
        vec3 prev = texture2D(other,st).rgb;
        float w = clamp(fade + h*(.19-length(d)*.46),0.,1.);
        c = mix(prev, c, w);
        c += h*h*vec3(.27,.118,.038) * exp(-dot(d,d)*13.);
      }
      float vignette = dot(st-.5,st-.5);
      c *= strength * (1.-falloff*vignette*.78);
      gl_FragColor = vec4(c,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      float noise = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711,.005837))))-.5;
      gl_FragColor.rgb += noise * .008;
    }`,
  })
  const screen = new T.Scene(), camera = new T.OrthographicCamera(-1,1,1,-1,0,2)
  const quad = new T.Mesh(new T.PlaneGeometry(2, 2), material)
  quad.frustumCulled = false
  screen.add(quad)
  const dims = new T.Vector2()
  function draw(scene: T.Scene, eye: T.PerspectiveCamera, old: boolean) {
    renderer.getDrawingBufferSize(dims)
    const target = old ? behind ??= buffer(false) : image
    target.setSize(dims.x, dims.y)
    renderer.setRenderTarget(target)
    renderer.render(scene, eye)
    renderer.setRenderTarget(null)
  }
  function finish(eye: T.PerspectiveCamera, focus: number, blur: number, x: number, y: number, opacity: number, same: boolean) {
    if (opacity >= 1 && behind) { behind.dispose(); behind = undefined }
    occlusion.setSize(Math.ceil(dims.x*.5),Math.ceil(dims.y*.5))
    occUniforms.inverseProjection.value.copy(eye.projectionMatrixInverse)
    occUniforms.size.value.copy(dims)
    occUniforms.scale.value = dims.y * eye.projectionMatrix.elements[5] * .5
    occUniforms.radius.value = .045 * focus
    renderer.setRenderTarget(occlusion)
    renderer.render(aoScene, camera)
    renderer.setRenderTarget(null)
    uniforms.other.value = behind?.texture ?? image.texture
    uniforms.fade.value = opacity
    uniforms.crossing.value = same ? 0 : 1
    uniforms.center.value.set(x, 1-y)
    uniforms.pixel.value.set(1/dims.x, 1/dims.y)
    uniforms.near.value = eye.near
    uniforms.far.value = eye.far
    uniforms.focal.value = focus
    uniforms.stop.value = Math.min(dims.x,dims.y) / 700 * blur
    renderer.render(screen, camera)
  }
  let surface: T.WebGLRenderTarget | undefined
  function prepare(scene: T.Scene, lens: Lens, fog: T.Fog) {
    return prepareSurfaces(renderer,scene,lens,fog,() => surface ??= buffer(false))
  }
  return { draw, finish, prepare, dispose() { surface?.dispose(); image.dispose(); behind?.dispose(); ao.dispose(); occPlane.geometry.dispose(); occlusion.dispose(); material.dispose(); quad.geometry.dispose() } }
}
