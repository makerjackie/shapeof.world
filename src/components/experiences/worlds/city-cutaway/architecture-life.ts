import * as T from 'three'
import { type Street, type Point } from './architecture-batch'

const tau = Math.PI * 2
const vertical = new T.Vector3(0, 1, 0)
type Ring = [height: number, radius: number, depth: number, shift?: number]
type Pose = 'phone' | 'bench' | 'queue' | 'umbrella' | 'walk' | 'books' | 'counter'

/** Small street figures. All coats, people and canopies share one draw and a
 * palette of rigid transforms. The walkers have separate hip, knee and foot joints. */
class Wardrobe {
  readonly joints: T.Matrix4[] = []
  slot = 0
  private readonly coords: number[] = []
  private readonly colors: number[] = []
  private readonly links: number[] = []
  private readonly index: number[] = []
  private readonly point = new T.Vector3()
  private readonly q = new T.Quaternion()
  private readonly color = new T.Color()

  constructor(private readonly slices: number) {}

  joint() {
    this.joints.push(new T.Matrix4())
    return this.joints.length - 1
  }
  private add(x: number, y: number, z: number, tint: number, brightness: number) {
    const c = this.color.setHex(tint).multiplyScalar(brightness)
    this.coords.push(x, y, z)
    this.colors.push(c.r, c.g, c.b)
    this.links.push(this.slot)
  }
  private connect(start: number, n: number) {
    for (let i = 0; i < n; i++) {
      const a = start + i, b = start + (i + 1) % n
      this.index.push(a,b,b+n, a,b+n,a+n)
    }
  }
  loft([x,y,z]: Point, color: number, sections: Ring[], orient?: T.Quaternion, sides = this.slices) {
    for (let i = 0; i < sections.length; i++) {
      const [height, w, d, forward = 0] = sections[i]
      const first = this.links.length
      const brightness = .52 + .48 * Math.sin(Math.PI * .75 * i / (sections.length - 1))
      for (let j = 0; j < sides; j++) {
        const a = tau * j / sides
        const p = this.point.set(Math.sin(a) * w, height, forward + Math.cos(a) * d)
        if (orient) p.applyQuaternion(orient)
        this.add(p.x + x, p.y + y, p.z + z, color, brightness)
      }
      if (i) this.connect(first - sides, sides)
    }
  }
  segment(a: Point, b: Point, w: number, end: number, color: number) {
    const delta = this.point.set(b[0]-a[0], b[1]-a[1], b[2]-a[2])
    const l = delta.length()
    this.q.setFromUnitVectors(vertical, delta.normalize())
    this.loft(a, color, [[-w*.54,.001,.001],[0,w,w],[l,end,end],[l+end*.38,.001,.001]], this.q, w < .035 ? 4 : this.slices)
  }
  // A prop held between the hands. Positive pitch tilts its top away from the reader.
  panel([x,y,z]: Point, width: number, height: number, depth: number, pitch: number, yaw: number, color: number) {
    const start = this.links.length
    this.q.setFromEuler(new T.Euler(pitch, yaw, 0, 'XYZ'))
    for (const side of [-1, 1]) {
      for (let i = 0; i < 4; i++) {
        const p = this.point.set((i===0 || i===3 ? -1 : 1) * width/2,(i<2 ? -1 : 1) * height/2,side * depth/2)
        p.applyQuaternion(this.q)
        this.add(x + p.x, y + p.y, z + p.z, color, i<2 ? .75 : 1)
      }
    }
    this.connect(start,4)
    this.index.push(start,start+2,start+1,start,start+3,start+2,
      start+4,start+5,start+6,start+4,start+6,start+7)
  }
  poseHead(base: Point, pitch: number, yaw: number, draw: () => void) {
    const begin = this.coords.length
    draw()
    const around = new T.Vector3(...base)
    this.q.setFromEuler(new T.Euler(pitch, yaw, 0, 'YXZ'))
    for (let i = begin; i < this.coords.length; i += 3) {
      this.point.fromArray(this.coords,i).sub(around).applyQuaternion(this.q).add(around).toArray(this.coords,i)
    }
  }
  canopy(x: number, y: number, z: number, color: number) {
    const n = 16
    for (const radius of [.006, .28, .505, .617]) {
      const first = this.links.length
      for (let i = 0; i < n; i++) {
        const a = i * tau / n
        const r = i % 2 ? radius * .962 : radius
        const sag = radius ** 2 * .69 + (i % 2 ? .048 * radius : 0)
        this.add(x + r*Math.sin(a), y - sag - .094*r*Math.cos(a), z + r*Math.cos(a), color, i % 2 ? .79 : 1.19)
      }
      if (radius > .01) this.connect(first - n, n)
    }
    this.segment([x, y - 1.013, z], [x, y + .047, z], .013, .011, 0x293036)
    this.segment([x, y - 1.104, z], [x, y - .902, z], .024, .019, 0x503c2c)
    this.segment([x, y - .061, z], [x, y + .057, z], .027, .013, 0x3a4148)
    for (let i=0; i<8; i++) {
      const a=i*tau/8
      const rib: Point = [x+.475*Math.sin(a),y-.179-.046*Math.cos(a),z+.475*Math.cos(a)]
      this.segment([x,y-.329,z],rib,.005,.005,0x798084)
    }
  }
  finish(group: T.Group) {
    const geometry = new T.BufferGeometry()
    geometry.setAttribute('position', new T.Float32BufferAttribute(this.coords,3))
    geometry.setAttribute('color', new T.Float32BufferAttribute(this.colors,3))
    geometry.setAttribute('aPose', new T.Float32BufferAttribute(this.links,1))
    geometry.setIndex(this.index)
    geometry.computeVertexNormals()
    geometry.boundingSphere = new T.Sphere(new T.Vector3(0, 1.2, -10), 61.9)
    const cloth = new T.MeshLambertMaterial({ side: T.DoubleSide, vertexColors: true })
    const transforms = this.joints
    cloth.customProgramCacheKey = () => 'Tidewater commuters ' + transforms.length
    cloth.onBeforeCompile = shader => {
      shader.uniforms.uPose = { value: transforms }
      shader.vertexShader = 'attribute float aPose;\nuniform mat4 uPose[' + transforms.length + '];\n' + shader.vertexShader
        .replace('#include <beginnormal_vertex>', `
          #include <beginnormal_vertex>
          mat4 pose = uPose[int(aPose)];
          objectNormal = mat3(pose) * objectNormal;
        `)
        .replace('#include <begin_vertex>', `
          vec3 transformed = (pose * vec4(position,1.)).xyz;
        `)
    }
    const crowd = new T.Mesh(geometry, cloth)
    crowd.name = 'Waiting at the kerb and under the bus canopy'
    group.add(crowd)
    // Positions are relative to joints. Bound the parts once, then use
    // the shader's pose matrices to follow the walkers along the quay.
    const parts = transforms.map(() => new T.Box3())
    const point = new T.Vector3(), vertices = geometry.getAttribute('position')
    for (let i = 0; i < vertices.count; ++i) {
      parts[this.links[i]].expandByPoint(point.fromBufferAttribute(vertices, i))
    }
    const sweep = new T.Box3(), part = new T.Box3()
    geometry.boundingBox = sweep
    return () => {
      sweep.makeEmpty()
      for (let i = 0; i < parts.length; ++i) {
        sweep.union(part.copy(parts[i]).applyMatrix4(transforms[i]))
      }
    }
  }
}

