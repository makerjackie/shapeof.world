import * as T from 'three'
import { mix, random, type Point } from './model'

/** Antialiased strokes projected into the same camera as the ground.
 * Distances along the polyline are attributes, so a pulse needs no
 * geometry rebuild. End caps overlap only by the radius of the core. */
const vertexShader = `
 attribute vec4 ends,brush;
 uniform vec2 size;
 varying vec2 xy;
 varying vec4 pen;
 varying float along;
 void main(){
   vec2 axis=ends.zw-ends.xy;
   float l=max(length(axis),.1);
   vec2 base=axis/l;
   float radius=brush.x*10.;
   vec2 s=vec2(mix(-radius,l+radius,(position.x+1.)*.5),position.y*radius);
   vec2 p=ends.xy+mat2(base.x,base.y,-base.y,base.x)*s;
   gl_Position=vec4((p/size)*vec2(2.,-2.)+vec2(-1.,1.),0.,1.);
   xy=s;
   pen=vec4(brush.xy,l,brush.w);
   along=brush.z+s.x;
 }
`
const fragmentShader = `
 uniform float power, distanceAlong, sweep;
 uniform vec3 color;
 varying vec2 xy;
 varying vec4 pen;
 varying float along;
 void main(){
  vec2 down=xy-vec2(clamp(xy.x,0.,pen.z),0.);
  float q=dot(down,down)/(pen.x*pen.x);
  float cap=smoothstep(-pen.x*.82,pen.x*.19,min(xy.x,pen.z-xy.x));
  float hot=exp(-q*.87);
  float glow=exp(-q*.048);
  float passed=1.-smoothstep(distanceAlong,distanceAlong+9.,along);
  float energy=power*pen.y*mix(1.,passed*(.54+.79*exp(-pow(abs(along-distanceAlong)*.041,2.))),sweep);
  vec3 rgb=mix(color,vec3(1.),hot*(.64-.47*sweep));
  gl_FragColor=vec4(rgb,(hot+.149*glow)*(.26+.74*cap)*energy*pen.w);
 }
`
const capacity = 4096
export class Lines {
  private geometry = new T.InstancedBufferGeometry()
  private ends = new T.InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(T.DynamicDrawUsage)
  private pens = new T.InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(T.DynamicDrawUsage)
  private u = {
    size: { value: new T.Vector2() },
    power: { value: 1 },
    color: { value: new T.Vector3() },
    distanceAlong: { value: 0 },
    sweep: { value: 0 },
  }
  private material = new T.ShaderMaterial({
    uniforms: this.u,
    vertexShader,
    fragmentShader,
    depthTest: false,
    depthWrite: false,
    side: T.DoubleSide,
    transparent: true,
    blending: T.AdditiveBlending,
  })
  private strokes = new T.Mesh(this.geometry, this.material)
  private r = random(42)
  private count = 0
  extent = 0
  constructor() {
    this.geometry.setIndex([0, 1, 2, 0, 2, 3])
    this.geometry.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3))
    this.geometry.setAttribute('ends', this.ends)
    this.geometry.setAttribute('brush', this.pens)
    this.strokes.frustumCulled = false
  }
  begin(w: number, h: number) {
    this.r = random(42)
    this.count = this.extent = 0
    this.u.size.value.set(w, h)
  }
  path(points: Point[], width: number, weight: number, roughness = 0, offset = 0) {
    let distance = offset,
      a = points[0]
    for (let i = 1; i < points.length; i++) {
      const start = points[i - 1],
        end = points[i],
        dx = end.x - start.x,
        dy = end.y - start.y,
        len = Math.hypot(dx, dy)
      if (len < 0.06) continue
      const count = roughness > 0 ? Math.ceil(len / (4.3 * width)) : 1
      for (let j = 1; j <= count; j++) {
        const k = j === count ? 0 : ((this.r() - 0.5) * roughness) / len
        const b = { x: mix(start.x, end.x, j / count) + dy * k, y: mix(start.y, end.y, j / count) - dx * k }
        const size = Math.hypot(a.x - b.x, a.y - b.y)
        if (size < 0.06 || this.count >= capacity) continue
        this.ends.setXYZW(this.count, a.x, a.y, b.x, b.y)
        this.pens.setXYZW(this.count++, width, weight, distance, roughness > 0 ? 0.84 + this.r() * 0.32 : 1)
        distance += size
        a = b
      }
    }
    this.extent = Math.max(distance, this.extent)
    return distance
  }
  end() {
    this.ends.needsUpdate = this.pens.needsUpdate = true
    this.geometry.instanceCount = this.count
  }
  draw(gl: T.WebGLRenderer, screen: T.Camera, power: number, r: number, g: number, b: number, progress?: number) {
    if (!this.count || power <= 0.0005) return
    this.u.power.value = power
    this.u.color.value.set(r, g, b)
    this.u.distanceAlong.value = (progress ?? 0) * (this.extent + 35)
    this.u.sweep.value = progress === undefined ? 0 : 1
    gl.render(this.strokes, screen)
  }
  dispose() {
    this.material.dispose()
    this.geometry.dispose()
  }
}
