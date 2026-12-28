import * as T from 'three'
import { DX, NX, NY, X0, Y0, Z0, occlusal } from './anatomy'
import { clamp, mix, pitCenter, pitRadius, ramp, square, type Part } from './model'
import { cutLine, studio, tissueMaterial, type TissueUniforms } from './tissues'

const TAU = Math.PI * 2

/** A surface of revolution, including noncircular sections and helical threads. */
function rings(steps: number, bands: number, sample: (theta: number, j: number) => number[]) {
  const geo = new T.BufferGeometry()
  const pos: number[] = [],
    indices: number[] = []
  for (let j = 0; j <= bands; j++) {
    for (let i = 0; i < steps; i++) {
      pos.push(...sample((TAU * i) / steps, j))
      const a = j * steps + i,
        b = j * steps + ((i + 1) % steps)
      if (j < bands) indices.push(a, b, a + steps, b, b + steps, a + steps)
    }
  }
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}
const point = (a: number, r: number, y: number) => [Math.sin(a) * r, y, Math.cos(a) * r]
function turn(profile: [number, number][], resolution = 80) {
  return rings(resolution, profile.length - 1, (a, j) => point(a, ...profile[j]))
}

function casing(profile: [number, number][], spread = 0) {
  return rings(112, profile.length - 1, (theta, j) => {
    const [radius, height] = profile[j]
    const a = Math.sin(theta),
      b = Math.cos(theta)
    const r = (radius + spread) / Math.pow(Math.pow(Math.abs(a), 2.82) + Math.pow(Math.abs(b), 2.82), 1 / 2.82)
    const x = a * r - 0.085,
      z = b * r * 0.93 - 0.11
    return [x, height + ramp(2.1, 4.25, height) * (0.145 * Math.cos(2.51 * x) - 0.12 * Math.cos(2.53 * z)), z]
  })
}

function alloy(u: TissueUniforms, pigment: string, gloss: number, highlightId: number, kind = 'tooth') {
  return new T.ShaderMaterial({
    uniforms: {
      ...u,
      tint: { value: new T.Color(pigment).convertLinearToSRGB() },
      spec: { value: gloss },
      id: { value: highlightId },
      /** How far the piece still stands proud of the section. */
      clip: { value: 9 },
    },
    defines: kind === 'metal' ? { METAL: 1 } : kind === 'resin' ? { RESIN: 1 } : kind === 'core' ? { CORE: 1 } : {},
    side: T.DoubleSide,
    vertexShader: `
      varying vec3 vN,vPos,vV;
      void main(){
        vPos=position;
        vN=mat3(modelMatrix)*normal;
        vec4 world=modelMatrix*vec4(position,1.);
        vV=cameraPosition-world.xyz;
        gl_Position=projectionMatrix*viewMatrix*world;
      }`,
    fragmentShader: `
      varying vec3 vN,vPos,vV;
      uniform float spec,id,uHover,uCut,uCure,clip;
      uniform vec3 tint;
      uniform sampler2D grain;
      float sat(float x){return clamp(x,0.,1.);}
      ${studio}
      ${cutLine}
      void main() {
        vec3 p=vPos,n=normalize(vN),v=normalize(vV);
        #ifdef RESIN
          if(p.z>cutAt(p.xy)+clip)discard;
        #endif
        if(dot(n,v)<0.)n=-n;
        vec3 micro=speckle(p,.39);
        vec3 base=tint+.021*micro.r+.022*speckle(p,.018).y;
        #ifdef RESIN
          // Built up like the tooth around it: a dense body under a clearer top.
          base*=mix(vec3(.985,.93,.83),vec3(1.,1.,.985),smoothstep(3.9,5.,p.y));
        #endif
        vec3 color=lightbox(normalize(n+micro*.018),v,base,spec,1.);
        #ifdef METAL
          vec3 r=reflect(-v,n);
          float a=atan(r.x,r.z);
          float sweep=.67+.13*sin(6.*a)+.16*sin(3.*a+1.1)+.081*sin(14.*a);
          float band=smoothstep(-.28,.18,r.y)-smoothstep(.19,.48,r.y);
          float thread=.014*fineLines(p.y*132.+.9*sin(p.x*3.5));
          color=mix(color,base*(sweep+.23*band+.21*max(.0,r.y))+.082*micro.g+thread,.72);
          color+=panel(r,normalize(vec3(-.45,.63,.83)),vec2(.24,.73),.15)*.24;
          color*=.79+.21*smoothstep(-.66,.05,n.y);
        #endif
        #ifdef CORE
          color*=.67+.33*smoothstep(.24,1.16,p.y);
        #endif
        #ifdef RESIN
          float grazing=1.-sat(dot(n,v));
          // The paste scatters light, so its shaded side stays ivory, never steel grey.
          color=mix(color,base*(.80+.20*smoothstep(-.4,.9,n.y+.5*n.z)),.62);
          color+=vec3(.05,.045,.034)*grazing*grazing;
          color=curing(color,p,uCure);
        #endif
        gl_FragColor=vec4(highlight(color,id),1.);
      }`,
  })
}

