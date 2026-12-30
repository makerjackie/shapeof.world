import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

export type Point = [number, number, number]
export const v = (p: Point) => new T.Vector3(...p)
export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x))
export const fade = (x: number, a = 0, b = 1) => T.MathUtils.smoothstep(x, a, b)
export const lerp = T.MathUtils.lerp
export const tau = Math.PI * 2
export const surface = (color: number, metalness = .22, roughness = .48) =>
  new T.MeshStandardMaterial({color, metalness, roughness})
export const light = (color: number) => new T.MeshBasicMaterial({color, toneMapped: false})

// One draw for the fixed finishes of a rigid part. Colour stays linear and
// every face keeps its own metalness and roughness, including the cut edges.
export function fixedFinish() {
  const paint = new T.MeshStandardMaterial({vertexColors:true})
  paint.onBeforeCompile = shader => {
    const varying = 'varying vec2 finishMR;\n'
    shader.vertexShader = varying + shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n finishMR = uv;')
    shader.fragmentShader = varying + shader.fragmentShader
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = finishMR.x;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = finishMR.y;')
  }
  return paint
}

export function bakeFinish(result:T.BufferGeometry, material:T.MeshStandardMaterial) {
  const n = result.getAttribute('position').count
  const ao = result.getAttribute('color')
  const rgb = new T.Uint16BufferAttribute(n*3,3,true)
  const mr = new T.Uint8BufferAttribute(n*2,2,true)
  const {r,g,b} = material.color
  for (let i=0;i<n;i++) {
    const contact=ao?.getX(i)??1
    rgb.setXYZ(i,r*contact,g*contact,b*contact)
    mr.setXY(i,material.metalness,material.roughness)
  }
  result.setAttribute('color',rgb)
  result.setAttribute('uv',mr)
}

/** Each rigid part is batched independently, so a moving lid never takes a cell with it. */
export class Bench {
  private stock = new Map<T.Material, Map<T.BufferGeometry, T.Matrix4[]>>()
  private forms = new Map<string, T.BufferGeometry>()
  constructor(readonly group: T.Group = new T.Group()) {}

  private shape(key: string, build: () => T.BufferGeometry) {
    let g = this.forms.get(key)
    if (!g) { g = build(); this.forms.set(key, g) }
    return g
  }

  add(g: T.BufferGeometry, m: T.Material, at: Point = [0,0,0], angles: Point | T.Quaternion = [0,0,0], scale: Point = [1,1,1]) {
    let bin = this.stock.get(m)
    if (!bin) { bin = new Map(); this.stock.set(m, bin) }
    let copies = bin.get(g)
    if (!copies) { copies = []; bin.set(g, copies) }
    const q = angles instanceof T.Quaternion ? angles : new T.Quaternion().setFromEuler(new T.Euler(...angles))
    copies.push(new T.Matrix4().compose(v(at), q, v(scale)))
    return this
  }

