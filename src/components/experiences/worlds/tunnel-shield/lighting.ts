import * as T from 'three'
import type { Uniforms } from './finish'

/** Fixed sunlight. Render the two shadow maps only when the street is built or
 * reframed. Both maps are sampled in undeformed coordinates as the pavement flexes. */
export class Morning {
  sun = new T.Vector3(1, 0.582, 0.62).normalize()
  private town = shadow(2048)
  private table = shadow(1024)
  private plain = new T.MeshBasicMaterial({ side: T.DoubleSide })
  private camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 80)
  private scene = new T.Scene()

  light(uniforms: Uniforms) {
    return Object.assign(uniforms, {
      sun: { value: this.sun },
      townShade: { value: this.town.depthTexture },
      closeShade: { value: this.table.depthTexture },
      townLight: { value: new T.Matrix4() },
      closeLight: { value: new T.Matrix4() },
    })
  }

  bake(gl: T.WebGLRenderer, city: T.Group, uniforms: Uniforms, target: T.Vector3) {
    const parent = city.parent
    this.scene.overrideMaterial = this.plain
    this.scene.add(city)
    const capture = (map: T.WebGLRenderTarget, center: T.Vector3, half: number, matrix: T.Matrix4) => {
      const camera = this.camera
      camera.position.copy(center).addScaledVector(this.sun, half * 1.9)
      camera.left = -half
      camera.top = half
      camera.bottom = -half
      camera.right = half
      camera.far = half * 3.8
      camera.lookAt(center)
      camera.updateProjectionMatrix()
      gl.setRenderTarget(map)
      gl.render(this.scene, camera)
      matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    }
    capture(this.town, target.clone().add(new T.Vector3(0, 2, -2)), 15.5, uniforms.townLight.value)
    capture(this.table, target, 0.76, uniforms.closeLight.value)
    gl.setRenderTarget(null)
    parent?.add(city)
  }
  dispose() {
    this.plain.dispose()
    this.town.dispose()
    this.table.dispose()
  }
}
function shadow(size: number) {
  return new T.WebGLRenderTarget(size, size, {
    depthTexture: new T.DepthTexture(size, size, T.UnsignedIntType),
    minFilter: T.NearestFilter,
    magFilter: T.NearestFilter,
  })
}

/** Capture the out-of-focus street separately, leaving the china and tabletop sharp. */
export class Focus {
  private far = new T.WebGLRenderTarget(16, 16)
  private plate = new T.WebGLRenderTarget(1, 1, { depthBuffer: false })
  private cached?: string
  private screen = new T.Scene()
  private camera = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  private filter = new T.ShaderMaterial({
    depthWrite: false,
    depthTest: false,
    uniforms: { map: { value: this.far.texture }, radius: { value: new T.Vector2() } },
    vertexShader: `
      varying vec2 v;
      void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}
    `,
    fragmentShader: `
      uniform sampler2D map;
      uniform vec2 radius;
      varying vec2 v;
      void main(){
        if(radius.x==0.){
          gl_FragColor=vec4(texture2D(map,v).rgb,1.);
          return;
        }
        vec3 col=vec3(0.);
        for(int j=0;j<24;j++){
          float k=float(j)+.5,a=k*2.3999632;
          vec2 d=vec2(cos(a),sin(a))*sqrt(k/24.);
          vec3 c=texture2D(map,v+d*radius).rgb;
          col+=c*c;
        }
        gl_FragColor=vec4(sqrt(col/24.),1.);
      }`,
  })
  private quad = new T.Mesh(new T.PlaneGeometry(2, 2), this.filter)
  constructor() {
    this.screen.add(this.quad)
  }
  draw(gl: T.WebGLRenderer, scene: T.Scene, camera: T.PerspectiveCamera, close: T.Group, blur: number, fixed?: string) {
    const w = gl.domElement.width,
      h = gl.domElement.height
    const { map, radius } = this.filter.uniforms
    // While the eye is fixed on the bowl, only the near layer moves. Keep
    // the 24-tap filtered street until the camera, surface or size changes.
    if (!fixed || fixed !== this.cached || w !== this.plate.width || h !== this.plate.height) {
      this.cached = fixed
      this.far.setSize(Math.max(1, w >> 1), Math.max(1, h >> 1))
      close.visible = false
      gl.setRenderTarget(this.far)
      gl.render(scene, camera)
      map.value = this.far.texture
      radius.value.set((0.013 * blur * h) / w, 0.013 * blur)
      if (fixed) this.plate.setSize(w, h)
      gl.setRenderTarget(fixed ? this.plate : null)
      gl.render(this.screen, this.camera)
    }
    if (fixed) {
      map.value = this.plate.texture
      radius.value.set(0, 0)
      gl.setRenderTarget(null)
      gl.render(this.screen, this.camera)
    }
    close.visible = true
    this.screen.add(close)
    gl.autoClear = false
    gl.clearDepth()
    this.quad.visible = false
    gl.render(this.screen, camera)
    this.quad.visible = true
    gl.autoClear = true
    scene.add(close)
  }
  dispose() {
    this.quad.geometry.dispose()
    this.filter.dispose()
    this.far.dispose()
    this.plate.dispose()
  }
}

/** Brief overlaps between a cutaway and the next physical view. The first
 * pass holds colour only. Both views use their own real depth tests.
 * Sampling the same zoom and eye line puts the two portals in register. */
export class Overlap {
  private frame = new T.WebGLRenderTarget(1, 1)
  private shader = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    depthTest: false,
    uniforms: {
      previous: { value: this.frame.texture },
      center: { value: new T.Vector2() },
      aspect: { value: 1 },
      progress: { value: 0 },
      rise: { value: 0 },
    },
    vertexShader: 'varying vec2 p;void main(){p=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader: `varying vec2 p;
      uniform sampler2D previous;
      uniform float aspect,progress,rise;
      uniform vec2 center;
      void main(){
        vec2 v=vec2(aspect,1.)*(p-center);
        float radius=min(1.,length(v)*1.46);
        float where=mix(radius,1.-p.y,rise);
        float visibility=smoothstep(-.32,.32,where-(1.64*progress-.32));
        gl_FragColor=vec4(texture2D(previous,p).rgb,visibility);
      }`,
  })
  quad = new T.Mesh(new T.PlaneGeometry(2, 2), this.shader)
  constructor() {
    this.quad.frustumCulled = false
    this.quad.visible = false
    this.quad.renderOrder = 102
  }
  keep(gl: T.WebGLRenderer, scene: T.Scene, camera: T.Camera) {
    this.quad.visible = false
    const { width, height } = gl.domElement
    this.frame.setSize(Math.ceil(width * 0.841), Math.ceil(height * 0.841))
    gl.setRenderTarget(this.frame)
    gl.render(scene, camera)
    gl.setRenderTarget(null)
  }
  reveal(fraction: number, x: number, y: number, rise = false) {
    this.quad.visible = fraction < 1
    this.shader.uniforms.progress.value = fraction
    this.shader.uniforms.center.value.set(x, 1 - y)
    this.shader.uniforms.aspect.value = this.frame.width / this.frame.height
    this.shader.uniforms.rise.value = Number(rise)
  }
  dispose() {
    this.frame.dispose()
  }
}
