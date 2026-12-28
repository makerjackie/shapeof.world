import {
  BufferAttribute, BufferGeometry, Camera, ClampToEdgeWrapping, DepthTexture, DoubleSide, FloatType, GLSL3, LinearFilter, LinearMipmapLinearFilter, Matrix4, Mesh, NoColorSpace, RawShaderMaterial,
  RepeatWrapping, RGBAFormat, Scene, Texture, UnsignedByteType, Vector3, Vector4, WebGLRenderTarget, type IUniform, type PerspectiveCamera, type WebGLRenderer,
} from 'three'
import { lightingPhase, plates, type PlateId } from './model'

/**
 * The light and the range to the cloud are traced with many bounces in
 * tools/trace. The camera, shape, motion and neighbouring layers are drawn
 * together in 3D at runtime. No view is read from a movie.
 */
const root = '/assets/typhoon-eye/v2/'
const columns = 256, rows = 128
const rad = Math.PI / 180

const vertex = /* glsl */ `
precision highp float;
in vec2 uv; in float far;
uniform mat4 uView; uniform vec3 uAt, uCam; uniform vec4 uWindow;
uniform float uSection, uPhase, uClock;
out vec3 vPlace, vShell; out float vFar;
void main(){
  float a = mix(uWindow.x,uWindow.y,uv.x), e = mix(uWindow.z,uWindow.w,uv.y);
  vec3 d = vec3(cos(e)*sin(a),sin(e),-cos(e)*cos(a));
  vPlace = uAt+d*far;
  vFar = far; vShell = vPlace;
  float h = vPlace.y+dot(vPlace.xz,vPlace.xz)/12742.;
  float r = max(.1,length(vPlace.xz));
  // Billows rise with the air, while the sea and the section plane keep
  // their positions. The displacement tends to zero in the clear sky.
  float cover = smoothstep(.6,2.,h)*(1.-smoothstep(16.,21.,h));
  float plume = sin(.78*h+.50*r-.34*uClock+2.*sin(dot(vPlace.xz,vec2(.51,.13))+.22*uClock));
  float lift = cover*(.065*plume+.056*sin(.87*r+.61*h-.51*uClock));

  vec3 ray = vPlace-uCam;
  if(uSection<.5){
    // The range grid jumps from a nearby cloud to the sky in one cell.
    // A long orbit used to stretch that triangle across the entire eye.
    // Carry the full turn on a smooth shell enclosing all three viewpoints.
    // Project from flight altitude to the approximate radius of the upper rim (km).
    const float radius = 17.5;
    vec3 origin = uAt-vec3(0.,2.4,0.);
    float b = dot(origin,d), gap = radius*radius-dot(origin,origin);
    float invRange = (b+sqrt(b*b+gap))/gap;
    float c = cos(uPhase), s = sin(uPhase);
    mat2 spin = mat2(c,-s,s,c);
    // Anchor the small-scale material in world kilometres, before camera
    // translation or parallax. Range discontinuities cannot stretch it.
    vShell = uAt+d/invRange;
    vShell.xz = spin*vShell.xz;
    vec3 offset = uAt;
    offset.xz = spin*offset.xz;
    offset -= uCam;
    ray = d*far;
    ray.xz = spin*ray.xz;
    float ratio = far*invRange;
    ray += offset*ratio;

    // Keep local parallax from the traced range, smoothly bounded to
    // 0.2 degrees (one seventh of a grid cell), even across a skyline.
    vec3 detail = offset*(1.-ratio);
    float limit2 = dot(ray,ray)*.0035*.0035;
    ray += detail*sqrt(limit2/(limit2+dot(detail,detail)));
    // Even the closest billow may rise only a fraction of a cell.
    lift *= min(1.,length(ray)*.020);
  }
  ray.y += lift;
  gl_Position = uView*vec4(ray,1.);
}`

/** Transport cloud water through the cut instead of turning the cut itself.
 * Low layers spiral in, the eyewall rises, upper air spills away. */