  box(m: T.Material, at: Point, size: Point, radius = 0, turn?: Point, cuts = 1) {
    if (radius <= 0) return this.add(this.shape('box', () => new T.BoxGeometry()), m, at, turn, size)
    const form = this.shape('r' + [size, radius, cuts].join(), () => new RoundedBoxGeometry(...size, cuts, radius))
    return this.add(form, m, at, turn)
  }
  drum(m: T.Material, at: Point, r: number, h: number, turn?: Point, edges = 18, upper = 1) {
    const form = this.shape('d' + [edges, upper].join(), () => new T.CylinderGeometry(upper, 1, 1, edges))
    return this.add(form, m, at, turn, [r,h,r])
  }
  bar(m: T.Material, from: Point, to: Point, r: number, edges = 10) {
    const d = v(to).sub(v(from))
    const q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0), d.clone().normalize())
    return this.add(this.shape('d' + [edges, 1].join(), () => new T.CylinderGeometry(1,1,1,edges)), m,
      v(from).lerp(v(to),.5).toArray(), q, [r, d.length(), r])
  }
  wire(m: T.Material, path: Point[], r: number, slices = 24, edges = 8, loop = false) {
    return this.add(new T.TubeGeometry(new T.CatmullRomCurve3(path.map(v), loop),slices,r,edges,loop),m)
  }
  ring(m: T.Material, at: Point, r: number, tube: number, turn?: Point, slices = 36, edges = 8) {
    return this.add(this.shape('t' + [r,tube,slices,edges].join(), () => new T.TorusGeometry(r,tube,edges,slices)), m, at, turn)
  }
  /** Only opt in for plain, fixed surfaces. Temperature colours, moving
   * covers and programmable finishes need their own materials. */
  finish(name: string, mode: 'fixed' | 'separate' = 'separate') {
    const fixed: T.BufferGeometry[] = []
    for (const [material, bin] of this.stock) {
      const parts: T.BufferGeometry[] = []
      for (const [form, matrices] of bin) {
        if (matrices.length >= 28 && form.getAttribute('position').count >= 30) {
          const instances = new T.InstancedMesh(form, material, matrices.length)
          matrices.forEach((matrix,i) => instances.setMatrixAt(i,matrix))
          this.group.add(instances)
          continue
        }
        for (const matrix of matrices) {
          const part = form.index ? form.toNonIndexed() : form.clone()
          part.deleteAttribute('uv')
          parts.push(part.applyMatrix4(matrix))
        }
      }
      if (!parts.length) continue
      const result = parts.length > 1 ? mergeGeometries(parts) : parts[0]
      if (mode === 'fixed' && material instanceof T.MeshStandardMaterial && material.envMapIntensity === 1) {
        bakeFinish(result,material)
        fixed.push(result)
      } else this.group.add(new T.Mesh(result,material))
      if (parts.length > 1) for (const part of parts) part.dispose()
    }
    if (fixed.length) {
      this.group.add(new T.Mesh(mergeGeometries(fixed),fixedFinish()))
      for (const part of fixed) part.dispose()
    }
    this.stock.clear()
    this.forms.clear()
    this.group.name = name
    return this.group
  }
}

export function alloy() {
  return {
    structure:surface(0x52616b,.73,.38), black:surface(0x161f27,.36,.45),
    rubber:surface(0x10151c,.03,.7), graphite:surface(0x283039,.62,.37),
    steel:surface(0x93a0a9,.84,.28), aluminium:surface(0xc7ccd0,.76,.31),
    chrome:surface(0xe1edf3,.92,.19), copper:surface(0xdc8042,.79,.25),
    signal:surface(0xee5807,.1,.33), insulator:surface(0x1a333f,.31,.39),
    blue:surface(0x256e86,.32,.32), red:surface(0xb83f23,.25,.4),
  }
}

export const up: Point = [Math.PI/2,0,0]
export const side: Point = [0,0,Math.PI/2]

/** The flow highlight travels the actual pipe spline, with a smooth tail. */
export function tracer(points: Point[], radius: number, tint = 0x81edff, periods = 5) {
  const path = new T.CatmullRomCurve3(points.map(v))
  const material = new T.ShaderMaterial({
    uniforms: { shift:{value:0}, strength:{value:0}, tint:{value:new T.Color(tint)}, periods:{value:periods} },
    transparent:true, blending:T.AdditiveBlending, depthWrite:false, toneMapped:false,
    vertexShader:`
      varying vec2 pipe;
      void main() {
        pipe = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec2 pipe;
      uniform float shift, strength, periods;
      uniform vec3 tint;
      void main() {
        float u = fract(pipe.x*periods - shift);
        float spark = smoothstep(.42,.94,u) * (1. - smoothstep(.94,1.,u));
        gl_FragColor = vec4(tint * (1. + spark*.38), strength * (.16+.84*spark));
        #include <colorspace_fragment>
      }`,
  })
  const mesh = new T.Mesh(new T.TubeGeometry(path, Math.max(24,points.length*6), radius, 8),material)
  mesh.renderOrder = 4
  mesh.raycast = () => {}
  function set(phase: number, value: number, color = tint) {
    mesh.visible = value > .003
    material.uniforms.shift.value = phase
    material.uniforms.strength.value = clamp(value)
    material.uniforms.tint.value.setHex(color)
  }
  return {mesh,set}
}

