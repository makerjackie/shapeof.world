import * as T from 'three'
import fields from './art/plain.webp?url&no-inline'
import { SOUND_SPEED, type AcousticMap } from './acoustics'
import type { Moment } from './channel'
import { Lines } from './lines'
import { mapFrame } from './places'
import { screenVertex, weather } from './sky'
import type { Lens } from './view'

const fragmentShader =
  weather +
  `
 uniform vec3 listener,source;
 uniform vec2 ground,old,older;
 uniform sampler2D plain, night;
 uniform bool bake, cached;
 uniform float visibility,elapsed,heard,speed;
 varying vec2 st;

 float halo(float x,float width){return exp(-sq(x/width));}
 float printAt(vec2 px,vec2 point){
   float d=distance(px,point);
   return halo(d-4.,1.1)*.55+halo(d,7.)*.26;
 }
 vec3 farmland(vec2 p,vec2 raw){
   vec2 uv=.5+vec2(p.x,-p.y)/7680.;
   vec3 tint=texture2D(plain,uv).rgb;
   float water=smoothstep(.08,.29,tint.b-tint.r);
   float window=smoothstep(.08,.53,tint.r-tint.b);
   float dist=length(p-ground);
   float lit=power*(.71*halo(dist,880.)+.41*halo(dist,240.));
   vec2 swirls=p/900.+vec2(15.,47.);
   float fine=mist(swirls*7.2);
   float rolls=mist(swirls+vec2(.62*fine,-.47*fine));
   vec3 shade=vec3(.053,.083,.112)+.029*vec3(rolls);
   vec3 crop=tint*vec3(.48,.62,.81);
   vec3 base=shade+crop*mix(.34,.93,rolls);
   base=mix(base,tint*vec3(.52,.61,.72),water);
   base+=tint*vec3(.72,.87,1.12)*lit;
   base+=water*vec3(.69,.79,.89)*power*halo(dist,822.)*(.22+.46*fine);
   base+=vec3(1.34,.54,.17)*window;
   base+=lit*vec3(.14,.153,.178)+vec3(.02,.03,.056)*(fine-.5);
   // Thin ragged banks of rain shadow and denser pieces of cloud in the
   // foreground. Leave the listener and the current reach of the wave clear.
   vec2 d=min(raw,size-raw);
   float outside=smoothstep(2840.,3780.,max(abs(p.x),abs(p.y)));
   float rim=1.-smoothstep(-.16,.33,min(d.x/size.x,d.y/size.y));
   float shape=mist(swirls*2.8+fine*.5);
   float bank=smoothstep(.42,.75,rolls*.61+shape*.39+.25*rim-.09)
               *smoothstep(550.,1830.,length(p))*.86;
   float veil=max(outside,bank);
   vec3 fog=vec3(.27,.331,.428)*max(.16,.15+.69*shape+.36*fine-.24*rolls);
   fog+=vec3(.4,.47,.53)*lit*fine;
   base=mix(base*(1.-bank*.5),fog,veil);
   base*=1.-.47*rim;
   base+=.014*(hash(gl_FragCoord.xy)-.5);
   return base;
 }
 void main(){
   vec2 raw=vec2(st.x,1.-st.y)*size;
   vec2 px=raw-listener.xy;
   float res=listener.z;
   vec2 p=px/res;
   vec3 base=cached ? texture2D(night,st).rgb : farmland(p,raw);
   if(bake){gl_FragColor=vec4(base,1.);return;}
   vec3 gold=vec3(1.,.719,.449);
   if(elapsed>=0.){
    vec2 local=px-ground*res;
    float tip=length(local);
    base+=gold*(printAt(px,old*res)+printAt(px,older*res));
    float flash=power*(.28*halo(tip,43.)+.74*halo(tip,14.)+.91*halo(tip,6.));
    flash+=power*.73*(halo(local.y,1.)*halo(local.x,46.)+halo(local.x,1.)*halo(local.y,46.));
    base+=vec3(.84,.91,1.)*flash;
    base*=.53+.47*smoothstep(6.,13.,tip);
    base+=gold*(.89*halo(tip,4.2)+.88*halo(tip-7.,1.3)+.24*halo(tip,18.));
    // The cross-section of a sphere centred on the piece that reaches
    // this listener first. Its radius in space grows at the speed of sound.
    float delta=(length(vec3(p-source.xy,source.z))-elapsed*speed)*res;
    float ring=(halo(delta,1.17)*.69+.14*halo(delta,6.)+.09*halo(delta+12.,15.));
    float age=elapsed-heard;
    float amount=smoothstep(.04,.3,elapsed)*(1.-smoothstep(.05,1.29,age));
    base+=vec3(.76,.86,1.)*ring*amount;
    float echo=smoothstep(0.,.15,age)*(1.-smoothstep(.23,1.03,age));
    base+=vec3(.72,.88,1.)*(halo(length(px)-13.-26.*age,1.44)*.75+halo(length(px),22.)*.42)*echo;
   }
   float centreDist=length(px);
   base*=.35+.65*smoothstep(7.5,21.,centreDist);
   base+=vec3(1.)*((1.-smoothstep(4.7,6.,centreDist))+.75*halo(centreDist-10.,1.08)+.18*halo(centreDist,28.));
   gl_FragColor=vec4(base,visibility);
 }
`
/** Coordinates in metres. Instead of inventing a second bolt for this
 * view, look down the very same curve used by the pressure worker. */
