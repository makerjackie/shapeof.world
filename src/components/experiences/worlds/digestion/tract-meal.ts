import {
  BufferAttribute, CatmullRomCurve3, Color, DynamicDrawUsage, Group, IcosahedronGeometry, InstancedMesh,
  Mesh, MeshStandardMaterial, Object3D, ShaderMaterial, SphereGeometry, TubeGeometry, Vector3, type Texture,
} from 'three'

import { pigment, type Frame, type Nutrient, type Vec } from './lens'
import { join, relief, sheet, soft } from './tissue'
import { randomFrom, type Section } from './tract-tissue'

const tau = 2 * Math.PI
const clamp = (v: number) => Math.max(0, Math.min(1, v))
export const ease = (v: number) => (v = clamp(v), v * v * (3 - 2 * v))

function sample(rows: Section[], t: number, out: Vector3) {
  const k = clamp(t) * (rows.length - 1)
  const lo = Math.min(Math.floor(k), rows.length - 2)
  return out.copy(rows[lo].c).lerp(rows[lo + 1].c, k - lo)
}

function line(points: Vec[], thickness: number, color: string) {
  const path = new CatmullRomCurve3(points.map(p => new Vector3(...p)))
  const tube = new TubeGeometry(path, 36, thickness, 8)
  const pointsOnTube = tube.attributes.position
  const center = new Vector3(), p = new Vector3()
  // Sink the narrow, rounded tips into the organ rather than leaving a flat
  // open tube where a small branch enters the parenchyma.
  for (const ring of [0, 1, 2, 3, 33, 34, 35, 36]) {
    const u = Math.min(ring, 36 - ring) / 4
    path.getPointAt(ring / 36, center)
    for (let j = 0; j <= 8; j++) {
      const index = ring * 9 + j
      p.fromBufferAttribute(pointsOnTube, index)
      p.lerp(center, 1 - Math.sqrt(1 - (1 - u) ** 2))
      pointsOnTube.setXYZ(index, p.x, p.y, p.z)
    }
  }
  tube.computeVertexNormals()
  return new Mesh(tube, new MeshStandardMaterial({ color, roughness: .39 }))
}

function irregular(geometry: IcosahedronGeometry) {
  const a = geometry.attributes.position
  for (let i = 0; i < a.count; i++) {
    const x = a.getX(i), y = a.getY(i), z = a.getZ(i)
    const r = .974 + .121 * Math.sin(5.72*x + 2.56*y) + .091 * Math.sin(6.68*z - 4*x)
    a.setXYZ(i, x*r, y*r, z*r)
  }
  // Keep the shared radial normals of the original sphere. Recomputing them
  // on this unindexed solid would introduce a flat facet at every triangle.
  return geometry
}

