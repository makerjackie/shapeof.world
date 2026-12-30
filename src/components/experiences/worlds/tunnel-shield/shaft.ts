import * as T from 'three'
import { randomSequence, type MeshSource } from './load'
import { finish, type Uniforms } from './finish'
import { lamps, rubble, TURN, clodGeometry } from './cut'
import { circle, part } from './drive'

// Fracture the diaphragm into a shared Voronoi partition. Neighbouring blocks
// meet exactly before the crack propagates. Every vertex rides its own slab.
function facets() {
  const rng = randomSequence(761)
  const points: number[] = [],
    centers: number[] = [],
    normals: number[] = [],
    phases: number[] = []
  const seeds = Array.from({ length: 169 }, (_, i) => {
    const a = 2.39996 * i + 0.101 * (rng() - 0.5),
      r = 3.53 * Math.sqrt((i + rng() * 0.861) / 169)
    return new T.Vector2(Math.cos(a) * r + 0.23 * (rng() - 0.5), Math.sin(a) * r + 0.26 * (rng() - 0.5))
  })
  const limit = Array.from(
    { length: 104 },
    (_, i) => new T.Vector2(Math.cos((i * circle) / 104) * 3.346, Math.sin((i * circle) / 104) * 3.346),
  )
  for (const c of seeds) {
    let poly = limit.slice()
    for (const b of seeds) {
      if (c === b || c.distanceToSquared(b) > 3.4) continue
      const n = b.clone().sub(c)
      const middle = b.clone().lerp(c, 0.5).dot(n)
      const next: T.Vector2[] = []
      poly.forEach((p, i) => {
        const q = poly[(i + 1) % poly.length]
        const u = n.dot(p) - middle,
          v = n.dot(q) - middle
        if (u <= 0) next.push(p)
        if (u > 0 !== v > 0) next.push(p.clone().lerp(q, u / (u - v)))
      })
      poly = next
    }
    if (poly.length < 3) continue
    const center = poly.reduce((a, p) => a.add(p), new T.Vector2()).divideScalar(poly.length)
    const dist = center.distanceTo(new T.Vector2(0.28, -0.4))
    const release = 0.839 + 0.487 * dist + 0.487 * rng() + center.x * 0.119
    const wobble = rng(),
      shade = rng()
    const add = (p: T.Vector2, x: number, a: number, b: number, d: number) => {
      points.push(x, p.x, p.y)
      centers.push(0.668, center.x, center.y)
      normals.push(a, b, d)
      phases.push(release, wobble, shade)
    }
    poly.forEach((p, i) => {
      const q = poly[(i + 1) % poly.length]
      const outward = q.clone().sub(p).normalize()
      add(center, 0.84 + 0.042 * wobble, 1, 0, 0)
      add(p, 0.831, 1, 0, 0)
      add(q, 0.831, 1, 0, 0)
      add(center, 0.522, -1, 0, 0)
      add(q, 0.522, -1, 0, 0)
      add(p, 0.522, -1, 0, 0)
      for (const [r, x] of [
        [p, 0.831],
        [q, 0.831],
        [q, 0.522],
        [p, 0.831],
        [p, 0.522],
        [q, 0.522],
      ] as const)
        add(r, x, 0, outward.y, -outward.x)
    })
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  geo.setAttribute('center', new T.Float32BufferAttribute(centers, 3))
  geo.setAttribute('normal', new T.Float32BufferAttribute(normals, 3))
  geo.setAttribute('phase', new T.Float32BufferAttribute(phases, 3))
  return geo
}

function diaphragm(time: T.IUniform, shared: Uniforms) {
  return new T.Mesh(
    facets(),
    new T.ShaderMaterial({
      uniforms: { time, grain: shared.grain },
      side: T.DoubleSide,
      vertexShader: `
      uniform float time;
      attribute vec3 center,phase;
      varying vec3 uvw,n;
      varying vec2 grainUV;
      varying float noise,age,open;
      mat2 rotation(float r){return mat2(cos(r),sin(r),-sin(r),cos(r));}
      void main(){
        age=max(0.,time-phase.x);
        noise=phase.z;
        open=smoothstep(.022+phase.x*.213,phase.x,time);
        float shrink=1.-open*.044-.254*smoothstep(.019,.367,age);
        float v=phase.y+.31;
        float floorY=-3.776+.238*phase.z;
        float impact=(v+sqrt(v*v+19.62*(center.y-floorY)))/9.81;
        float bounce=max(0.,age-impact);
        float travel=min(age,impact)+.125*(1.-exp(-5.1*bounce));
        float spin=travel+.032*sin(bounce*18.)*exp(-4.83*bounce);
        vec3 p=position-center;
        n=normal;
        p.yz*=shrink;
        p.xy*=rotation(spin*(phase.y-.27)*6.1);
        p.yz*=rotation(spin*(phase.z-.39)*5.74);
        n.xy*=rotation(spin*(phase.y-.27)*6.1);
        n.yz*=rotation(spin*(phase.z-.39)*5.74);
        p+=center;
        p.x+=travel*(.506+1.751*phase.y)+open*.145*phase.z;
        p.y+=min(age,impact)*(v-4.905*min(age,impact))+.192*abs(sin(17.*bounce))*exp(-5.762*bounce);
        p.z+=(phase.z-.41)*travel*1.46;
        uvw=position;
        // The fracture edges have depth. Give each side a length coordinate
        // along its edge so that the front texture cannot smear across it.
        grainUV=abs(normal.x)>.5?position.yz:
          vec2(dot(position.yz,vec2(-normal.z,normal.y)),position.x);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
      fragmentShader: `
      uniform sampler2D grain;
      uniform float time;
      varying vec3 uvw,n;
      varying vec2 grainUV;
      varying float noise,age,open;
      void main(){
        vec4 a=texture2D(grain,grainUV*.39);
        vec4 b=texture2D(grain,grainUV*.084);
        vec4 grit=texture2D(grain,grainUV*.783+a.ba*.017);
        float h=texture2D(grain,vec2(grainUV.y*.093,grainUV.x*.19+b.g*.026)).g;
        float facing=.45+.581*max(0.,dot(normalize(n+a.bga*.33-.17),vec3(.641,.72,.37)));
        float weather=clamp(.216+.516*b.g+.55*h+.344*a.r+.129*b.r,.28,1.39);
        float light=1.14-.436*smoothstep(1.71,3.38,length(uvw.zy+vec2(.27,-.45)));
        vec3 base=mix(vec3(.359,.294,.237),vec3(.592,.471,.349),smoothstep(.42,.86,h*.34+b.g));
        vec3 c=base*weather*light*facing;
        float pores=smoothstep(.68,.872,grit.g+.236*a.r);
        c*=.914+.311*(grit.r-.5)+.577*(a.g-.5)-.327*pores;
        c*=1.+open*(noise-.58)*.36;
        c+=vec3(1.,.623,.294)*.187*open*(1.-n.x);
        // Radial hairline fractures race out from the first contact. Light
        // catches the innermost lips just before the individual slabs fall.
        vec2 p=uvw.yz-vec2(.28,-.4);
        float r=length(p);
        float crease=atan(p.x,p.y)+.076*(b.g-.5)+.147*(a.g-.5)+.047*(grit.g-.5);
        float trace=abs(sin(crease*4.5+.66*sin(crease*2.+.44)+.21));
        float branch=abs(sin(crease*9.5+.32*sin(r*3.)+h*2.64));
        float lengthen=smoothstep(.061,.668,time-.19*r);
        float crack=min(trace,.048+branch);
        float wake=lengthen*(1.-smoothstep(.06,.42,age));
        float opening=(1.-smoothstep(.016,.066+open*.023,crack*r))*wake;
        c*=1.-.95*opening;
        float lightBehind=opening*(1.-smoothstep(.006,.034,trace*r))*smoothstep(.453,1.084,time-r*.093);
        c+=vec3(1.39,.91,.446)*(lightBehind+.361*opening*open);
        c+=vec3(1.,.663,.281)*wake*.147*exp(-.764*r*r);
        c*=.54+.46*smoothstep(-3.86,-2.869,uvw.y);
        gl_FragColor=vec4(c,1.);
      }`,
    }),
  )
}

export class Shaft {
  group = new T.Group()
  private wall: T.Mesh
  private clock = { value: 0 }
  private splinters: T.InstancedMesh
  private base: T.InstancedMesh
  private dust = new T.Group()
  private seed: number[][]
  constructor(mesh: MeshSource, u: Uniforms) {
    const m = finish(u, 'PIT')
    this.wall = diaphragm(this.clock, u)
    this.base = rubble(m)
    this.group.rotation.y = TURN
    this.splinters = new T.InstancedMesh(clodGeometry([146, 93, 53, 228]), m, 680)
    this.splinters.frustumCulled = false
    const rnd = randomSequence(6778)
    this.seed = Array.from({ length: 680 }, () => Array.from({ length: 6 }, rnd))
    const ray = new T.ShaderMaterial({
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
      uniforms: { clock: this.clock, grain: u.grain },
      vertexShader: `varying vec2 coord;
        void main(){
          coord=uv;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        }`,
      fragmentShader: `
        uniform float clock;
        uniform sampler2D grain;
        varying vec2 coord;
        void main(){
          vec2 p=coord-.5;
          float swirl=texture2D(grain,p*.31+vec2(clock*.026,.32-clock*.117)).g;
          float falloff=exp(-dot(p,p)*17.);
          float shaft=exp(-pow(abs((p.y-.23*p.x+.046)*10.),2.))*exp(-p.x*p.x*17.);
          falloff+=.318*shaft;
          float alpha=smoothstep(.56,1.662,clock)*(1.-smoothstep(2.43,4.74,clock));
          gl_FragColor=vec4(1.,.661,.337,falloff*alpha*(swirl*.469+.239));
        }`,
    })
    const plane = new T.PlaneGeometry(1, 1)
    for (const [x, y, z, w, h] of [
      [0.341, 0.69, 0.95, 4.6, 5.22],
      [0.321, 1.712, -0.431, 3.61, 4.46],
      [1.796, -2.49, -0.67, 9.68, 3.1],
    ]) {
      const sprite = new T.Mesh(plane, ray)
      sprite.rotation.y = 1.31
      sprite.position.set(x, y, z)
      sprite.scale.set(w, h, 1)
      this.dust.add(sprite)
    }
    this.group.add(mesh('pit', m), this.base, lamps(true), this.wall, this.splinters, this.dust)
  }
  update(t: number) {
    this.clock.value = t
    this.base.position.y = -1.956 * (1 - part(t, 1.31, 3.58))
    this.wall.visible = t < 5.56
    this.splinters.visible = t > 0.62 && t < 4.43
    this.dust.visible = t > 0.55 && t < 4.75
    if (!this.splinters.visible) return
    const p = new T.Object3D()
    for (let i = 0; i < this.seed.length; i++) {
      const [a, b, c, d, e, f] = this.seed[i],
        theta = circle * b,
        r = Math.sqrt(c) * 3.186
      const age = t - 0.723 - a * 1.235 - 0.228 * r
      const k = Math.max(0, age)
      const size = (0.017 + e * e * 0.079) * part(age, 0, 0.071) * (1 - part(age, 1.37, 1.83))
      p.position.set(
        0.804 + k * (0.58 + f * 3.16),
        Math.cos(theta) * r + k * d - 4.905 * k * k,
        Math.sin(theta) * r + (f - 0.5) * 2 * k,
      )
      p.scale.set(size * 1.428, size, size * 0.784)
      p.rotation.set(7 * e + age * 3, 5 * d + age * e * 14, 3 * f + age * 4)
      p.updateMatrix()
      this.splinters.setMatrixAt(i, p.matrix)
    }
    this.splinters.instanceMatrix.needsUpdate = true
  }
}
