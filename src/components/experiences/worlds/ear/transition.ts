import {
  Camera,
  FramebufferTexture,
  DepthTexture,
  Vector2,
  Vector3,
  Mesh,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  WebGLRenderTarget,
  type WebGLRenderer,
} from 'three'

/** Composite two different magnifications during a continuous camera move.
 * The same target doubles as the depth buffer for the microscope objective. */
export class Transition {
  private target = new WebGLRenderTarget(1, 1, { depthTexture: new DepthTexture(1, 1) })
  private last: FramebufferTexture | null = null
  private plane = new Mesh(
    new PlaneGeometry(2, 2),
    new ShaderMaterial({
      uniforms: {
        depth: { value: this.target.depthTexture },
        lens: { value: new Vector3() },
        pixel: { value: new Vector2() },
        incoming: { value: this.target.texture },
        part: { value: 0 },
      },
      vertexShader: /* glsl */ `varying vec2 st; void main(){st=uv; gl_Position=vec4(position.xy,0.,1.);}`,
      fragmentShader: /* glsl */ `uniform sampler2D incoming; uniform float part; varying vec2 st;
    uniform sampler2D depth;
    uniform vec3 lens;
    uniform vec2 pixel;
    void main(){
      vec3 c=texture2D(incoming,st).rgb;
      if(lens.x>.0){
        float z=texture2D(depth,st).x;
        float d=.034*170./(170.-z*(170.-.034));
        float blur=clamp(abs(d-lens.x)*lens.y-.46,0.,1.);
        if(blur>.07){
          vec2 radius=blur*lens.z*pixel;
          vec2 direction=vec2(.925,.38);
          float sum=1.;
          for(int i=0;i<12;i++){
            float r=sqrt((float(i)+.5)/12.);
            vec2 offset=st+radius*direction*r;
            // Never spread focused foreground detail across a dark background.
            float other=texture2D(depth,offset).x;
            float objectDistance=.034*170./(170.-other*(170.-.034));
            float w=1.-smoothstep(.36,.94,abs(objectDistance-d))*smoothstep(.45,1.25,lens.y);
            c+=texture2D(incoming,offset).rgb*w;
            sum+=w;
            direction=mat2(-.73737,.67549,-.67549,-.73737)*direction;
          }
          c/=sum;
        } else if(lens.y>.7){
          // Resolve the sloping, in-focus edges of the shafts without
          // blurring the threads or allocating a multisample depth buffer.
          vec2 h=pixel*.62;
          vec3 nw=texture2D(incoming,st-h).rgb;
          vec3 se=texture2D(incoming,st+h).rgb;
          vec3 ne=texture2D(incoming,st+vec2(h.x,-h.y)).rgb;
          vec3 sw=texture2D(incoming,st-vec2(h.x,-h.y)).rgb;
          vec3 mid=.25*(nw+se+ne+sw);
          float edge=smoothstep(.036,.154,abs(mid.g-c.g));
          float gold=smoothstep(.11,.239,max(c.r-c.b,mid.r-mid.b));
          c=mix(c,mid,.65*edge*(1.-gold));
        }
      }
      gl_FragColor=vec4(c,part);
    }`,
      transparent: true,
      depthWrite: false,
      depthTest: false,
    }),
  )
  private screen = new Scene()
  private eye = new Camera()
  constructor() {
    this.plane.frustumCulled = false
    this.screen.add(this.plane)
  }
  prepare(gl: WebGLRenderer) {
    gl.compile(this.screen, this.eye)
  }
  // Chapter shortcuts must not fly through every intermediate magnification.
  // Capture the departing image in GPU memory for the duration of one dissolve.
  hold(gl: WebGLRenderer) {
    const { width, height } = gl.domElement
    if (!this.last || width !== this.last.image.width || height !== this.last.image.height) {
      this.last?.dispose()
      this.last = new FramebufferTexture(width, height)
    }
    gl.copyFramebufferToTexture(this.last)
  }
  dissolve(gl: WebGLRenderer, remaining: number) {
    if (!this.last || remaining <= 0) return
    const uniforms = this.plane.material.uniforms
    uniforms.lens.value.set(0, 0, 0)
    uniforms.incoming.value = this.last
    uniforms.part.value = remaining
    gl.autoClear = false
    gl.render(this.screen, this.eye)
    gl.autoClear = true
    uniforms.incoming.value = this.target.texture
  }
  blend(gl: WebGLRenderer, part: number, draw: () => void, lens?: Vector3) {
    if (part <= 0) return
    if (part >= 1 && !lens) {
      draw()
      return
    }
    this.plane.material.uniforms.lens.value.copy(lens ?? new Vector3())
    this.plane.material.uniforms.pixel.value.set(1 / gl.domElement.width, 1 / gl.domElement.height)
    this.target.setSize(gl.domElement.width, gl.domElement.height)
    gl.setRenderTarget(this.target)
    draw()
    gl.setRenderTarget(null)
    gl.autoClear = false
    this.plane.material.uniforms.part.value = part
    gl.render(this.screen, this.eye)
    gl.autoClear = true
  }
  dispose() {
    this.last?.dispose()
    this.target.dispose()
    this.plane.geometry.dispose()
    this.plane.material.dispose()
  }
}