function tag<G extends T.BufferGeometry, M extends T.Material>(geometry: G, material: M, part: Part) {
  const mesh = new T.Mesh(geometry, material)
  mesh.userData.part = part
  return mesh
}

/** Interior of a carious lesion or a cleaned access. The shading cut and
 * this surface have the same changing mouth, depth and rounded floor. */
export function cavity(u: TissueUniforms) {
  const g = rings(64, 48, () => [0, 0, 0])
  const wall = tag(g, tissueMaterial(u, 'well'), 'lesion')
  const attr = g.getAttribute('position')
  wall.frustumCulled = false
  let last = ''
  function update() {
    const access = u.uAccess.value,
      lesion = u.uLesion.value
    wall.visible = access > 0 || u.uDamage.value >= 0.33
    if (!wall.visible) return
    const key = access + ':' + u.uDamage.value.toFixed(4)
    if (key === last) return
    last = key
    const depth = access === 2 ? 5.48 : access === 1 ? 2.9 : lesion.z * 0.73
    for (let j = 0; j <= 48; j++) {
      const d = depth * (1 - square(j / 48)) - 2.24 * square(j / 48)
      const center = pitCenter(d, access)
      for (let i = 0; i < 64; i++) {
        const a = (TAU * i) / 64
        const radius = pitRadius(a, d, depth, access, lesion.y, lesion.w)
        attr.setXYZ(j * 64 + i, center.x + (Math.sin(a) * radius) / 0.9, 5.38 - d, center.z + (Math.cos(a) * radius) / 1.11)
      }
    }
    attr.needsUpdate = true
    g.computeVertexNormals()
    const normals = g.getAttribute('normal')
    for (let i = 0; i < normals.count; i++) normals.setXYZ(i, -normals.getX(i), -normals.getY(i), -normals.getZ(i))
    g.computeBoundingSphere()
  }
  return { wall, update }
}

/** The upper surface is sampled from the original furrow. Tooth-coloured,
 * so the seated filling is told apart by its seam and its label. */
export function filling(u: TissueUniforms, endo = false) {
  const depth = endo ? 5.48 : 2.9
  const g = rings(80, 41, (a, j) => {
    const side = j < 24,
      d = side ? depth * (1 - square(j / 24)) : 0
    const r = pitRadius(a, d, depth, endo ? 2 : 1, 0, 0) * (side ? 1 : Math.max(0.0001, (41 - j) / 17)) + (j <= 24 ? 0.035 * ramp(0.5, 0, d) : 0)
    const x = -0.46 + (Math.sin(a) * r) / 0.9,
      z = 0.1 + (Math.cos(a) * r) / 1.11
    const surface = occlusal(x, z).height
    const y = side ? 5.38 - d + ramp(1.18, 0, d) * (surface - 5.38) : surface
    return [x, y + 0.017, z]
  })
  return tag(g, alloy(u, '#f0e6d2', 0.72, 9, 'resin'), 'resin')
}