export class Aerial {
  private prev: AcousticMap | null = null
  private shape = ''
  private lines = new Lines()
  private night = new T.WebGLRenderTarget(1, 1, { depthBuffer: false })
  private nightView = ''
  private u = {
    grain: { value: new T.Texture() },
    plain: { value: new T.Texture() },
    night: { value: null as T.Texture | null },
    bake: { value: false },
    cached: { value: false },
    size: { value: new T.Vector2() },
    listener: { value: new T.Vector3() },
    source: { value: new T.Vector3() },
    ground: { value: new T.Vector2() },
    old: { value: new T.Vector2() },
    older: { value: new T.Vector2() },
    elapsed: { value: -1 },
    heard: { value: 0 },
    speed: { value: SOUND_SPEED },
    visibility: { value: 0 },
    power: { value: 0 },
  }
  private landscape = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      uniforms: this.u,
      vertexShader: screenVertex,
      fragmentShader,
      depthTest: false,
      depthWrite: false,
      transparent: true,
    }),
  )
  constructor(grain: T.Texture, notify: () => void) {
    this.u.grain.value = grain
    this.u.plain.value = new T.TextureLoader().load(fields, notify)
    this.landscape.frustumCulled = false
  }
  *prepare(gl: T.WebGLRenderer, screen: T.Camera) {
    void gl.compileAsync(this.landscape, screen)
    yield
    // Upload this view before a first tap. A late network response can
    // still be used directly by the normal draw path.
    if (this.u.plain.value.image) gl.initTexture(this.u.plain.value)
  }
  draw(gl: T.WebGLRenderer, screen: T.Camera, l: Lens, m: Moment, opacity: number) {
    const { width: w, height: h } = l,
      u = this.u
    const { x, y, s } = mapFrame(w, h)
    const factor = s * (1 + 0.24 * (1 - m.map))
    u.size.value.set(w, h)
    u.listener.value.set(x, y, factor)
    u.elapsed.value = m.elapsed
    u.visibility.value = opacity
    u.power.value = m.power
    const map = m.soundMap
    if (map) {
      const { closest, seconds, target } = map
      u.ground.value.set(target.east, -target.north)
      u.source.value.set(closest.east, -closest.north, closest.height)
      u.heard.value = seconds
      u.old.value.set(m.previous[0]?.east ?? -5e4, -(m.previous[0]?.north ?? 0))
      u.older.value.set(m.previous[1]?.east ?? -5e4, -(m.previous[1]?.north ?? 0))
      const shape = [w, h, factor].join('/')
      if (map !== this.prev || this.shape !== shape) {
        this.lines.begin(w, h)
        for (const { points, weight } of map.tracks) {
          const path = points.map((q) => ({
            x: x + factor * (q.east - 0.15 * q.height),
            y: y - factor * (q.north + 0.54 * q.height),
          }))
          this.lines.path(path, weight > 0.5 ? 1.06 : 0.73, weight, 1.93)
          this.lines.path(path, weight > 0.5 ? 3.91 : 2.7, weight * 0.044)
        }
        this.lines.end()
        this.prev = map
        this.shape = shape
      }
    }
    // Only the expanding sound front moves after the flash. Retain the
    // unlit fields at full resolution, but relight from the source texture
    // on every flash, camera move or change of screen orientation.
    const still = m.map === 1 && m.power === 0 && !!u.plain.value.image
    const { width, height } = gl.domElement
    const view = [width, height, w, h].join('/')
    if (still && this.nightView !== view) {
      this.night.setSize(width, height)
      u.bake.value = true
      u.cached.value = false
      u.night.value = null
      gl.setRenderTarget(this.night)
      gl.render(this.landscape, screen)
      gl.setRenderTarget(null)
      u.bake.value = false
      this.nightView = view
    }
    u.cached.value = still
    u.night.value = still ? this.night.texture : null
    gl.render(this.landscape, screen)
    if (map) this.lines.draw(gl, screen, (0.148 + m.power * 1.22) * opacity, 0.65, 0.76, 1)
  }
  dispose() {
    this.u.plain.value.dispose()
    this.night.dispose()
    this.lines.dispose()
    this.landscape.material.dispose()
    this.landscape.geometry.dispose()
  }
}
