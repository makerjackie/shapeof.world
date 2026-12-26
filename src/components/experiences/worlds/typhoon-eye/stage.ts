import { AlwaysDepth, BufferAttribute, BufferGeometry, Camera, DataTexture, GLSL3, LinearFilter, Mesh, RawShaderMaterial, RGBAFormat, Scene, UnsignedByteType, Vector2, Vector3, WebGLRenderTarget, type IUniform, type Texture, type WebGLRenderer } from 'three'

/** Everything the last pass needs: up to two still pictures, the live storm, and the cloud that hides the change from one to the other. */
export type Showing = {
  first: Texture | null
  second: Texture | null
  /** Distances of the first picture, for things drawn among the clouds. */
  depth: Texture | null
  /** How much of the second picture shows, then how much of the live storm. */
  mix: number
  live: Texture | null
  liveMix: number
  /** Cloud over the window, 0..1, its colour, and where on the screen we are heading. */
  white: number
  fog: Vector3
  ahead: Vector2
  /** The sun on the screen (0..1 across and up) and how brightly it shows. */
  sun: Vector3
  time: number
  aspect: number
  /** Screen heights per radian, so the sun keeps its size. */
  scale: number
}

const triangle = new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3))
const vertex = /* glsl */ `precision highp float; in vec3 position; out vec2 vUv; void main(){ vUv = position.xy*.5+.5; gl_Position = vec4(position.xy,0.,1.); }`
const fragment = /* glsl */ `
precision highp float; in vec2 vUv; out vec4 color;
uniform sampler2D uFirst, uSecond, uLive; uniform float uMix, uLiveMix, uWhite, uTime, uAspect, uScale; uniform vec3 uFog, uSun; uniform vec2 uAhead;
float hash(vec3 p){ p = fract(p*vec3(.1031,.1030,.0973)); p += dot(p,p.yzx+33.33); return fract((p.x+p.y)*p.z); }
float value(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); vec2 e = vec2(0.,1.);
  return mix(mix(mix(hash(i),hash(i+e.yxx),f.x),mix(hash(i+e.xyx),hash(i+e.yyx),f.x),f.y),mix(mix(hash(i+e.xxy),hash(i+e.yxy),f.x),mix(hash(i+e.xyy),hash(i+e.yyy),f.x),f.y),f.z); }
void main(){
  vec3 c = texture(uFirst,vUv).rgb; if(uMix>0.) c = mix(c,texture(uSecond,vUv).rgb,uMix); if(uLiveMix>0.) c = mix(c,texture(uLive,vUv).rgb,uLiveMix);
  if(uSun.z>0.){ float d = length((vUv-uSun.xy)*vec2(uAspect,1.))/uScale; // radians from the sun
    vec3 glare = vec3(1.,.985,.94)*(1.25*exp(-d*d*2600.)+.62*exp(-d*21.)+.20*exp(-d*4.6)); c = 1.-(1.-c)*exp(-glare*uSun.z*1.7); }
  if(uWhite>0.){ // wisps stream outward from the point we fly toward
    vec2 q = (vUv-uAhead)*vec2(uAspect,1.); float r = length(q)+.05; vec3 s = vec3(q/r*2.3,log(r)*1.5-uTime*2.6);
    float n = .5*value(s*1.4)+.3*value(s*3.1+7.)+.2*value(s*6.7+3.); float a = smoothstep(0.,1.,uWhite*1.75-n*.75); c = mix(c,uFog*(.93+.14*n),a); }
  vec2 v = vUv-.5; c *= 1.-.16*dot(v,v);
  c += (hash(vec3(gl_FragCoord.xy,fract(uTime)*61.))-.5)*.011;
  color = vec4(c,1.); }`

/** A jump to another place dissolves from the last picture instead of cutting. */
const dissolve = /* glsl */ `
precision highp float; in vec2 vUv; out vec4 color; uniform sampler2D uNow, uOld, uDepth; uniform float uOver;
void main(){ vec3 c = texture(uNow,vUv).rgb; if(uOver>0.) c = mix(c,texture(uOld,vUv).rgb,uOver*uOver*(3.-2.*uOver)); color = vec4(c,1.); gl_FragDepth = texture(uDepth,vUv).r; }`