/** Match the ledge to the real, slightly asymmetric section of the neck. */
function marginAt(u: TissueUniforms, a: number) {
  const field = u.volume.value.image.data as Uint8Array
  const x = Math.sin(a),
    z = Math.cos(a)
  const j = (0.32 - Y0) / DX,
    y0 = Math.floor(j)
  let lo = 3.7,
    hi = 5.99
  for (let i = 0; i < 11; i++) {
    const r = (lo + hi) * 0.5
    const px = (r * x - 0.085 - X0) / DX,
      pz = (r * z - 0.11 - Z0) / DX
    const ix = Math.floor(px),
      iz = Math.floor(pz)
    const idx = 4 * (ix + y0 * NX + iz * NX * NY)
    const row = (m: number) => mix(field[m], field[m + 4], px - ix)
    const plane = (m: number) => mix(row(m), row(m + NX * 4), j - y0)
    if (mix(plane(idx), plane(idx + NX * NY * 4), pz - iz) < 127.5) lo = r
    else hi = r
  }
  return lo
}
function margin(u: TissueUniforms, inside: number, height: number) {
  return rings(160, 2, (a, j) => {
    const x = Math.sin(a),
      z = Math.cos(a)
    const r =
      j === 0
        ? marginAt(u, a) + 0.013
        : inside / Math.pow(Math.pow(Math.abs(x), 2.82) + Math.pow(Math.abs(z), 2.82), 1 / 2.82)
    return [r * x - 0.085, j === 2 ? height : 0.318, r * z * (j === 0 ? 1 : 0.93) - 0.11]
  })
}

/** Fitted all-ceramic shell: the underside is hollow. The prepared natural
 * tooth and the metal abutment have different matching intaglio surfaces. */
export function restoration(u: TissueUniforms, exterior: T.BufferGeometry, implant: boolean) {
  const crown = new T.Group()
  const outer = tag(exterior, tissueMaterial(u, 'ceramic'), 'porcelain')
  const profile: [number, number][] = [
    [4.31, 0.286],
    [4.28, 0.38],
    [4.12, 0.44],
    [3.86, 0.59],
    [3.68, 0.86],
    [3.2, 3.86],
    [3.12, 4.02],
    [2.98, 4.12],
    [2.68, 4.13],
    [2.27, 4.17],
    [1.72, 4.07],
    [1, 4.12],
    [0.54, 4.14],
    [0.001, 4.14],
  ]
  const innerMat = alloy(u, '#9fb5ba', 0.23, 12)
  const inner = tag(
    implant
      ? turn([
          [4.32, 0.32],
          [2.63, 0.32],
          [2.12, 0.4],
          [1.93, 0.63],
          [1.58, 1.28],
          [1.38, 4.08],
          [0.001, 4.1],
        ])
      : casing(profile.slice(2), 0.072),
    innerMat,
    'porcelain',
  )
  // The shell is clipped at the margin. Seal the annular ledge to the bore.
  const ledge = tag(margin(u, implant ? 1.94 : 4.13, 0.506), innerMat, 'porcelain')
  crown.add(outer, inner, ledge)
  const core = tag(casing([[0.001, 0.287], ...profile]), alloy(u, '#e7c898', 0.28, 11, 'core'), 'stump')
  core.add(tag(margin(u, 4.15, 0.385), core.material, 'stump'))
  return { crown, core }
}

export function implantParts(u: TissueUniforms) {
  const fixture = new T.Group(),
    abutment = new T.Group()
  const titanium = alloy(u, '#b7c7d4', 0.98, 13, 'metal')
  const machined = alloy(u, '#d3c09f', 0.95, 14, 'metal')
  // True helices, a tapered apical end and a separate machined collar.
  const threads = rings(88, 308, (a, j) => {
    const t = j / 308,
      y = mix(-13.5, -2.25, t)
    const phase = (y + 13.5) / 0.837 - a / TAU
    const h = phase - Math.floor(phase)
    const groove = (ramp(0.054, 0.324, h) - ramp(0.464, 0.923, h)) * 0.374
    const r = 1.18 + 0.676 * ramp(0, 0.63, t) + groove * ramp(0, 0.106, t) * ramp(1, 0.951, t)
    const notch = 0.22 * ramp(0.4, 0.0, t) * Math.pow(Math.max(0, Math.cos(a * 3 - t * 6.42)), 12)
    return point(a, r - notch, y)
  })
  fixture.add(
    tag(threads, titanium, 'fixture'),
    tag(
      turn([
        [0.001, -13.92],
        [0.5, -13.87],
        [0.92, -13.72],
        [1.18, -13.5],
      ]),
      titanium,
      'fixture',
    ),
    tag(
      turn([
        [1.85, -2.251],
        [2.04, -2.22],
        [2.09, -2.15],
        [2.09, -1.99],
        [1.97, -1.97],
        [1.97, -1.88],
        [2.07, -1.85],
        [2.07, -1.48],
        [1.98, -1.42],
        [1.39, -1.42],
        [1.27, -1.49],
        [1.19, -3.16],
        [0.001, -3.21],
      ]),
      titanium,
      'fixture',
    ),
  )
  abutment.add(
    tag(
      turn([
        [0.001, -3.14],
        [1.11, -3.14],
        [1.24, -1.43],
        [1.84, -1.4],
        [1.9, -1.25],
        [1.79, -1.08],
        [1.78, -0.63],
        [2.09, 0.03],
        [2.12, 0.24],
        [2.03, 0.34],
        [1.68, 0.44],
        [1.56, 0.56],
        [1.29, 3.72],
        [1.21, 3.87],
        [0.76, 3.87],
        [0.68, 3.76],
        [0.68, 2.93],
      ]),
      machined,
      'abutment',
    ),
    tag(
      turn(
        [
          [0.694, 2.9],
          [0.694, 3.51],
          [0.001, 3.51],
        ],
        6,
      ),
      titanium,
      'abutment',
    ),
  )
  return { fixture, abutment }
}