/** A recognisable, soft, mixed bolus. Fibrous pieces compact on the colonic route. */
export function makeBolus() {
  const root = new Group()
  root.userData.inspect = 'bolus'
  const rand = randomFrom(17)
  // Water softens the fragments. The pasted mass and curved strands share a
  // corrugated envelope so there are no dry spikes sticking through the wall.
  const skin = (angle:number, t:number, offset:number, p:Vector3) => {
    const r = Math.sqrt(Math.max(0,1-t*t))
    const x = Math.sin(angle)*r, z = Math.cos(angle)*r
    const fold = .064*Math.sin(4*angle+5*t)*r+.051*Math.sin(11*x-9*t+5*z)
      +.032*Math.sin(17*z+12*t-6*x)+.023*Math.sin(21*x+16*z+9*t)
    const w = 1+fold+offset
    return p.set(.823*x*w+.058*t*t,1.42*t*(1+.55*fold+offset),.804*z*w)
  }
  const lump = sheet(62,47,(u,v,p,c)=>{
    skin(u*tau,Math.sin((v-.5)*Math.PI),0,p)
    const shade = .87+.1*Math.sin(p.x*17+5*p.z)*Math.cos(p.y*15+8*p.x)
    c.setRGB(shade,.962*shade,.89*shade)
  })
  const core = new Mesh(lump, soft('#a76334',{
    vertexColors:true,roughness:.29,bumpMap:relief(229,4,3),bumpScale:.028,
  }))
  root.add(core)
  const fragments = Array.from({length:18},(_,i)=>{
    const start = i*2.39996, latitude = -.79+1.58*rand()
    const angle = (i%2===0?-1:1)*(.47+rand())
    const slope = rand()*.35-.175
    const path = Array.from({length:11},(_,j)=>{
      const s=j/10-.5
      return skin(start+s*angle,latitude+s*slope+.056*Math.sin(6*s+i),.014-.22*s*s,new Vector3())
    })
    return new TubeGeometry(new CatmullRomCurve3(path),22,.036+.042*rand(),7)
  })
  const shreds=new Mesh(join(fragments),soft('#efbe75',{roughness:.243}))
  root.add(shreds)
  const grain = new InstancedMesh(
    irregular(new IcosahedronGeometry(1, 1)),
    new MeshStandardMaterial({ roughness: .34 }), 88,
  )
  const pose = new Object3D()
  const axis = new Vector3(0, 1, 0), up = new Vector3(0,0,1)
  const direction = new Vector3()
  for (let i = 0; i < grain.count; i++) {
    const phi = rand() * tau, t = 1.96*(rand()-.5)
    skin(phi,t,.005,pose.position)
    const scale = .06 + .093 * rand()
    pose.scale.set(scale * (.6+.28*rand()), scale * (.78+rand()), scale * (.39+rand()*.46))
    direction.copy(pose.position)
    direction.y *= .36
    pose.quaternion.setFromUnitVectors(up,direction.normalize())
    pose.rotateZ(rand()*tau)
    pose.updateMatrix()
    grain.setMatrixAt(i, pose.matrix)
  }
  root.add(grain)
  const foodColors = ['#c5874c', '#9c552d', '#e6b769', '#748338', '#ae4728', '#bd6c33', '#e6bc82']
  const remnantColors = ['#a9964b', '#866630', '#c48645', '#718243', '#718243', '#cfaf54']
  let palette = ''
  const color = new Color()
  const setColor = (nutrient: Nutrient, colon = false) => {
    const key = (colon ? 'colon:' : '') + nutrient
    if (key === palette) return
    palette = key
    color.set(pigment[nutrient])
    core.material.color.set(colon ? '#856038' : '#b17646')
    shreds.visible = !colon
    shreds.material.color.set(nutrient==='protein'?'#cd8a5d':'#efc587')
    core.material.emissive.copy(color).multiplyScalar(.046)
    const colors = colon ? remnantColors : foodColors
    const tint = new Color(pigment[nutrient])
    for (let i = 0; i < grain.count; i++) {
      color.set(colors[i % colors.length])
      if (i % 6 === 0) color.lerp(tint, .49)
      grain.setColorAt(i, color)
    }
    grain.instanceColor!.needsUpdate = true
  }
  setColor('starch')
  const place = (path: Section[], t: number, size: number, nutrient: Nutrient, colon = false) => {
    setColor(nutrient, colon)
    sample(path, t, root.position)
    sample(path, t - .005, pose.position)
    sample(path, t + .005, direction).sub(pose.position).normalize()
    root.quaternion.setFromUnitVectors(axis, direction)
    root.scale.set(size, size * (colon ? 1.2 : 1), size)
  }
  return { root, place, setColor, direction }
}

/**
 * A shallow liquid volume conforms to the antrum. Its surface heaves with the same
 * wave as the wall. Most fragments loop back; only a few pass the pylorus per wave.
 */
