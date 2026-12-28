import * as T from 'three'
import type { Shot } from './model'

/** Aperture is in screen heights per unit of defocus. The centre band is
 * deliberately generous: the two sides of the DEJ must read together. */
export const aperture: Partial<Record<Shot, number>> = {
  fissure: 0.042,
  pulp: 0.031,
  mineral: 0.041,
  predict: 0.032,
  cavity: 0.032,
  filling: 0.019,
  contact: 0.048,
}

/** One-pass circular aperture. The scene is shaded in display space so each
 * colour sample is squared before averaging. No CPU readback or image blur.
 * On slow hardware the renderer goes straight to the canvas. */
export function macroLens(renderer: T.WebGLRenderer) {
  const depth = new T.DepthTexture(1, 1, T.UnsignedIntType)
  depth.magFilter = depth.minFilter = T.NearestFilter
  const image = new T.WebGLRenderTarget(1, 1, { depthTexture: depth, depthBuffer: true, stencilBuffer: false })
  const u = {
    image: { value: image.texture },
    depths: { value: depth },
    size: { value: new T.Vector2(1, 1) },
    nearFar: { value: new T.Vector2() },
    focus: { value: 1 },
    aperture: { value: 0 },
  }
  const material = new T.ShaderMaterial({
    uniforms: u,
    depthTest: false,
    depthWrite: false,
    vertexShader: `
      varying vec2 vUv;
      void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`,
    fragmentShader: `
      uniform sampler2D image,depths;
      uniform vec2 size,nearFar;
      uniform float focus,aperture;
      varying vec2 vUv;
      void main(){
        vec3 c=texture2D(image,vUv).rgb;
        float z=texture2D(depths,vUv).r;
        float inverse=mix(1./nearFar.x,1./nearFar.y,z);
        float coc=abs(1.-focus*inverse);
        float radius=min(6.2*size.y/960.,max(0.,coc-.055)*size.y*aperture);
        // Sky and annotations do not need refocusing.
        if(z>=.999994||radius<.4){gl_FragColor=vec4(c,1.);return;}
        vec2 stepSize=vec2(radius)/size;
        vec2 d=vec2(.847,.531);
        vec3 weighted=c*c;
        float total=1.;
        // 16 evenly spaced pupil samples. Reject neighbours much closer
        // to the lens so foreground enamel never bleeds over the focal plane.
        for(int i=0;i<16;i++){
          d=mat2(-.73737,.67549,-.67549,-.73737)*d;
          vec2 xy=vUv+stepSize*d*sqrt((float(i)+.5)/16.);
          float other=texture2D(depths,xy).r;
          float inv2=mix(1./nearFar.x,1./nearFar.y,other);
          float w=1.-smoothstep(.065,.17,(inv2-inverse)*focus);
          vec3 rgb=texture2D(image,xy).rgb;
          weighted+=rgb*rgb*w;
          total+=w;
        }
        vec3 result=sqrt(weighted/total);
        gl_FragColor=vec4(mix(c,result,smoothstep(.4,1.37,radius)),1.);
      }`,
  })
  const scene = new T.Scene(),
    lens = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  const sheet = new T.Mesh(new T.PlaneGeometry(2, 2), material)
  sheet.frustumCulled = false
  scene.add(sheet)
  const render = (world: T.Scene, camera: T.PerspectiveCamera, focus: number, amount: number) => {
    if (amount < 0.002) {
      renderer.render(world, camera)
      return
    }
    const { width, height } = renderer.domElement
    if (image.width !== width || image.height !== height) {
      // Limit the memory cost of the extra targets. At high DPI prefer native
      // pixels, on standard displays multisample only the offscreen scene.
      image.samples =
        renderer.getPixelRatio() < 1.4 && width * height < 1500000 ? Math.min(2, renderer.capabilities.maxSamples) : 0
      image.setSize(width, height)
      u.size.value.set(width, height)
    }
    u.nearFar.value.set(camera.near, camera.far)
    u.focus.value = focus
    u.aperture.value = amount
    renderer.setRenderTarget(image)
    renderer.render(world, camera)
    renderer.setRenderTarget(null)
    renderer.render(scene, lens)
  }
  function dispose() {
    sheet.geometry.dispose()
    material.dispose()
    image.dispose()
    depth.dispose()
    scene.clear()
  }
  return { render, dispose }
}
