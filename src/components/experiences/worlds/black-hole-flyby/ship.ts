/**
 * The spaceship, lit by the disc and the sky around it.
 * Mesh and textures: Eric Bruneton, black_hole_shader (BSD-3-Clause); see SOURCE.md.
 */
// fetched, not inlined: the page may not fetch data: addresses
import bumpsUrl from './assets/ship-bumps.png?url&no-inline'
import colourUrl from './assets/ship-colour.png?url&no-inline'
import metalUrl from './assets/ship-metal.png?url&no-inline'
import meshUrl from './assets/ship.gz?url&no-inline'
import type { GasView, V3 } from './engine'
import { makeProgram, makeTexture, unpack, useProgram, type Program } from './gl'

const HEAD = `#version 300 es
precision highp float; precision highp samplerCube;
`
const VS = HEAD + `
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec4 aT; layout(location=3) in vec2 aU; layout(location=4) in float aO;
uniform mat4 uM; out vec3 vP, vN, vT; out vec2 vU; out float vO;
void main(){ vP=aP; vN=aN; vT=aT.xyz; vU=aU; vO=aO; gl_Position=uM*vec4(aP,1.); }`

// Light comes from the picture of the surroundings, blurred to suit the roughness of the metal.
const FS = HEAD + `
in vec3 vP, vN, vT; in vec2 vU; in float vO; out vec4 o;
uniform vec3 uEye; uniform sampler2D uColour, uBumps, uMetal; uniform samplerCube uAround; uniform float uGain, uFlame, uLevels; uniform vec3 uLamp;
void main(){
  vec3 z=normalize(vN), x=normalize(vT), y=cross(z,x), b=texture(uBumps,vU).xyz*2.-1., n=normalize(b.x*x+b.y*y+b.z*z), v=normalize(uEye-vP);
  vec3 m=texture(uMetal,vU).rgb, c=pow(texture(uColour,vU).rgb,vec3(2.2)); float open=m.r*vO, rough=max(m.g,.12), nv=clamp(dot(n,v),.02,1.);
  vec3 f0=mix(vec3(.04),c,m.b), albedo=mix(c*.96,vec3(0.),m.b);
  vec3 soft=textureLod(uAround,n,uLevels-2.).rgb*.75+textureLod(uAround,n,uLevels-1.).rgb*.25;
  vec3 mirror=textureLod(uAround,reflect(-v,n),sqrt(rough)*(uLevels-2.2)).rgb;
  vec4 r=rough*vec4(-1.,-.0275,-.572,.022)+vec4(1.,.0425,1.04,-.04); float a=min(r.x*r.x,exp2(-9.28*nv))*r.x+r.y; vec2 ab=vec2(-1.04,1.04)*a+r.zw;   // Karis 2014
  vec3 light=albedo*soft+mirror*(f0*ab.x+ab.y);
  light+=uFlame*vec3(.32,.55,1.)*exp(-max(vP.z+2.1,0.)*2.2)*(.15+max(-n.z,0.))*(albedo+f0)*.8;
  // a faint lamp behind the camera, so the dark side still has a shape; not part of the physics
  float lamp=max(dot(n,uLamp),0.); light=light*uGain+(albedo+f0*.55)*vec3(.62,.72,.95)*(.05+.20*lamp*lamp)+f0*vec3(.8,.88,1.)*pow(max(dot(n,normalize(uLamp+v)),0.),mix(90.,8.,rough))*.35;
  o=vec4(light*open,1.); }`

const FLAME_VS = HEAD + `
uniform mat4 uM; out vec3 vP;
void main(){ int i=gl_VertexID; float a=float(i/2)/24.*6.2831853; vP=vec3(cos(a)*.62,sin(a)*.62,(i&1)==1?-2.1:-13.); gl_Position=uM*vec4(vP,1.); }`
const FLAME_FS = HEAD + `
in vec3 vP; out vec4 o; uniform vec3 uEye; uniform float uGain;
void main(){ vec3 d=normalize(vP-uEye); float a=dot(d.xy,d.xy), b=dot(uEye.xy,d.xy), q=b*b-a*(dot(uEye.xy,uEye.xy)-.3844); if(q<=0.) discard; q=sqrt(q);
  float t0=max((-b-q)/a,0.), t1=(-b+q)/a, za=(-2.1-uEye.z)/d.z, zb=(-13.-uEye.z)/d.z; t0=max(t0,min(za,zb)); t1=min(t1,max(za,zb)); if(t1<=t0) discard;
  float h=(t1-t0)/20.; vec3 s=vec3(0.);
  for(int i=0;i<20;i++){ vec3 p=uEye+d*(t0+(float(i)+.5)*h); float w=.09+.028*(-2.1-p.z), r2=dot(p.xy,p.xy)/(w*w), z=-2.1-p.z;
    float e=1.-smoothstep(5.,10.9,z); e*=e; s+=e*(exp(-r2)*exp(-z*.26)*vec3(.30,.55,1.)*2.4+exp(-r2*5.)*exp(-z*.6)*vec3(.9,.95,1.)*5.); }
  o=vec4(s*h*uGain,0.); }`