const fragment = /* glsl */ `
precision highp float;
in vec3 vPlace, vShell; in float vFar;
uniform sampler2D uPicture, uBefore;
uniform vec3 uAt, uTurn; uniform vec4 uWindow, uBands;
uniform float uFresh, uSection, uClock;
out vec4 color;

vec3 incident(vec3 p){
  vec3 d = normalize(p-uAt);
  vec2 at = vec2((atan(d.x,-d.z)-uWindow.x)/(uWindow.y-uWindow.x),
                 (asin(clamp(d.y,-1.,1.))-uWindow.z)/(uWindow.w-uWindow.z));
  // The seam of a round surface would otherwise pick its smallest mip level.
  vec2 gx = dFdx(at), gy = dFdy(at); gx.x -= round(gx.x); gy.x -= round(gy.x);
  vec3 now = textureGrad(uPicture,at,gx,gy).rgb;
  return uFresh<1. ? mix(textureGrad(uBefore,at,gx,gy).rgb,now,uFresh) : now;
}

// Capillary reflections and foam on the sea under the cut. Larger wakes
// follow the surface wind, shorter crests run across the same moving field.
float randomAt(vec2 p){
  vec3 h = fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
  h += dot(h,h.yzx+33.33);
  return fract((h.x+h.y)*h.z);
}
float noiseAt(vec2 p){
  vec2 i = floor(p), s = fract(p); s *= s*(3.-2.*s);
  return mix(mix(randomAt(i),randomAt(i+vec2(1.,0.)),s.x),
    mix(randomAt(i+vec2(0.,1.)),randomAt(i+1.),s.x),s.y);
}
// Trace four strata independently. Mixing neighbouring fields instead of
// interpolating their angles bounds shear, even after many complete turns.
// Sample the cylinder in Cartesian coordinates to avoid a longitude seam.
float billow(vec2 ring, int layer){
  float a = uBands[layer], c = cos(a), s = sin(a);
  vec2 q = mat2(c,s,-s,c)*ring + vec2(17.,7.)*float(layer);
  return .66*noiseAt(q)+.34*noiseAt(q*2.41)-.5;
}
float eyeDetail(vec3 p){
  float k = clamp((p.y-1.)/5.,0.,3.);
  int i = min(2,int(k));
  vec2 ring = p.xz/max(.1,length(p.xz))*(34.+2.25*p.y);
  return mix(billow(ring,i),billow(ring,i+1),smoothstep(0.,1.,k-float(i)));
}
vec3 water(vec3 lit, float r, float speed){
  float a = .029*uClock, c = cos(a), s = sin(a);
  vec2 p = mat2(c,s,-s,c)*vPlace.xz;
  float swell = noiseAt(p*.83)+.42*noiseAt(p*2.76+2.);
  float chop = noiseAt(p*6.3-1.);
  float curl = 2.4*r+3.3*swell+chop;
  vec2 crests = vec2(curl*1.4,swell*3.+vPlace.x*.14);
  float rough = noiseAt(crests)+.68*noiseAt(crests*vec2(2.7,1.9)+uClock*.36);
  float foam = smoothstep(1.07,1.46,rough)*(.36+chop*.78);
  vec3 blue = vec3(.040,.112,.17)*(.73+.12*swell+.23*rough);
  vec3 silver = vec3(.56,.70,.81)*foam*speed*speed;
  return blue + silver*.46 + lit*.25;
}

void main(){
  float height = vPlace.y+dot(vPlace.xz,vPlace.xz)/12742.;
  float r = max(length(vPlace.xz),.3);
  vec2 radial = vPlace.xz/r;
  float high = smoothstep(11.,15.,height);
  float low = 1.-smoothstep(.45,2.1,height);
  float rim = 9.5+.1*height+.018*height*height;
  float rising = exp(-abs(r-rim-3.)*.115);
  float cloud = (1.-smoothstep(16.,23.,height))*(1.-smoothstep(210.,550.,vFar));
  float strength = r<14. ? pow(r/14.,2.) : pow(14./r,.55);
  vec2 along = vec2(radial.y,-radial.x);
  float breeze = sin(dot(vPlace,vec3(.72,-1.,.45))+.52*uClock);
  float drift = sin(dot(vPlace,vec3(1.94,.82,-.25))-.65*uClock);
  float inward = high*.19 - low*.088*strength;
  float ascent = (1.-high)*(1.-low)*(.026+.122*rising);
  // The intact eye has a broad rotating shell. Add only local shear.
  float speed = (uSection>.5 ? .40-.20*high : .052-.09*smoothstep(.5,16.5,height)+.024*low)*strength;
  vec2 flow = radial*inward + along*speed;
  if(uSection>.5){
    // Out of the section face the air would leave the image; turn its
    // transport into the wall, letting the top continue to stream outward.
    float face = smoothstep(-3.,2.2,vPlace.z)*(1.-low);
    flow.y *= 1.-face;
    flow.x += face*(.052+.055*breeze)*(1.-high);
    ascent += .075*face*(1.-high);
  }
  vec3 transport = vec3(flow.x,ascent,flow.y)*cloud*(.95+.13*drift);
  vec3 cell = vec3(drift,breeze,drift*breeze)*cloud*mix(.015,.05,uSection);
  float detail = 0.;
  if(uSection<.5 && cloud>0.){
    detail = eyeDetail(vShell)*cloud;
    cell.y += .048*detail;
  }
  // Each generation is transparent while its material coordinates renew.
  vec3 a = incident(vPlace-transport*uTurn.x+cell);
  vec3 b = incident(vPlace-transport*uTurn.y+cell);
  vec3 c = mix(a,b,uTurn.z);
  c += .40*detail*smoothstep(.12,.32,c.g)*min(c,1.-c);
  if(uSection>.5){
    float ocean = (1.-smoothstep(.12,.80,abs(height)))*(1.-smoothstep(.24,.46,c.g));
    if(ocean>0.) c = mix(c,water(c,r,strength),ocean*.88);
  }
  color = vec4(c,1.);
}`

