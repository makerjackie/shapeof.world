import * as T from 'three'
import { aperture, collision, crown, seeds } from './charge'
import type { Lens } from './view'
import type { Moment } from './channel'
import { clamp, random, smooth } from './model'

/** A hexagonal plate with six dendrites; a lumpy pellet with a frosted terminator.
 * Use a little procedural atlas so one draw can handle dust and both kinds of ice. */
function frost() {
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 256
  const g = c.getContext('2d')!,
    r = random(110)
  g.translate(128, 128)
  g.lineCap = 'round'
  for (let i = 0; i < 6; i++) {
    g.rotate(Math.PI / 3)
    g.fillStyle = 'rgba(202,233,255,.52)'
    g.strokeStyle = 'rgba(223,242,255,.83)'
    g.lineWidth = 3
    g.beginPath()
    g.moveTo(0, 0)
    g.lineTo(31, -23)
    g.lineTo(109, -2)
    g.lineTo(91, 6)
    g.lineTo(39, 18)
    g.closePath()
    g.fill()
    g.stroke()
    g.beginPath()
    g.moveTo(24, 0)
    g.lineTo(115, 0)
    for (let j = 0; j < 4; j++) {
      const x = 43 + j * 16,
        d = 29 - 4 * j
      g.moveTo(x + d, d)
      g.lineTo(x, 0)
      g.lineTo(x + d, -d)
    }
    g.lineWidth = 6.8
    g.strokeStyle = 'rgba(185,224,251,.75)'
    g.stroke()
    g.lineWidth = 2.75
    g.strokeStyle = '#fff'
    g.stroke()
  }
  g.translate(256, 0)
  const ramp = g.createRadialGradient(-33, -35, 4, 22, 28, 102)
  ramp.addColorStop(0, '#fff')
  ramp.addColorStop(0.47, '#d8e4ea')
  ramp.addColorStop(1, '#596979')
  g.fillStyle = ramp
  g.beginPath()
  for (let i = 0; i <= 60; i++) {
    const a = (i * Math.PI) / 30,
      rad = 92 + 12 * Math.sin(3 * a) + 6 * Math.cos(5 * a) + r() * 6
    g.lineTo(Math.cos(a) * rad, Math.sin(a) * rad * 0.93)
  }
  g.closePath()
  g.fill()
  g.clip()
  for (let i = 0; i < 680; i++) {
    const x = (r() - 0.5) * 200,
      y = (r() - 0.5) * 200
    g.fillStyle = r() < 0.5 ? 'rgba(244,255,255,.22)' : 'rgba(70,80,94,.17)'
    g.beginPath()
    g.arc(x, y, r() * 6 + 0.4, 0, Math.PI * 2)
    g.fill()
  }
  const texture = new T.CanvasTexture(c)
  return texture
}