/** The mesh file keeps each number as the step from the one `stride` places before it, low bytes first. */
function unroll(bytes: Uint8Array) {
  const stride = bytes[0], count = (bytes.length - 1) / 4, values = new Uint32Array(count)
  for (let i = 0; i < count; i++) values[i] = (bytes[1 + i] | bytes[1 + count + i] << 8 | bytes[1 + 2 * count + i] << 16 | bytes[1 + 3 * count + i] << 24) + (i >= stride ? values[i - stride] : 0)
  return values
}

/** Where the ship is and how it lies, in the frame of the eye. `x`, `y`: spot on the screen (-1..1). */
export type Stand = { nose: V3; up: V3; x: number; y: number; away: number; engine: number }

const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const flip = (a: V3): V3 => [-a[0], -a[1], -a[2]]
const across = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
type Face = { f: V3; r: V3; u: V3 }
export type DrawAround = (target: WebGLFramebuffer, size: number, face: Face) => void

export class Ship {
  ready = false
  picture: WebGLTexture | null = null
  stand: Stand = { nose: [1, 0, 0], up: [0, 0, 1], x: .4, y: -.35, away: 22, engine: 1 }
  private readonly body: Program
  private readonly flame: Program
  private mesh: WebGLVertexArrayObject | null = null
  private count = 0
  private maps: WebGLTexture[] = []
  private readonly around: WebGLTexture
  private readonly faces: WebGLFramebuffer[] = []
  private readonly size: number
  private readonly levels: number
  private drawn = 0
  private W = 0; private H = 0
  private many: WebGLFramebuffer | null = null; private colour: WebGLRenderbuffer | null = null; private depth: WebGLRenderbuffer | null = null; private out: WebGLFramebuffer | null = null
  private wanted: { W: number; H: number } | null = null