/** An exploded assembly, not a timeline of surgery or healing. */
export function assembly(t: number) {
  return {
    fixture: 2.56 * (1 - ramp(0, 0.4, t)),
    abutment: 6.72 * (1 - ramp(0.19, 0.68, t)),
    cap: 11.7 * (1 - ramp(0.48, 1, t)),
    spin: clamp(t / 0.4) * TAU,
  }
}

/** The tip of a curing lamp: a glass guide in a dark sleeve. It comes down
 * over the crown only while the filling is being set. */
export function curingLamp(u: TissueUniforms) {
  const lamp = new T.Group()
  const path = new T.CatmullRomCurve3([
    new T.Vector3(0, 0, 0),
    new T.Vector3(0, 2.4, 0),
    new T.Vector3(0.5, 5.2, -0.7),
    new T.Vector3(2.4, 8.6, -2.9),
    new T.Vector3(5.6, 11.4, -6.4),
  ])
  const material = new T.ShaderMaterial({
    uniforms: { uCure: u.uCure, grain: u.grain, uHover: u.uHover },
    vertexShader: `
      varying vec3 vN,vV; varying vec2 vUv;
      void main(){
        vUv=uv; vN=mat3(modelMatrix)*normal;
        vec4 world=modelMatrix*vec4(position,1.);
        vV=cameraPosition-world.xyz;
        gl_Position=projectionMatrix*viewMatrix*world;
      }`,
    fragmentShader: `
      varying vec3 vN,vV; varying vec2 vUv;
      uniform float uCure,uHover;
      uniform sampler2D grain;
      float sat(float x){return clamp(x,0.,1.);}
      ${studio}
      void main(){
        vec3 n=normalize(vN),v=normalize(vV);
        if(dot(n,v)<0.)n=-n;
        float glass=1.-smoothstep(.155,.165,vUv.x);
        vec3 color=lightbox(n,v,mix(vec3(.055,.062,.068),vec3(.20,.27,.31),glass),.94,1.);
        float f=1.-sat(dot(n,v));
        color+=uCure*glass*(vec3(.10,.36,.92)*(1.-3.4*vUv.x)+vec3(.35,.46,.4)*f*f);
        gl_FragColor=vec4(color,1.);
      }`,
  })
  const sleeve = new T.Mesh(new T.TubeGeometry(path, 60, 2.35, 40), material)
  const face = new T.Mesh(
    new T.CircleGeometry(2.35, 48).rotateX(Math.PI / 2),
    new T.ShaderMaterial({
      uniforms: { uCure: u.uCure },
      side: T.DoubleSide,
      vertexShader: 'varying vec2 q;void main(){q=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `varying vec2 q;uniform float uCure;
        void main(){float r=dot(q,q);gl_FragColor=vec4(mix(vec3(.13,.17,.19),mix(vec3(.86,.97,1.),vec3(.16,.5,1.),smoothstep(.1,1.,r)),uCure),1.);}`,
    }),
  )
  lamp.add(sleeve, face)
  return lamp
}