const crystalShader = `
 varying vec4 v;
 uniform sampler2D atlas;
 uniform float opacity;
 void main(){
  vec2 uv=gl_PointCoord-.5;
  float r=length(uv);
  float kind=v.x;
  vec4 base;
  vec3 col=v.y>0.?vec3(1.,.737,.344):vec3(.416,.751,1.);
  float power=abs(v.y);
  if(kind<1.5) {
   float a=v.z;
   vec2 p=mat2(cos(a),sin(a),-sin(a),cos(a))*uv+.5;
   if(any(greaterThan(abs(p-.5),vec2(.5))))discard;
   vec4 tex=texture2D(atlas,vec2((p.x+kind)*.5,p.y));
   vec3 color=mix(vec3(.935,.96,1.),col,power*.61);
   base=vec4(tex.rgb*color+vec3(.086)*power,tex.a);
  }else if(kind<2.5){
   float dotLight=exp(-r*r*153.);
   base=vec4(mix(col,vec3(1.),dotLight*.68),min(1.,1.5*dotLight+.51*exp(-r*r*18.)));
  }else{
   float x=abs(uv.x),y=abs(uv.y);
   float f=exp(-r*13.)+.24*exp(-x*8.-y*130.)+.21*exp(-y*9.-x*161.);
   base=vec4(.895,.942,1.,f);
  }
  gl_FragColor=vec4(base.rgb,base.a*v.w*opacity);
 }
`
const n = 392
export class Inside {
  private pairs = seeds()
  private buffer = new T.BufferGeometry()
  private locations = new T.BufferAttribute(new Float32Array(n * 3), 3).setUsage(T.DynamicDrawUsage)
  private palette = new T.BufferAttribute(new Float32Array(n * 4), 4).setUsage(T.DynamicDrawUsage)
  private material = new T.ShaderMaterial({
    uniforms: { bounds: { value: new T.Vector2() }, ratio: { value: 1 }, opacity: { value: 1 }, atlas: { value: frost() } },
    depthTest: false,
    depthWrite: false,
    transparent: true,
    vertexShader: `
    attribute vec4 tint;
    uniform vec2 bounds;
    uniform float ratio;
    varying vec4 v;
    void main(){
     gl_Position=vec4(position.xy/bounds*vec2(2.,-2.)+vec2(-1.,1.),0.,1.);
     gl_PointSize=position.z*ratio;
     v=tint;
    }`,
    fragmentShader: crystalShader,
  })
  private particles = new T.Points(this.buffer, this.material)
  private near = new StaticCharge()
  private dust = (() => {
    const r = random(307)
    return Array.from({ length: 156 }, (_, i) => ({
      x: (r() - 0.5) * 1.91,
      y: r(),
      speed: r() * 0.28 + 0.083,
      k: i % 2 ? 1 : -1,
      size: r(),
      swing: r() * 7,
    }))
  })()
  constructor() {
    this.buffer.setAttribute('position', this.locations)
    this.buffer.setAttribute('tint', this.palette)
    this.particles.frustumCulled = false
  }
  *prepare(gl: T.WebGLRenderer, cam: T.Camera) {
    void gl.compileAsync(this.particles, cam)
    yield
    void gl.compileAsync(this.near.mesh, cam)
    yield
    gl.initTexture(this.material.uniforms.atlas.value)
    yield
  }
  draw(gl: T.WebGLRenderer, cam: T.Camera, l: Lens, m: Moment, dpr: number) {
    if (m.inside < 0.001) return
    const { x, y, w, h } = aperture(l, m.opening)
    const base = Math.min(l.width * 0.089, l.height * 0.055, 46),
      t = m.current
    this.material.uniforms.bounds.value.set(l.width, l.height)
    this.material.uniforms.ratio.value = dpr
    this.material.uniforms.opacity.value = smooth(m.inside) * smooth(m.opening / 0.43)
    let i = 0
    const add = (u: number, v: number, s: number, kind: number, tone: number, spin: number, a: number) => {
      const edge = smooth((1.01 - Math.hypot(u * 0.973, v)) / 0.21)
      if (a * edge <= 0.01 || i >= n) return
      this.locations.setXYZ(i, x + w * u, y + h * v, s)
      this.palette.setXYZW(i++, kind, tone, spin, a * edge)
    }
    for (const d of this.dust) {
      const f = (d.y + t * d.speed) % 1
      const v = d.k * (0.39 - f * 1.48)
      const u = d.x + Math.sin(4 * f + d.swing) * 0.06
      if (f < 0.26) add(u, v, base * (0.06 + 0.17 * d.size), d.k > 0 ? 0 : 1, 0, d.swing + f, 0.47)
      else add(u, v, base * (0.16 + 0.4 * d.size), 2, d.k, d.swing, (0.24 + 0.51 * m.charged) * smooth((f - 0.26) * 12))
    }
    for (let j = this.pairs.length - 1; j >= 0; j--) {
      const pair = this.pairs[j]
      const age = (t * 0.35 * pair.speed + pair.when) % 1
      const { crystal: a, pellet: b, spark, transferred: k, opacity } = collision(pair, age)
      const s = base * pair.size
      const q = opacity * (j < 6 ? 1 : clamp((m.charged + m.updraft * 0.37) * 1.56, 0, 1))
      const rot = pair.twist + t * 0.68 + 1.3 * k
      add(a.x, a.y, s, 0, k, rot, q)
      add(b.x, b.y, s * 0.81, 1, -k, rot * -0.388, q)
      if (k > 0.01) {
        add(a.x + 0.022, a.y - 0.032, s * 0.78, 2, 1, 0, k * q)
        add(b.x - 0.024, b.y + 0.028, s * 0.8, 2, -1, 0, k * q)
      }
      if (spark > 0.01) add(pair.x, pair.y, s * 2.33, 3, 0, 0, spark * q * (m.calm ? 0.3 : 0.83))
    }
    this.buffer.setDrawRange(0, i)
    this.locations.needsUpdate = this.palette.needsUpdate = true
    gl.render(this.particles, cam)
    this.near.draw(gl, cam, l, m)
  }
  dispose() {
    this.buffer.dispose()
    this.material.uniforms.atlas.value.dispose()
    this.material.dispose()
    this.near.dispose()
  }
}