  constructor(private readonly gl: WebGL2RenderingContext, private readonly empty: WebGLVertexArrayObject, small: boolean) {
    this.body = makeProgram(gl, 'ship', VS, FS)
    this.flame = makeProgram(gl, 'flame', FLAME_VS, FLAME_FS)
    this.size = small ? 64 : 128
    this.levels = Math.log2(this.size) + 1
    this.around = gl.createTexture()!
    gl.bindTexture(gl.TEXTURE_CUBE_MAP, this.around)
    gl.texStorage2D(gl.TEXTURE_CUBE_MAP, this.levels, gl.RGBA16F, this.size, this.size)
    gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
    gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    for (let i = 0; i < 6; i++) {
      const target = gl.createFramebuffer()!
      gl.bindFramebuffer(gl.FRAMEBUFFER, target)
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_CUBE_MAP_POSITIVE_X + i, this.around, 0)
      this.faces.push(target)
    }
  }

  async load() {
    const image = async (url: string) => { const answer = await fetch(url); if (!answer.ok) throw new Error(`${url}: ${answer.status}`); return createImageBitmap(await answer.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }) }
    const [packed, ...images] = await Promise.all([unpack(meshUrl), image(colourUrl), image(bumpsUrl), image(metalUrl)])
    const gl = this.gl
    if (gl.isContextLost()) return
    const data = unroll(new Uint8Array(packed)), [floats, indices] = data
    this.mesh = gl.createVertexArray()!
    gl.bindVertexArray(this.mesh)
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data.buffer, 8, floats), gl.STATIC_DRAW)
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, data.subarray(2 + floats, 2 + floats + indices), gl.STATIC_DRAW)
    ;[[3, 0], [3, 12], [4, 24], [2, 40], [1, 48]].forEach(([n, at], i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 52, at) })
    gl.bindVertexArray(this.empty)
    this.count = indices
    this.maps = images.map(picture => {
      const map = makeTexture(gl, picture.width, picture.height, { format: gl.RGBA8, levels: 9, wrapS: gl.REPEAT })
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, picture)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT)
      gl.generateMipmap(gl.TEXTURE_2D)
      return map
    })
    this.ready = true
  }

  resize(W: number, H: number) { this.wanted = { W, H } }

  private makeRoom() {
    if (!this.wanted || (this.wanted.W === this.W && this.wanted.H === this.H)) return
    const gl = this.gl, { W, H } = this.wanted
    this.W = W; this.H = H; this.wanted = null
    if (this.many) { gl.deleteFramebuffer(this.many); gl.deleteFramebuffer(this.out); gl.deleteRenderbuffer(this.colour); gl.deleteRenderbuffer(this.depth); gl.deleteTexture(this.picture) }
    const samples = Math.min(4, gl.getParameter(gl.MAX_SAMPLES) as number)
    this.many = gl.createFramebuffer(); this.out = gl.createFramebuffer(); this.colour = gl.createRenderbuffer(); this.depth = gl.createRenderbuffer()
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.many)
    gl.bindRenderbuffer(gl.RENDERBUFFER, this.colour); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.RGBA16F, W, H)
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, this.colour)
    gl.bindRenderbuffer(gl.RENDERBUFFER, this.depth); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.DEPTH_COMPONENT24, W, H)
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, this.depth)
    this.picture = makeTexture(gl, W, H)
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.out)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.picture, 0)
  }

  /** The three axes of the ship: across, over, towards the nose. */
  private axes() {
    const z = this.stand.nose, k = dot(this.stand.up, z), raw: V3 = [this.stand.up[0] - z[0] * k, this.stand.up[1] - z[1] * k, this.stand.up[2] - z[2] * k], l = Math.hypot(...raw) || 1
    const y: V3 = [raw[0] / l, raw[1] / l, raw[2] / l]
    return { x: across(y, z), y, z }
  }

  /** Renews one side of the surroundings per frame; all six the first time. */
  reflect(draw: DrawAround) {
    const { x, y, z } = this.axes(), gl = this.gl
    const sides: Face[] = [{ f: x, r: flip(z), u: flip(y) }, { f: flip(x), r: z, u: flip(y) }, { f: y, r: x, u: z }, { f: flip(y), r: x, u: flip(z) }, { f: z, r: x, u: flip(y) }, { f: flip(z), r: flip(x), u: flip(y) }]
    for (let k = this.drawn ? 1 : 6; k > 0; k--) { const i = this.drawn++ % 6; draw(this.faces[i], this.size, sides[i]) }
    gl.bindTexture(gl.TEXTURE_CUBE_MAP, this.around)
    gl.generateMipmap(gl.TEXTURE_CUBE_MAP)
  }

  /** Forget the surroundings: the ship is somewhere else now. */
  cut() { this.drawn = 0 }

  draw(view: GasView, aspect: number, gain: number) {
    this.makeRoom()
    const gl = this.gl, { stand } = this, { x, y, z } = this.axes(), tx = view.tanY * aspect, ty = view.tanY, near = 1, far = 200
    const px = (stand.x - view.shift[0]) * tx, py = (stand.y - view.shift[1]) * ty, l = stand.away / Math.hypot(px, py, 1)
    const eye = (i: 0 | 1 | 2) => (view.f[i] + view.r[i] * px + view.u[i] * py) * l, at: V3 = [eye(0), eye(1), eye(2)]
    const column = (a: V3, w: number) => { const d = dot(a, view.f); return [dot(a, view.r) / tx + view.shift[0] * d, dot(a, view.u) / ty + view.shift[1] * d, (far + near) / (far - near) * d - w * 2 * far * near / (far - near), d] }
    const matrix = new Float32Array([...column(x, 0), ...column(y, 0), ...column(z, 0), ...column(at, 1)])
    const over: V3 = [view.u[0] * .7 - view.f[0] * .6 - view.r[0] * .4, view.u[1] * .7 - view.f[1] * .6 - view.r[1] * .4, view.u[2] * .7 - view.f[2] * .6 - view.r[2] * .4], lamp = [dot(over, x), dot(over, y), dot(over, z)]
    const shared = { uM: matrix, uEye: [-dot(at, x), -dot(at, y), -dot(at, z)], uGain: gain }
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.many)
    gl.viewport(0, 0, this.W, this.H)
    gl.clearColor(0, 0, 0, 0)
    gl.enable(gl.DEPTH_TEST)
    gl.depthMask(true)
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
    useProgram(gl, this.body, { ...shared, uColour: this.maps[0], uBumps: this.maps[1], uMetal: this.maps[2], uAround: this.around, uFlame: stand.engine, uLevels: this.levels, uLamp: lamp })
    gl.bindVertexArray(this.mesh)
    gl.drawElements(gl.TRIANGLES, this.count, gl.UNSIGNED_INT, 0)
    gl.bindVertexArray(this.empty)
    if (stand.engine > .01) {
      gl.depthMask(false); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.enable(gl.CULL_FACE); gl.cullFace(gl.FRONT)
      useProgram(gl, this.flame, { ...shared, uGain: stand.engine })
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 50)
      gl.disable(gl.CULL_FACE); gl.disable(gl.BLEND); gl.depthMask(true)
    }
    gl.disable(gl.DEPTH_TEST)
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.many)
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.out)
    gl.blitFramebuffer(0, 0, this.W, this.H, 0, 0, this.W, this.H, gl.COLOR_BUFFER_BIT, gl.NEAREST)
  }
}