/**
 * A travelling chevron can stay visible over both dark castings and bright
 * sheet metal. The strip faces the eye as it follows a real model-space route.
 * Position along it encodes energy direction, never the speed of electrons.
 */
export function energyTrace(points:Point[],width:number,repeats:number) {
  const route=new T.CatmullRomCurve3(points.map(v))
  const count=Math.max(36,points.length*9)
  const position:number[]=[], tangent:number[]=[], coords:number[]=[], index:number[]=[]
  for(let i=0;i<=count;i++) {
    const u=i/count
    const p=route.getPointAt(u), t=route.getTangentAt(u)
    for(const side of [-1,1]){
      position.push(p.x,p.y,p.z)
      tangent.push(t.x,t.y,t.z)
      coords.push(u,side)
    }
    const k=2*i
    if(i)index.push(k-2,k-1,k,k,k-1,k+1)
  }
  const geometry=new T.BufferGeometry()
  geometry.setIndex(index)
  geometry.setAttribute('position',new T.Float32BufferAttribute(position,3))
  geometry.setAttribute('along',new T.Float32BufferAttribute(tangent,3))
  geometry.setAttribute('uv',new T.Float32BufferAttribute(coords,2))
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,toneMapped:false,side:T.DoubleSide,forceSinglePass:true,
    uniforms:{width:{value:width},shift:{value:0},repeats:{value:repeats},strength:{value:0},
      reverse:{value:1},tint:{value:new T.Color(0xffae33)}},
    vertexShader:`
      attribute vec3 along;
      varying vec2 route;
      uniform float width;
      void main(){
        vec4 eye=modelViewMatrix*vec4(position,1.);
        vec3 axis=mat3(modelViewMatrix)*along;
        vec3 normal=cross(axis,eye.xyz);
        eye.xyz+=normal/max(.000001,length(normal))*width*uv.y;
        route=uv;
        gl_Position=projectionMatrix*eye;
      }`,
    fragmentShader:`
      varying vec2 route;
      uniform float shift, repeats, reverse, strength;
      uniform vec3 tint;
      void main() {
        float across=abs(route.y);
        float t=route.x*repeats-shift;
        float arrow=fract(t*reverse+across*.215);
        float feather=min(.12,.55*fwidth(t)+.007);
        float mark=smoothstep(.56-feather,.56+feather,arrow)*(1.-smoothstep(.91-feather,.91+feather,arrow));
        float mask=1.-smoothstep(.75,1.,across);
        float rim=1.-smoothstep(.49,.67,across);
        float center=1.-smoothstep(.15,.36,across);
        vec3 dark=vec3(.004,.012,.019);
        vec3 pulse=mix(tint,tint*.69+vec3(.31),mark*.7+center*.3);
        vec3 rgb=mix(dark,pulse,rim*(.22+.78*mark)+center*.26);
        float cap=smoothstep(.0,.014,min(route.x,1.-route.x));
        gl_FragColor=vec4(rgb,mask*cap*strength*(.81+.19*mark));
        #include <colorspace_fragment>
      }`,
  })
  const mesh=new T.Mesh(geometry,material)
  mesh.raycast=()=>{}
  mesh.renderOrder=6
  function set(phase:number,level:number,back=false,color=back?0x2ffeb2:0xffaa21) {
    mesh.visible=level>.003
    material.uniforms.strength.value=clamp(level)
    material.uniforms.shift.value=phase
    material.uniforms.reverse.value=back?-1:1
    material.uniforms.tint.value.setHex(color)
  }
  return {mesh,set}
}