export function makeChyme(texture: Texture) {
  const root = new Group()
  root.userData.inspect = 'chyme'
  const geometry = new SphereGeometry(1, 48, 42)
  const vertices = geometry.attributes.position
  for (let i = 0; i < vertices.count; i++) {
    const u = vertices.getY(i)
    const f = Math.sqrt(Math.max(0, 1 - u * u))
    // Float32 coordinates can exceed the analytic radius by a few ulps.
    const side = f < .001 ? 0 : Math.max(-1, Math.min(1, -vertices.getX(i) / f))
    const top = -2.14 + .052 * u
    const bottom = top - 1.515 * f * (.98 + .049 * u)
    const fill = 1 - ((1 - side) * .5) ** 2.17
    vertices.setXYZ(i, .56 + 1.83 * u, bottom + (top - bottom) * fill, .139 + .664 * vertices.getZ(i))
  }
  geometry.computeVertexNormals()
  geometry.computeBoundingSphere()
  geometry.boundingSphere!.radius += .25
  const uniforms = { broth: { value: texture }, angle: { value: 0 } }
  const lake = new Mesh(geometry, new ShaderMaterial({
    uniforms, transparent: true, depthWrite: false,
    vertexShader: /* glsl */ `
      uniform float angle;
      varying vec3 norm;
      varying vec3 eye;
      varying vec3 rest;
      void main() {
        vec3 q = position;
        float surface = smoothstep(-3.53,-2.19,q.y);
        float a = 2.71*q.x + 3.65*q.z + angle;
        float b = 4.18*q.x - 5.83*q.z - 2.*angle;
        float ripple = .101*sin(a) + .061*cos(b) + .032*cos(8.*q.x + 3.*angle);
        float push = pow(.5 + .5*cos(angle - 4.89),6.);
        q.y += surface * ripple;
        q.z += .035*sin(2.64*q.x + angle) * surface;
        q.x += push * (.17 * max(0.,-q.x) + .061*surface);
        vec3 slope = vec3(.274*cos(a)-.255*sin(b)-.256*sin(8.*q.x+3.*angle), 0., .368*cos(a)+.356*sin(b));
        norm = normalMatrix * normalize(normal - slope * surface * max(0.,normal.y));
        vec4 mv = modelViewMatrix * vec4(q,1.);
        rest = position;
        eye = -mv.xyz;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D broth;
      uniform float angle;
      varying vec3 norm;
      varying vec3 eye;
      varying vec3 rest;
      void main() {
        vec2 p = vec2(.66*(rest.x-.62),1.56*(rest.y+2.62) + rest.z*.94);
        float swirl = angle + 2.*exp(-dot(p,p))*sin(angle) + 1.5*dot(p,p);
        vec2 v = mat2(cos(swirl),-sin(swirl),sin(swirl),cos(swirl)) * p;
        float pulp = texture2D(broth, v * .23).g;
        float film = texture2D(broth, v * .61 + vec2(.18,.26) * pulp).g;
        float streak = smoothstep(.38,.79,pulp*.72 + film*.28);
        float top = smoothstep(-2.47,-2.145,rest.y);
        vec3 base = mix(vec3(.123,.023,.006),vec3(.438,.151,.027),streak);
        base += vec3(.097,.061,.014) * top;
        vec3 n = normalize(mix(normalize(norm),normalize(cross(dFdx(-eye),dFdy(-eye))),.15)
            + vec3(film-.5,pulp-.5,0.) * .24);
        vec3 k = normalize(mat3(viewMatrix)*vec3(-.56,.74,.63));
        float gleam = max(0.,dot(n,normalize(k + normalize(eye))));
        vec3 color = base*(.59+.56*max(0.,dot(n,k)));
        color += vec3(1.,.87,.66)*(.17*pow(gleam,20.)+.75*pow(gleam,137.));
        color += vec3(.18,.14,.089) * top * smoothstep(.73,.84,film);
        gl_FragColor = vec4(color,.715 + .172 * top);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  }))
  root.add(lake)
  const n = 127
  const pieces = new InstancedMesh(
    irregular(new IcosahedronGeometry(1, 1)),
    new MeshStandardMaterial({ roughness: .285 }), n,
  )
  pieces.frustumCulled = false
  pieces.instanceMatrix.setUsage(DynamicDrawUsage)
  root.add(pieces)
  const rand = randomFrom(729)
  const pose = new Object3D(), color = new Color(), tint = new Color()
  const palette = ['#c07c3e', '#d59752', '#c57d46', '#944a33', '#9b833f', '#c2854c']
  const seeds = Array.from({ length: n }, (_, i) => {
    pieces.setColorAt(i, color.set(palette[i % 6]))
    return { a: rand(), z: rand(), r: .014 + rand() ** 2 * .041, tilt: rand() * tau, depth: rand() }
  })
  const escape = new CatmullRomCurve3([
    new Vector3(-.38, -2.54, .17), new Vector3(-1.08, -2.49, .08),
    new Vector3(-1.82, -2.24, .01), new Vector3(-2.24, -2.22, -.04),
    new Vector3(-2.82, -2.42, -.15), new Vector3(-3.02, -3.31, -.2),
  ])
  const recirculate = (v: Vector3, t: number, z = .52, distance = 1) => {
    const a = -tau * t
    const x = Math.cos(a)
    v.set(.6 + 1.475 * x * distance, -2.585 + .451 * Math.sin(a) * distance + .073 * x * x, z)
  }
  let nutrient: Nutrient | undefined
  const update = (f: Frame, p: number) => {
    const angle = p * tau, squeeze = Math.pow(.5 + .5 * Math.cos(angle - 4.89), 6)
    uniforms.angle.value = angle
    tint.set(pigment[f.nutrient])
    for (let i = 0; i < n; i++) {
      const seed = seeds[i]
      const stage = p + seed.a
      let size = seed.r
      if (i < 12) {
        const t = (p + .61 - .064 * seed.depth) % 1
        escape.getPoint(t, pose.position)
        pose.position.y += .075 * Math.sin(seed.tilt + angle)
        pose.position.z += .083 * Math.cos(seed.tilt)
        size *= .73 * ease(t * 6) * ease(11 - t * 11)
      } else {
        recirculate(pose.position, stage, (seed.z - .5) * .91 + .208, .48 + seed.depth * .57)
        pose.position.y += .086 * Math.sin(3 * seed.tilt + angle * 2)
        pose.position.x += .11 * squeeze
      }
      pose.scale.set(size * (i % 3 ? 1.8 : .83), size * .53, .68 * size)
      pose.rotation.set(seed.tilt + angle, 2 * angle + seed.z, stage * tau)
      pose.updateMatrix()
      pieces.setMatrixAt(i, pose.matrix)
      if (nutrient !== f.nutrient && i % 12 === 0) pieces.setColorAt(i, color.set(palette[i % 6]).lerp(tint, .18))
    }
    if (nutrient !== f.nutrient) pieces.instanceColor!.needsUpdate = true
    pieces.instanceMatrix.needsUpdate = true
    nutrient = f.nutrient
  }
  return { root, update, recirculate }
}

/** Bile reservoir, ducts and lobulated pancreas sit behind the gastric outlet. */
export function makeGlands(cloth: Texture) {
  const root = new Group()
  // A low-key right lobe anchors both the gallbladder and the portal inflow.
  // The upper curvature is dome-shaped; the inferior edge is much flatter.
  const hepatic = new Group()
  hepatic.userData.inspect = 'liver'
  const lobe = new SphereGeometry(1, 52, 42)
  const coords = lobe.attributes.position
  const colors = new BufferAttribute(new Float32Array(coords.count * 3), 3)
  const liverColor = new Color()
  // Lateral coordinate, upper and lower margins, central depth, half thickness.
  // The broad right lobe narrows into a thin left edge behind the cardia.
  const sections = [
    [-4.82, -.12, -.12, -1.17, 0], [-4.75, .54, -.81, -1.12, .42],
    [-4.44, 1.06, -1.39, -1.09, .74], [-3.92, 1.46, -1.61, -1.06, .92],
    [-3.37, 1.59, -1.35, -1.10, .917], [-2.95, 1.60, -1.19, -1.13, .86],
    [-2.48, 1.55, -1.11, -1.12, .818], [-2.08, 1.49, -.986, -1.14, .791],
    [-1.73, 1.4, -.854, -1.12, .715], [-1.49, 1.32, -.574, -1.21, .57],
    [-1.21, 1.19, -.649, -1.17, .512], [-.71, .985, -.524, -1.16, .443],
    [-.043, .782, -.316, -1.17, .328], [.54, .592, -.139, -1.14, .21],
    [1.01, .37, .033, -1.15, .114], [1.16, .223, .223, -1.15, 0],
  ]
  const centre = (k: number): Vec => {
    const [x, top, bottom, z] = sections[k]
    return [x, .5 * (top + bottom), z]
  }
  const spine = new CatmullRomCurve3(sections.map((_, i) => new Vector3(...centre(i))), false, 'catmullrom', .45)
  const radii = new CatmullRomCurve3(sections.map(s => new Vector3(.5 * (s[1] - s[2]), s[4], 0)), false, 'catmullrom', .45)
  const mid = new Vector3(), size = new Vector3()
  for (let i = 0; i < coords.count; i++) {
    const u = coords.getY(i), t = Math.acos(-u) / Math.PI
    const len = Math.max(1.e-5, Math.hypot(coords.getX(i), coords.getZ(i)))
    const v = -coords.getX(i) / len, w = coords.getZ(i) / len
    spine.getPoint(t, mid)
    radii.getPoint(t, size)
    const underneath = ease(.5 - v)
    const cleft = Math.exp(-(((t - .58 + .023*v) * 20) ** 2))
    const x = mid.x + size.x * (-.088*v + .044*w)
    const y = mid.y + size.x * (v + .23 * (v*v - 1) * underneath + .115 * cleft * underneath)
    const z = mid.z + size.y * (w * (1 + .28*v) - .1 * cleft - .115 * underneath)
    coords.setXYZ(i, x, y, z)
    liverColor.set('#73382f').multiplyScalar(.56 + .214 * v + .028 * Math.sin(37 * u + 11 * w) + .151 * w)
    colors.setXYZ(i, liverColor.r, liverColor.g, liverColor.b)
  }
  lobe.setAttribute('color', colors)
  lobe.computeVertexNormals()
  const liver = new Mesh(lobe, new MeshStandardMaterial({
    vertexColors: true, roughness: .76, roughnessMap: cloth, bumpMap: cloth,
    bumpScale: .009, envMapIntensity: .19,
  }))
  hepatic.add(liver)
  const portal = '#4a5661'
  const fork: Vec = [-2.14,-.925,-.443], join: Vec = [-1.84,-2.79,-.869]
  const glandTail: Vec = [.67,-2.97,-1.74], glandHead: Vec = [-2.23,-3.23,-.34]
  hepatic.add(
    line([glandHead, [-2.01,-3.16,-.654], join, [-1.92,-2.12,-.79], [-2.06,-1.41,-.55], fork, [-2.25,-.61,-.68], centre(6)],.092,portal),
    line([fork, [-1.931,-.798,-.468], [-1.725,-.622,-.69], centre(8)],.071,portal),
    line([fork, [-2.31,-.77,-.53], [-2.68,-.658,-.71], centre(5)],.069,portal),
    line([glandTail, [-.39,-3.21,-1.62], [-1.38,-3.13,-1.08], join],.061,portal),
  )
  root.add(hepatic)
  const biliary = new Group(), pancreas = new Group()
  biliary.userData.inspect = 'bile'
  pancreas.userData.inspect = 'pancreas'
  root.add(biliary, pancreas)
  const bladderShape = new SphereGeometry(1, 32, 26)
  const pos = bladderShape.attributes.position
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i)
    const width = .31 - .135 * y
    pos.setXYZ(i, pos.getX(i) * width + .185 * y * y, y * .74, pos.getZ(i) * width)
  }
  bladderShape.computeVertexNormals()
  const bladder = new Mesh(bladderShape, new MeshStandardMaterial({
    color: '#758238', roughness: .54, roughnessMap: cloth, bumpMap: cloth, bumpScale: .009,
    emissive: '#263209', emissiveIntensity: .23, envMapIntensity: .37,
  }))
  bladderShape.translate(-.185, -.74, 0)
  bladder.position.set(-3.07, -.535, -.23)
  bladder.rotation.z = -.6
  biliary.add(bladder)
  const ductFork: Vec = [-2.56, -.63, -.30], ductJoin: Vec = [-2.55, -1.15, -.42]
  const ampulla: Vec = [-2.84,-3.15,-.202]
  const cystic = line([[-3.23,-.746,-.23], [-3.079,-.54,-.23], [-2.99,-.48,-.27], [-2.93,-.77,-.35], ductJoin], .055, '#90a85e')
  const common = line([centre(5), [-2.87,-.41,-.515], ductFork, ductJoin, [-2.67,-2.03,-.56], [-2.63,-2.66,-.4], ampulla], .068, '#94a75d')
  biliary.add(cystic, common, line([centre(7), [-2.32,-.385,-.61], [-2.42,-.48,-.38], ductFork], .053, '#a1b675'))
  const gland = new CatmullRomCurve3([
    new Vector3(-2.23, -3.69, -.31), new Vector3(...glandHead),
    new Vector3(-1.66, -3.12, -.59), new Vector3(-1.06, -3.24, -1.16),
    new Vector3(-.376, -3.19, -1.61), new Vector3(...glandTail), new Vector3(1.75, -2.34, -1.78),
  ])
  const rand = randomFrom(462)
  const lobes = new InstancedMesh(new IcosahedronGeometry(1, 1), new MeshStandardMaterial({ roughness: .62, envMapIntensity: .41 }), 392)
  const pose = new Object3D(), col = new Color()
  // Keep a continuous axial row, then pack the remaining lobules around it.
  for (let i = 0; i < lobes.count; i++) {
    const axial = i < 72
    const t = axial ? i / 71 : rand()
    const r = .334 - t * .218
    const s = r * (axial ? .6 : .27 + rand() * .45)
    gland.getPointAt(t, pose.position)
    if (!axial) {
      pose.position.x += r * (rand() - .5) * 1.73
      pose.position.y += r * (rand() - .5) * 1.52
      pose.position.z += r * (rand() - .5) * 1.15
    }
    pose.rotation.set(rand() * 3, rand() * 3, rand() * 3)
    pose.scale.set(s, .79 * s, 1.12 * s)
    pose.updateMatrix()
    lobes.setMatrixAt(i, pose.matrix)
    lobes.setColorAt(i, col.set('#cb753f').multiplyScalar(.62 + .53 * rand()))
  }
  pancreas.add(lobes)
  const pancreatic = line([[1.75,-2.34,-1.78], [.67,-2.97,-1.631], [-.376,-3.19,-1.49], [-1.17,-3.19,-.871],
    [-1.95,-3.08,-.178], [-2.43,-3.16,-.024], ampulla], .044, '#ffdfa6')
  pancreas.add(pancreatic)

  // Colour pulses travel inside the ducts; the two streams meet in the duodenum.
  const signal = (duct: ReturnType<typeof line>, tint: string, repeats: number, lag: number) => {
    const { radialSegments: r, tubularSegments: n } = duct.geometry.parameters
    const base = duct.material.color.clone()
    const high = new Color(tint).multiplyScalar(1.56)
    const colors = new BufferAttribute(new Float32Array((n + 1) * (r + 1) * 3), 3)
    colors.setUsage(DynamicDrawUsage)
    duct.geometry.setAttribute('color', colors)
    duct.material.color.set('#ffffff')
    duct.material.vertexColors = true
    return (phase: number, strength: number) => {
      for (let j = 0; j <= n; j++) {
        const q = .5 + .5 * Math.cos(tau * (phase - lag - repeats * j / n))
        col.copy(base).lerp(high, strength * (q ** 10))
        for (let k = 0; k <= r; k++) colors.setXYZ(j * (r + 1) + k, col.r, col.g, col.b)
      }
      colors.needsUpdate = true
    }
  }
  const fromGallbladder = signal(cystic, '#efffb3', .5, 0)
  const bileFlow = signal(common, '#efffb3', 1.6, 0)
  const enzymeFlow = signal(pancreatic, '#fff4ca', 1.6, 0)
  const fluid = new InstancedMesh(new IcosahedronGeometry(1, 1), new MeshStandardMaterial({
    roughness: .2, emissive: '#513611',
  }), 24)
  fluid.frustumCulled = false
  fluid.instanceMatrix.setUsage(DynamicDrawUsage)
  fluid.userData.inspect = 'juices'
  for (let i = 0; i < fluid.count; i++) fluid.setColorAt(i, col.set(i % 2 ? '#f7d694' : '#c9e364'))
  root.add(fluid)
  const outlet = new CatmullRomCurve3([
    new Vector3(...ampulla), new Vector3(-3.03, -3.21, -.17),
    new Vector3(-3.02, -3.69, -.12), new Vector3(-2.68, -4.17, -.06),
  ])
  const update = (f: Frame) => {
    liver.material.emissive.set(f.focus === 'liver' ? '#3d1911' : '#060202')
    const phase = f.age / 2.8
    const amplitude = f.beat === 'intestine' ? .89 : .13
    const pulse = amplitude * (.5 + .5 * Math.cos(phase * tau))
    bladder.scale.set(1 - .089 * pulse, 1 - .032 * pulse, 1 - .10 * pulse)
    fromGallbladder(phase, amplitude)
    bileFlow(phase, amplitude)
    enzymeFlow(phase, amplitude)
    fluid.visible = f.beat === 'intestine' && f.cut > .1
    if (!fluid.visible) return
    for (let i = 0; i < fluid.count; i++) {
      const u = (phase - .6 + i * .016 + 1) % 1
      outlet.getPoint(u, pose.position)
      pose.position.x += .097 * Math.sin(17 * u + i) * u
      pose.position.y += .051 * Math.sin(13 * u - i)
      pose.position.z += .08 * Math.cos(9 * u + i)
      const r = (.035 + .012 * Math.sin(16 * i)) * Math.sin(Math.PI * u)
      pose.scale.set(r, 1.38 * r, r)
      pose.rotation.set(0, 0, Math.PI * .5 * Math.exp(-9 * u))
      pose.updateMatrix()
      fluid.setMatrixAt(i, pose.matrix)
    }
    fluid.instanceMatrix.needsUpdate = true
  }
  return { root, update }
}

export function makeWater(rows: Section[]) {
  const beads = new InstancedMesh(
    new IcosahedronGeometry(1, 1),
    new MeshStandardMaterial({ color: '#9bdfee', emissive: '#3e90ae', roughness: .17 }),
    64,
  )
  beads.instanceMatrix.setUsage(DynamicDrawUsage)
  beads.frustumCulled = false
  beads.userData.inspect = 'colon'
  const pose = new Object3D(), axis = new Vector3(0, 1, 0), radial = new Vector3()
  // Water begins near a passing bolus and disappears into the two cut margins.
  const update = (age: number, progress: number) => {
    for (let i = 0; i < beads.count; i++) {
      const t = .037 + (i * .618034 % 1) * .87
      const activity = ease((progress - t + .14) * 9) * ease((t - progress + .30) * 4)
      const u = (age * .67 + .326 * i) % 1
      const row = rows[Math.round(t * (rows.length - 1))]
      const angle = (.89 + .07 * Math.sin(1.47 * row.arc)) * (i % 2 ? -1 : 1)
      radial.copy(row.across).multiplyScalar(Math.sin(angle)).addScaledVector(row.deep, Math.cos(angle))
      pose.position.copy(row.c).addScaledVector(radial, .085 + .84 * u)
      pose.quaternion.setFromUnitVectors(axis, radial.normalize())
      const size = .051 * Math.sin(Math.PI * u) * (.19 + .81 * activity)
      pose.scale.set(size, 1.7 * size, size)
      pose.updateMatrix()
      beads.setMatrixAt(i, pose.matrix)
    }
    beads.instanceMatrix.needsUpdate = true
  }
  return { beads, update }
}

export function appendix() {
  const tail = line([[-3.51, -8.77, -.085], [-3.62, -9.19, .12], [-3.48, -9.47, .21], [-3.19, -9.59, .18], [-3.13, -9.88, .01]], .101, '#bd6756')
  tail.userData.inspect = 'appendix'
  return tail
}