type Loaded = { abort: AbortController; requested: number; mesh: Mesh<BufferGeometry, RawShaderMaterial>; level: number; asked: number; tries: number; retry: number }

export class Plates {
  private scene = new Scene()
  private camera = new Camera()
  private store = new Map<PlateId, Loaded>()
  private view = new Matrix4()
  private closed = false
  revision = 0
  readonly targets: [WebGLRenderTarget, WebGLRenderTarget]

  constructor(private gl: WebGLRenderer, private light: boolean) {
    const target = () => {
      const made = new WebGLRenderTarget(2, 2, { type: UnsignedByteType, format: RGBAFormat, minFilter: LinearFilter, magFilter: LinearFilter, depthBuffer: true })
      made.depthTexture = new DepthTexture(2, 2, FloatType)
      return made
    }
    this.targets = [target(), target()]
  }

  /** Ask for a picture: the small one first, then the full one. Safe to call every frame. */
  want(id: PlateId, full = true) {
    let entry = this.store.get(id)
    if (!entry) {
      const { at, window: [left, right, top, bottom] } = plates[id]
      const u = (value: unknown): IUniform => ({ value })
      const material = new RawShaderMaterial({
        glslVersion: GLSL3, vertexShader: vertex, fragmentShader: fragment, side: DoubleSide,
        uniforms: {
          uView: u(new Matrix4()), uAt: u(new Vector3(...at)), uCam: u(new Vector3()), uWindow: u(new Vector4(left * rad, right * rad, top * rad, bottom * rad)), uSection: u(id === 'cut' ? 1 : 0),
          uPicture: u(null), uBefore: u(null), uFresh: u(1), uPhase: u(0), uClock: u(0), uTurn: u(new Vector3()), uBands: u(new Vector4()),
        },
      })
      const mesh = new Mesh(new BufferGeometry(), material)
      mesh.frustumCulled = false; mesh.visible = false
      entry = { abort: new AbortController(), requested: performance.now(), mesh, level: 0, asked: 0, tries: 0, retry: 0 }
      this.store.set(id, entry); this.scene.add(mesh)
      void this.shape(id, entry)
    }
    const level = full && entry.level ? 2 : 1
    if (entry.asked < level && performance.now() > entry.retry) { entry.asked = level; void this.paint(id, entry, level) }
    return entry
  }

  ready(id: PlateId, full = false) {
    const entry = this.store.get(id)
    return Boolean(entry && entry.level >= (full ? 2 : 1) && entry.mesh.geometry.index)
  }

  /** A failed or slow link can use the volume until the new light field arrives. */
  overdue(id: PlateId) {
    const entry = this.store.get(id)
    return entry && !this.ready(id) && (entry.tries > 0 || performance.now() - entry.requested > 1600)
  }

  /** Something is still changing, so a paused picture has to be drawn again. */
  get busy() { return [...this.store.values()].some(entry => entry.mesh.visible && entry.mesh.material.uniforms.uFresh.value < 1) }

  private async shape(id: PlateId, entry: Loaded) {
    let raw: Uint16Array | null = null
    for (let wait = 1; !raw && wait < 60; wait *= 2) {
      const data = await fetch(`${root}${id}.bin`, { signal: entry.abort.signal })
        .then(answer => (answer.ok ? answer.arrayBuffer() : null)).catch(() => null)
      if (this.closed || entry.abort.signal.aborted) return
      if (data?.byteLength === (columns + 1) * (rows + 1) * 2) raw = new Uint16Array(data)
      else await new Promise(done => setTimeout(done, wait * 1000))
    }
    if (!raw || this.closed || entry.abort.signal.aborted) return
    const wide = columns, tall = rows
    const uv = new Float32Array((wide + 1) * (tall + 1) * 2), far = new Float32Array((wide + 1) * (tall + 1)), index = new Uint32Array(wide * tall * 6)
    for (let y = 0, i = 0; y <= tall; y++) for (let x = 0; x <= wide; x++, i++) {
      uv[i * 2] = x / wide; uv[i * 2 + 1] = y / tall
      // Distances are stored as logarithms, 0.1 km to 6500 km.
      far[i] = 0.1 * 65000 ** (raw[i] / 65535)
    }
    for (let y = 0, i = 0; y < tall; y++) for (let x = 0; x < wide; x++) {
      const a = y * (wide + 1) + x, b = a + wide + 1
      index.set([a, b, a + 1, a + 1, b, b + 1], i); i += 6
    }
    entry.mesh.geometry.setAttribute('uv', new BufferAttribute(uv, 2))
    entry.mesh.geometry.setAttribute('far', new BufferAttribute(far, 1))
    entry.mesh.geometry.setIndex(new BufferAttribute(index, 1))
    this.revision++
  }