/** A close backlit head, viewed from behind, and the grasses beside it.
 * The strands are hinged at individual roots, so their lengths stay fixed.
 * This is an illustration of repulsion, not a warning that can be relied on. */
class StaticCharge {
  private geometry = new T.BufferGeometry()
  private material = new T.ShaderMaterial({
    transparent: true,
    depthTest: false,
    depthWrite: false,
    side: T.DoubleSide,
    uniforms: {
      anchor: { value: new T.Vector3() },
      frame: { value: new T.Vector2() },
      field: { value: 0 },
      weight: { value: 0 },
    },
    vertexShader: `
    uniform vec3 anchor;
    uniform vec2 frame;
    uniform float field;
    attribute vec4 blade;
    attribute vec3 pigment;
    varying vec3 color;
    void main(){
      float t=position.z;
      float a=mix(blade.x,blade.y,field)+blade.z*t*(1.-.84*field);
      vec2 p=position.xy+vec2(sin(a),-cos(a))*t*blade.w;
      gl_Position=vec4((anchor.xy+p*anchor.z)/frame*vec2(2.,-2.)+vec2(-1.,1.),0.,1.);
      color=pigment*(.69+.55*t+.71*t*t*field);
    }`,
    fragmentShader: `
    uniform float weight;
    varying vec3 color;
    void main(){gl_FragColor=vec4(color,weight);}
  `,
  })
  readonly mesh = new T.Mesh(this.geometry, this.material)
  constructor() {
    const p: number[] = [],
      v: number[] = [],
      c: number[] = [],
      idx: number[] = [],
      r = random(687)
    const strand = (
      x: number,
      y: number,
      a: number,
      d: number,
      bend: number,
      len: number,
      rad: number,
      tone: number,
      segments: number,
    ) => {
      for (let j = 0; j <= segments; j++) {
        const t = j / segments,
          k = p.length / 3,
          w = rad * (1 - 0.96 * t * t)
        for (const side of [-1, 1]) {
          p.push(x + w * side, y, t)
          v.push(a, d, bend, len)
          const l = tone * (side < 0 ? 0.72 : 1)
          c.push(0.75 * l, 0.875 * l, 1.03 * l)
        }
        if (j) idx.push(k - 2, k - 1, k, k, k - 1, k + 1)
      }
    }
    for (let j = 0; j < 134; j++) {
      const x = r() * 5 - 3.39
      if (Math.abs(x) < 1.07) continue
      strand(
        x,
        0.54 + r() * 0.212,
        (r() - 0.5) * 2.59,
        (r() - 0.5) * 0.62,
        (r() - 0.5) * 0.87,
        0.48 + r() * 0.8,
        0.007 + r() * 0.023,
        0.063 + r() * 0.061,
        4,
      )
    }
    // Contour of the observer at the edge of the frame, seen from just
    // behind the ear. A raised chin directs the eye towards the cloud.
    const shape = (outline: number[][], rgb: number[]) => {
      const path = outline.map(([x, y]) => new T.Vector2(x, y))
      const offset = p.length / 3
      for (const { x, y } of path) {
        p.push(x, y, 0)
        v.push(0, 0, 0, 0)
        const rim = Math.max(0, -x - 0.25) * 1.44
        c.push(rgb[0] * (0.68 + rim * 0.76), rgb[1] * (0.65 + rim * 0.72), rgb[2] * (0.75 + rim * 0.69))
      }
      for (const [a, b, d] of T.ShapeUtils.triangulateShape(path, [])) idx.push(a + offset, b + offset, d + offset)
    }
    shape(
      [
        [-0.5, -0.6],
        [-0.681, -0.491],
        [-0.741, -0.372],
        [-0.785, -0.279],
        [-0.76, -0.202],
        [-0.817, -0.156],
        [-0.952, -0.039],
        [-0.937, 0.001],
        [-0.841, 0.045],
        [-0.847, 0.091],
        [-0.885, 0.119],
        [-0.846, 0.15],
        [-0.86, 0.18],
        [-0.837, 0.214],
        [-0.811, 0.241],
        [-0.798, 0.343],
        [-0.758, 0.375],
        [-0.673, 0.392],
        [-0.419, 0.402],
        [-0.331, 0.451],
        [-0.282, 0.582],
        [-0.26, 1.9],
        [0.82, 2],
        [0.61, 0.115],
        [0.64, -0.499],
      ],
      [0.151, 0.117, 0.109],
    )
    shape(
      [
        [-0.513, 0.092],
        [-0.325, 0.141],
        [-0.02, -0.092],
        [0.4, 0.209],
        [0.459, 0.736],
        [-0.082, 0.613],
        [-0.299, 0.434],
        [-0.244, 0.334],
        [-0.325, 0.296],
      ],
      [0.069, 0.065, 0.072],
    )
    shape(
      [
        [-0.298, 0.11],
        [-0.29, -0.032],
        [-0.374, -0.064],
        [-0.447, -0.013],
        [-0.458, 0.059],
        [-0.386, 0.194],
        [-0.341, 0.208],
      ],
      [0.19, 0.128, 0.108],
    )
    shape(
      [
        [-0.64, 0.851],
        [-0.262, 0.524],
        [0.416, 0.514],
        [0.713, 0.831],
        [0.712, 2.18],
        [-0.814, 2.18],
      ],
      [0.099, 0.122, 0.161],
    )
    const edge = Array.from({ length: 64 }, (_, i) => {
      const a = -1.31 + (i / 63) * 3.43
      return [0.758 * Math.sin(a), -0.025 - 0.792 * Math.cos(a)]
    })
    shape(
      [
        ...edge,
        [0.424, 0.463],
        [0.312, 0.374],
        [0.132, 0.363],
        [-0.123, 0.269],
        [-0.248, 0.118],
        [-0.286, -0.036],
        [-0.39, -0.106],
        [-0.455, -0.021],
        [-0.486, 0.103],
        [-0.512, -0.068],
        [-0.54, -0.192],
        [-0.575, -0.307],
        [-0.73, -0.29],
      ],
      [0.046, 0.054, 0.074],
    )
    for (let j = 0; j < 798; j++) {
      const f = -1.22 + r() * 2.96
      const k = f < -0.73 ? -1 : 1
      const depth = r() * 0.213
      const x = Math.sin(f) * (0.745 - depth),
        y = -0.027 - Math.cos(f) * (0.776 - depth)
      const raised = r() < 0.32 && f > -0.96 && depth < 0.18
      const angle = f + k * (1.052 + 0.69 * r())
      const light = 0.37 + 0.63 * Math.max(0, -f + 0.4)
      strand(
        x,
        y,
        angle,
        raised ? f * 0.57 + (r() - 0.5) * 0.57 : angle,
        0.42 * k,
        0.071 + r() * (raised ? 0.635 : 0.262),
        0.0021 + r() * 0.0044,
        light * (raised ? 0.125 + r() * 0.197 : 0.079 + r() * 0.078),
        7,
      )
    }
    this.geometry.setAttribute('position', new T.Float32BufferAttribute(p, 3))
    this.geometry.setAttribute('blade', new T.Float32BufferAttribute(v, 4))
    this.geometry.setAttribute('pigment', new T.Float32BufferAttribute(c, 3))
    this.geometry.setIndex(idx)
    this.mesh.frustumCulled = false
  }
  draw(gl: T.WebGLRenderer, cam: T.Camera, l: Lens, m: Moment) {
    const { x, y, size } = crown(l.width, l.height),
      u = this.material.uniforms
    u.frame.value.set(l.width, l.height)
    u.anchor.value.set(x, y + (1 - m.inside) * size, size)
    u.weight.value = smooth(m.inside)
    u.field.value = smooth(m.charged)
    gl.render(this.mesh, cam)
  }
  dispose() {
    this.geometry.dispose()
    this.material.dispose()
  }
}