function shoe(w: Wardrobe, ankle: Point, color: number) {
  w.loft(ankle, color, [[-.087,.055,.129,.046],[-.055,.057,.13,.05],[-.012,.053,.092,.024],[.028,.043,.055]])
}

function person(w: Wardrobe, s: Street, x: number, z: number, yaw: number, size: number, pose: Pose, coat: number, variant: number, parasol?: number) {
  const seated = pose === 'bench'
  const walking = pose === 'walk'
  const rain = !!parasol
  const looking = seated || pose === 'phone' || pose === 'books'
  const indoor = pose === 'books' || pose === 'counter'
  const lower = w.joint(), upper = w.joint(), bag = walking ? w.joint() : upper
  const umbrella = parasol ? w.joint() : -1
  const skin = [0xc7895d,0xdb9971,0xad7759,0xdba07a][variant % 4]
  const hair = variant % 3 ? 0x241c1a : 0x101922
  const denim = [0x273a4f,0x333442,0x394652,0x222933][variant % 4]
  const sneakers = variant % 3 ? 0x393135 : 0xd4cfc0
  const slim = variant % 2 ? .936 : 1.062
  const levels = seated ? -.315 : 0
  const pivot: Point = [0, levels, 0]
  w.slot = upper
  const long = slim < 1 && !seated && !walking
  w.loft(pivot, coat, [
    [long ? .69 : .829,.202,.153], [long ? .711 : .855,.225,.163], [.939,.214,.157],
    [1.082,.153*slim,.108,.012], [1.253,.177*slim,.123,.018], [1.359,.198*slim,.102,.014],
    [1.406,.126,.084,.008], [1.419,.05,.062,.015],
  ])
  // Zip, collar and neck.
  w.segment([0, levels + .928,.135], [0,levels + 1.366,.127], .006,.007,0x77604a)
  w.segment([0,levels + 1.375,.018], [0,levels + 1.531,.044], .064,.059,skin)
  w.loft(pivot, variant % 3 ? coat : 0xb68c63, [[1.34,.129,.106],[1.395,.116,.121],[1.449,.088,.093]])
  if (variant % 3 === 2) {
    w.loft(pivot,0x385264,[[1.052,.174,.112,.011],[1.083,.177,.114,.011]])
    for (const side of [-1,1]) w.segment([.058*side,levels+1.34,.133],[.113*side,levels+1.143,.126],.009,.011,0x475865)
  }
  const forward = looking ? .092 : .049
  const head: Point = [0, levels + (looking ? 1.439 : 1.461), forward]
  const hy = head[1]
  w.poseHead(head, looking ? .43 : .049, walking ? .04 : variant % 3 === 2 ? .32 : -.165, () => {
    w.loft(head, skin, [[0,.035,.043,.022],[.04,.067,.073,.027],[.102,.083,.099,.006],[.166,.084,.085],[.207,.045,.046]],undefined,12)
    w.loft(head, hair, [[.062,.076,.065,-.047],[.121,.097,.077,-.031],[.151,.098,.112,.001],[.195,.087,.094],[.228,.049,.059,-.013],[.239,.001,.001]],undefined,12)
    if (slim < 1) w.loft(head, hair, [[-.069,.068,.054,-.105],[.051,.096,.064,-.078],[.17,.094,.075,-.036]])
    w.segment([0,hy+.109,forward+.094], [0,hy+.068,forward+.115], .012,.011,skin)
    for (const side of [-1,1]) {
      w.segment([side*.083,hy+.078,forward], [side*.083,hy+.114,forward+.007],.016,.014,skin)
      w.segment([side*.021,hy+.121,forward+.101], [side*.054,hy+.122,forward+.077],.004,.002,hair)
      w.segment([side*.024,hy+.101,forward+.102], [side*.043,hy+.102,forward+.092],.004,.005,0x1e2023)
      w.segment([0,hy+.039,forward+.102], [side*.022,hy+.041,forward+.098],.003,.002,0x86423a)
    }
  })
  if (pose === 'books') {
    for (const side of [-1,1]) {
      w.panel([side*.056,1.239,.364],.122,.176,.023,.65,side*.31,0xab5536)
      w.panel([side*.055,1.247,.354],.117,.167,.015,.65,side*.31,0xe9d5b8)
    }
  } else if (looking) {
    w.panel([0,levels + 1.251,.361],.081,.152,.013,.53,0,0x2a3741)
    w.panel([0,levels + 1.255,.354],.072,.131,.003,.53,0,0xbfeafb)
    w.panel([-.016,levels + 1.288,.394],.033,.035,.006,.53,0,0x13181c)
  }
  for (const side of [-1,1]) {
    w.slot = side < 0 ? bag : upper
    const elbow: Point = [side*.244,levels+1.088, looking ? .129 : side > 0 ? .086 : -.015]
    const hand: Point = looking ? [side * (pose==='books' ? .112 : .057),levels+1.21,pose==='books' ? .318 : .332]
      : rain && side === 1 ? [.179,levels+1.124,.231]
      : !walking && side > 0 ? [.158,levels+.966,.139]
      : [side*.222,levels+.846,side > 0 ? .161 : .063]
    w.segment([side*.164*slim,levels+1.345,.018],elbow,.076,.059,coat)
    w.segment(elbow,hand,.065,.046,coat)
    w.segment(hand,[hand[0]-.02*side,hand[1] + (looking ? .028 : -.061),hand[2]+.026],.038,.032,skin)
    if (!rain && !looking && side < 0 && !indoor) {
      const base: Point = [hand[0]-.029, hand[1], hand[2]]
      for (const dir of [-1,1]) w.segment(hand, [base[0],hand[1]-.167,hand[2]+dir*.089], .009,.009,0x875733)
      w.loft(base, 0xb3885a, [[-.434,.049,.126],[-.433,.077,.161],[-.155,.047,.147]], undefined, 7)
      w.panel([base[0]-.061,base[1]-.279,base[2]],.089,.053,.003,0,Math.PI/2,0xc6b593)
    }
  }
  w.slot = upper
  if (parasol) {
    w.slot = umbrella
    w.canopy(.179,2.063,.231,parasol)
    w.slot = upper
  }
  if (variant % 3 === 0 && !indoor && !seated) {
    w.loft([0,1,-.166], 0x483d32, [[0,.1,.047],[.065,.139,.098],[.313,.124,.094],[.37,.094,.063],[.38,.001,.001]])
    for (const side of [-1,1]) w.segment([side*.117,1.39,-.081],[side*.143,1.17,.116],.018,.021,0x544638)
  }

  const legs = [-1,1].map(side => {
    const u = side*.092
    if (walking) {
      const thigh = w.joint(), calf = w.joint(), foot = w.joint()
      w.slot = thigh
      w.segment([u,0,0],[u,-.43,0],.096,.069,denim)
      w.slot = calf
      w.segment([u,0,0],[u,-.42,0],.067,.046,denim)
      w.slot = foot
      shoe(w,[u,0,0],sneakers)
      const contact = new T.Vector3()
      s.footfalls.push(contact)
      return { thigh,calf,foot,contact }
    }
    w.slot = lower
    const hip: Point = [u,.909 + levels,0]
    const knee: Point = seated ? [u * 1.22,.486,.393] : [u * 1.1,.47,.039 + side*.041]
    const ankle: Point = seated ? [u * 1.29,.086,.42 + side*.067] : [u * 1.21,.086,side*.083]
    w.segment(hip,knee,.096,.069,denim)
    w.segment(knee,ankle,.069,.047,denim)
    shoe(w,ankle,sneakers)
    return null
  })

  const offset = seated ? .658 - size * .508 : indoor ? .232 : .16
  if (!walking && !indoor) s.footprint(x,z,.68,.53,1.17)
  const matrices = w.joints
  const rest = new T.Matrix4().makeRotationY(yaw).scale(new T.Vector3(size,size,size))
  const root = matrices[lower], body = matrices[upper]
  const speed = .907 / size
  const direction = Math.sign(yaw)
  return (t: number, raining: boolean) => {
    const cycle = t * speed
    const breathing = Math.sin(t * 1.76 + variant)
    const hipY = walking ? .898 - .021 * Math.cos(cycle * tau * 2) : .909
    const px = walking ? T.MathUtils.euclideanModulo(x + 60 + direction * cycle * 1.084 * size,120) - 60 : x
    root.copy(rest).setPosition(px,offset,z)
    body.makeRotationY(walking ? .084 * Math.sin(tau * cycle) : .037 * breathing)
    body.setPosition(.009 * breathing,hipY - .909 + .006 * breathing,0).premultiply(root)
    if (parasol) raining ? matrices[umbrella].copy(body) : matrices[umbrella].makeScale(0, 0, 0)
    if (walking) {
      const shoulder = -.232 * Math.sin(cycle * tau - Math.PI * .5)
      matrices[bag].makeRotationX(shoulder)
        .setPosition(0,1.345*(1-Math.cos(shoulder)),-1.345*Math.sin(shoulder)).premultiply(body)
      // Foot is fixed in world space for the stance phase. Solve the two
      // lengths in the sagittal plane, lifting the foot on the recovery swing.
      for (let index = 0; index < 2; index++) {
        const {thigh,calf,foot,contact} = legs[index]!
        const f = (cycle + index*.5) % 1, recovery = Math.max(0,(f-.56)/.44)
        const az = f < .56 ? (.28-f)*1.084 : -.30352 * Math.cos(Math.PI * recovery)
        const ay = .087 + .077 * Math.sin(Math.PI * recovery)
        const soleX = px + (az + .044) * size * direction
        const soleZ = z + (1 - 2*index) * .092 * size * direction
        contact.set(soleX,soleZ,1-.61*Math.sin(Math.PI * recovery))
        const span = Math.min(.8499,Math.hypot(az, hipY-ay))
        const h = Math.atan2(az, hipY-ay) + Math.acos((.43**2 + span**2 - .42**2) / (.86 * span))
        const ky = hipY - .43*Math.cos(h), kz = .43*Math.sin(h)
        matrices[thigh].makeRotationX(-h).setPosition(0,hipY,0).premultiply(root)
        matrices[calf].makeRotationX(-Math.atan2(az-kz,ky-ay)).setPosition(0,ky,kz).premultiply(root)
        matrices[foot].makeRotationX(.13 * Math.sin(Math.PI * recovery)).setPosition(0,ay,az).premultiply(root)
      }
    }
    return px
  }
}