  private async paint(id: PlateId, entry: Loaded, level: number) {
    const size = level === 1 ? '-s' : this.light || this.gl.capabilities.maxTextureSize < 8192 ? '-m' : ''
    try {
      const answer = await fetch(`${root}${id}${size}.webp`, { signal: entry.abort.signal })
      if (!answer.ok) throw new Error(String(answer.status))
      const image = await createImageBitmap(await answer.blob(), { colorSpaceConversion: 'none' })
      if (this.closed || this.store.get(id) !== entry || level <= entry.level) return image.close()
      const texture = new Texture(image as unknown as HTMLImageElement)
      texture.flipY = false; texture.colorSpace = NoColorSpace; texture.magFilter = LinearFilter; texture.minFilter = LinearMipmapLinearFilter
      texture.wrapS = id !== 'cut' ? RepeatWrapping : ClampToEdgeWrapping
      texture.anisotropy = 8; texture.needsUpdate = true
      this.gl.initTexture(texture)
      image.close()
      const { uPicture, uBefore, uFresh } = entry.mesh.material.uniforms
      ;(uBefore.value as Texture | null)?.dispose()
      uBefore.value = uPicture.value; uPicture.value = texture; uFresh.value = uBefore.value ? 0 : 1
      entry.level = level
      this.revision++
    } catch {
      // Try again later; until then the smaller picture stays.
      entry.asked = entry.level; entry.tries++; entry.retry = performance.now() + Math.min(30, 2 ** entry.tries) * 1000
    }
  }

  /** Draw one picture from where the camera is. `clock` is seconds of cloud motion. */
  draw(id: PlateId, slot: 0 | 1, camera: PerspectiveCamera, width: number, height: number, clock: number, delta: number) {
    const entry = this.want(id)
    if (!this.ready(id)) return false
    const target = this.targets[slot]
    if (target.width !== width || target.height !== height) target.setSize(width, height)
    const u = entry.mesh.material.uniforms
    u.uView.value.copy(this.view.copy(camera.matrixWorldInverse).setPosition(0, 0, 0).premultiply(camera.projectionMatrix))
    u.uCam.value.copy(camera.position)
    if (u.uFresh.value < 1) {
      u.uFresh.value = Math.min(1, u.uFresh.value + delta / 0.7)
      if (u.uFresh.value === 1) { (u.uBefore.value as Texture | null)?.dispose(); u.uBefore.value = null }
    }
    const { young, old, share, turn, bands } = lightingPhase(clock)
    u.uTurn.value.set(young, old, share)
    u.uPhase.value = turn
    u.uBands.value.fromArray(bands)
    u.uClock.value = clock
    for (const [key, other] of this.store) other.mesh.visible = key === id
    this.gl.setRenderTarget(target)
    this.gl.setClearColor(0x000000, 1)
    this.gl.clear(true, true, false)
    this.gl.render(this.scene, this.camera)
    this.gl.setRenderTarget(null)
    return true
  }

  /** Leave only what is in use. A full picture takes up to a hundred megabytes of graphics memory. */
  keep(ids: PlateId[]) {
    for (const [id, entry] of this.store) if (!ids.includes(id)) { this.store.delete(id); this.drop(entry) }
  }

  private drop(entry: Loaded) {
    entry.abort.abort()
    const { uPicture, uBefore } = entry.mesh.material.uniforms
    ;(uPicture.value as Texture | null)?.dispose(); (uBefore.value as Texture | null)?.dispose()
    entry.mesh.geometry.dispose(); entry.mesh.material.dispose(); this.scene.remove(entry.mesh)
  }

  dispose() {
    this.closed = true
    this.store.forEach(entry => this.drop(entry)); this.store.clear()
    this.targets.forEach(target => { target.depthTexture?.dispose(); target.dispose() })
  }
}