/** Puts the pictures together on the canvas. */
export class Stage {
  private scene = new Scene()
  private camera = new Camera()
  private mesh: Mesh
  private uniforms: Record<string, IUniform>
  private compose: RawShaderMaterial
  private present: RawShaderMaterial
  private blank = new DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1)
  private deep = new DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1)
  private now = picture()
  private old = picture()
  private size = new Vector2()
  /** How much of the last picture still lies on top. */
  private over = 0
  private started = false

  constructor(private gl: WebGLRenderer) {
    this.blank.needsUpdate = this.deep.needsUpdate = true
    const u = (value: unknown): IUniform => ({ value })
    this.uniforms = {
      uFirst: u(null), uSecond: u(null), uLive: u(null), uMix: u(0), uLiveMix: u(0), uWhite: u(0), uTime: u(0), uAspect: u(1), uScale: u(1), uFog: u(new Vector3()), uSun: u(new Vector3()), uAhead: u(new Vector2(0.5, 0.5)),
      uNow: u(null), uOld: u(null), uDepth: u(null), uOver: u(1),
    }
    this.compose = new RawShaderMaterial({ glslVersion: GLSL3, vertexShader: vertex, fragmentShader: fragment, uniforms: this.uniforms, depthTest: false, depthWrite: false })
    this.present = new RawShaderMaterial({ glslVersion: GLSL3, vertexShader: vertex, fragmentShader: dissolve, uniforms: this.uniforms, depthFunc: AlwaysDepth })
    this.mesh = new Mesh(triangle, this.compose)
    this.mesh.frustumCulled = false
    this.scene.add(this.mesh)
  }

  /** Keep the last picture on top until the next one is ready. */
  jump() {
    if (!this.started) return
    if (this.over < 0.35) [this.now, this.old] = [this.old, this.now]
    this.over = 1
  }

  get changing() { return this.over > 0 }

  /** Put the finished pictures together. Without anything to show, the last picture stays. */
  draw(showing: Showing | null, delta: number) {
    const u = this.uniforms, { gl } = this
    gl.getDrawingBufferSize(this.size)
    if (showing) {
      if (this.now.width !== this.size.x || this.now.height !== this.size.y) this.now.setSize(this.size.x, this.size.y)
      u.uFirst.value = showing.first ?? this.blank; u.uSecond.value = showing.second ?? this.blank; u.uLive.value = showing.live ?? this.blank
      u.uMix.value = showing.second ? showing.mix : 0; u.uLiveMix.value = showing.live ? showing.liveMix : 0
      u.uWhite.value = showing.white; u.uFog.value.copy(showing.fog); u.uSun.value.copy(showing.sun); u.uAhead.value.copy(showing.ahead); u.uTime.value = showing.time; u.uAspect.value = showing.aspect; u.uScale.value = showing.scale
      this.pass(this.compose, this.now)
      this.started = true
      this.over = Math.max(0, this.over - Math.min(delta, 0.05) / 0.46)
    }
    u.uNow.value = this.now.texture; u.uOld.value = this.old.texture; u.uDepth.value = showing?.depth ?? this.deep; u.uOver.value = this.over
    this.pass(this.present, null)
  }

  private pass(material: RawShaderMaterial, target: WebGLRenderTarget | null) {
    this.mesh.material = material
    this.gl.setRenderTarget(target)
    this.gl.render(this.scene, this.camera)
    this.gl.setRenderTarget(null)
  }

  dispose() {
    for (const part of [this.compose, this.present, this.blank, this.deep, this.now, this.old]) part.dispose()
  }
}

function picture() { return new WebGLRenderTarget(2, 2, { type: UnsignedByteType, format: RGBAFormat, minFilter: LinearFilter, magFilter: LinearFilter, depthBuffer: false }) }