export function commuters(parent: T.Group, s: Street, mobile: boolean) {
  const rack = new Wardrobe(mobile ? 6 : 9)
  const poses = [
    person(rack, s, -13.32,-8.26, .18,1,'bench',0xba844b,3),
    person(rack, s, -11.06,-7.62, .42,1.062,'queue',0x5a7d81,2),
    person(rack, s, -14.16,-7.37,-.42,.972,'phone',0xe5d4b2,5),
    person(rack, s, -3.62,-8.06,-.39,.979,'umbrella',0xb2865c,1,0xa83635),
    person(rack, s, 1.14,-8.19,.53,1.04,'umbrella',0x294452,4,0x6f909b),
    person(rack, s, -.57,-14.69,2.34,1.02,'books',0x65767a,6),
    person(rack, s, -10,-14.89,-.86,.976,'counter',0xeee3bd,9),
    person(rack, s, -8.61,-10.027,Math.PI/2,.98,'walk',0xb8462f,3,0x264457),
    person(rack, s, 6.8,-9.32,-Math.PI/2,1.012,'walk',0xc3b387,6),
  ]
  if (!mobile) poses.push(
    person(rack, s, -21.87,-11.76,-1.32,.951,'phone',0x6b8183,2),
    person(rack, s, -23.16,-11.51,1.3,1.041,'queue',0xd5ba97,1),
    person(rack, s, -34,-10.027,Math.PI/2,1.014,'walk',0x507677,7,0x987e61),
    person(rack, s, 10.18,-11.74,2.41,1,'counter',0xa87c62,8),
    person(rack, s, 15.38,-8.2,-.51,1.045,'umbrella',0x4a7499,6,0x2b3f55),
  )
  const boundCrowd = rack.finish(parent)
  const update = (t: number, raining: boolean) => {
    for (const move of poses) move(t, raining)
    boundCrowd()
  }
  update(0, false)
  return update
}
