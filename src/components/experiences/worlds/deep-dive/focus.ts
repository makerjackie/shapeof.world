import * as T from 'three'
import { planeVertex } from './water'

/** Rack focus from the vehicle to a foreground subject.
 * The camera and its projection stay the same for both passes. */
export class CloseFocus {
  private far = new T.WebGLRenderTarget(1,1,{ samples: 2, minFilter: T.LinearMipmapLinearFilter, generateMipmaps: true })
  private scene = new T.Scene()
  private uniforms = { farImage: { value: this.far.texture }, blur: { value: new T.Vector2() }, defocus: { value: 0 }, inspection: { value:0 } }
  private screen = new T.Mesh(
    new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute([-1,-1,0, 3,-1,0, -1,3,0],3)),
    new T.ShaderMaterial({
      uniforms: this.uniforms, depthTest:false, depthWrite:false, vertexShader:planeVertex,
      fragmentShader: /* glsl */`
      varying vec2 vUv;
      uniform sampler2D farImage;
      uniform vec2 blur;
      uniform float defocus, inspection;
      void main() {
        vec3 c = vec3(0.);
        vec2 dir = vec2(1.,0.);
        for (int j=0;j<13;j++) {
          vec2 pos = vUv+dir*blur*sqrt((float(j)+.5)/13.);
          vec3 v = texture2D(farImage,pos, 3.59*sqrt(defocus)).rgb;
          c += v*v;
          dir = mat2(-.73737,.67549,-.67549,-.73737)*dir;
        }
        c=mix(1.,.76,defocus)*sqrt(c/13.);
        if(inspection>0.) {
          vec3 muted=dot(c,vec3(.299,.587,.114))*vec3(.62,.702,.799);
          c=mix(c,muted,inspection*.76);
        }
        gl_FragColor=vec4(c,1.);
      }`,
    })
  )

  constructor() {
    this.screen.frustumCulled = false; this.screen.renderOrder = -1
    this.scene.add(this.screen)
  }

  compile(gl: T.WebGLRenderer, camera: T.Camera) {
    gl.compile(this.scene, camera)
  }

  render(gl: T.WebGLRenderer, scene: T.Scene, camera: T.Camera, subject: T.Group, amount: number, dark: boolean, inspection=0) {
    scene.remove(subject)
    this.scene.add(subject)
    // Below the display's black level only the jelly contributes to the image.
    // Avoid both the offscreen pass and a full-screen blur in that case.
    this.screen.visible = !dark
    if (!dark) {
      const { width, height } = gl.domElement
      this.far.setSize(width,height)
      this.uniforms.defocus.value = amount
      this.uniforms.inspection.value = inspection
      const aperture = amount * Math.min(width,height)*.021
      this.uniforms.blur.value.set(aperture/width,aperture/height)
      gl.setRenderTarget(this.far)
      gl.render(scene,camera)
      gl.setRenderTarget(null)
    }
    gl.render(this.scene,camera)
    this.scene.remove(subject)
    scene.add(subject)
  }
  dispose() {
    this.far.dispose()
    this.scene.traverse(o => {
      if (o instanceof T.Mesh || o instanceof T.Points) { o.geometry.dispose(); o.material.dispose() }
    })
  }
}
