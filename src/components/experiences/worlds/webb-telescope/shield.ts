import * as T from 'three'
import { clamp, DEG, ease, SHIELD, SIDES, type Flight, type Point, type Side } from './model'
import {
  across, along, boom, boomStages, boomStart, boomY, cassette, creases, cutawayHeight, fabric, filmPoint, flapLength, foldRow, halfPack,
  onTray, pallet, PIVOT, sleeve, sleeveLength, trayLength, wound,
} from './sunshield'
import { finish as m, group, Parts } from './parts'

function spreader(b: Parts, x: number, z: number) {
  b.box([x, .749, z], [.094, 1.463, .128], m.film, .019)
  b.box([x, .77, z + .059], [.062, 1.413, .026], m.nickel, .005)
  b.box([x, .132, z], [.113, .176, .202], m.dark, .022)
  for (let j = 0; j < SHIELD.layers; j++) {
    const y = .288 + j * SHIELD.rimGap
    b.tube([x - .069, y, z], [x + .069, y, z], .045, m.steel, 10)
    b.tube([x - .076, y, z], [x + .076, y, z], .021, m.brass, 8)
  }
  b.box([x, 1.47, z], [.103, .053, .148], m.silver, .012)
}

function palletRig(root: T.Object3D, material: T.Material, end: Side) {
  const assembly = group(root, end > 0 ? 'Forward pallet' : 'Aft pallet')
  if (end < 0) assembly.rotation.y = Math.PI
  const crank = group(assembly, 'Pallet linkage', [0,-.144,PIVOT])
  const body = group(assembly, 'Pallet bed')
  const b = new Parts(), links = new Parts(), run = trayLength(end)
  b.box([0, -.007, run / 2], [1.402, .161, run], m.film, .034)
  b.box([0, .081, run / 2], [1.37, .018, run - .033], m.dark)
  for (const s of SIDES) {
    const x = s * halfPack
    b.box([x, .033, run / 2], [.076, .205, run + .022], m.film, .015)
    b.box([s * .25, -.093, run / 2], [.023, .016, run - .015], m.nickel)
    b.tube([x, .144, 0], [x, .144, run], .043, m.film)
    b.tube([x, -.079, 0], [x, -.079, run], .017, m.silver, 8)
    for (let i = 0; i < 16; i++) {
      const z = (i + .44) * run / 16
      b.box([x, .129, z], [.104, .123, .068], m.nickel)
      b.tube([x - .065, .145, z], [x + .065, .145, z], .027, m.steel, 8)
      if (i % 2 === 0) {
        b.box([0, -.093, z], [1.38,.022,.023], m.silver)
        b.box([x, .145, z + .13], [.089,.115,.116], m.dark, .009)
      }
    }
    spreader(b, s * .723, run + .035)
    const u = s * .536
    for (const y of [0, -.137]) {
      links.tube([u, y, 0], [u, y, .32], .039, m.steel)
      links.tube([u-.072, y, 0], [u+.072, y, 0], .062, m.dark)
      links.tube([u-.074, y, .32], [u+.074, y, .32], .058, m.brass)
    }
    b.box([u,-.063,.032], [.093,.231,.09], m.dark, .01)
    b.tube([u,0,.114], [u,.196,.362], .052, m.film, 8)
  }
  b.box([0, .013, run], [1.54, .172, .13], m.film, .024)
  links.mesh(material, 'Pallet bearings', crank)
  b.mesh(material, 'Pallet beams and spreader bars', body)

  // Two sheets of protective fabric roll out to the longitudinal edges.
  const blanket = new Parts(), spool = new Parts()
  blanket.box([.36, 0, .318], [.718, .022, run - .808], m.film)
  spool.tube([0,0,-run/2+.725], [0,0,run/2-.103], .06, m.film, 12)
  for (let i = 0; i < 12; i++) {
    const z = .79 - run/2 + (run-1.04) * i / 11
    blanket.box([.36, .013, z], [.714, .006, .018], m.silver)
    spool.tube([0,0,z], [0,0,z+.037], .064, m.nickel, 10)
  }
  const covers = SIDES.map(side => {
    const sheet = blanket.mesh(material, 'Membrane cover', body)
    sheet.rotation.z = side === 1 ? Math.PI : 0
    const roll = spool.mesh(material, 'Rolled cover', body)
    return { sheet, roll, side }
  })
  let flap: T.Object3D | undefined
  if (end < 0) {
    const f = new Parts()
    f.box([0, 0, -flapLength / 2], [1.332,.045,flapLength], m.film, .011)
    for (const side of SIDES) {
      f.box([side*.325,-.024,-flapLength/2], [.63,.008,flapLength-.05], m.silver)
      f.tube([side*.56, 0, 0], [side*.56, .009, -.55], .023, m.nickel, 8)
    }
    f.tube([-.72, 0, 0], [.72, 0, 0], .042, m.nickel)
    flap = f.mesh(material, 'Aft momentum flap', body)
    flap.position.set(0,-.151,run)
  }
  return (f: Flight) => {
    const p = pallet(end, f)
    crank.rotation.x = -p.tilt * .545
    body.position.set(0, p.y, p.root)
    body.rotation.x = -p.tilt
    if (flap) flap.rotation.x = -99 * DEG * f.flap
    for (const { side, roll, sheet } of covers) {
      const k = wound(end, side === end ? 1 : -1, f)
      const peel = clamp(k/.72)
      const radius = Math.sqrt(peel)
      const reel = .72 * peel + .151*ease(.72,.84,k)
      const rest = ease(.84,1,k)
      sheet.visible = peel < .998
      sheet.scale.x = 1 - peel
      sheet.position.set(side*.72, .467, run/2)
      roll.visible = k > .001
      roll.scale.x = roll.scale.y = radius
      roll.position.set(side * Math.max(reel, .067*radius), .484 + .064*radius - .553*rest, run/2)
    }
  }
}

// A hollow tube with a turned edge, not nested disks across the bore.
function cylinder(part: Parts, side: Side, length: number, radius: number, finish: number) {
  const axis = (u: number): Point => [side*u,0,0]
  const wall = (a: number,b: number,r: number,r2: number,m: number) =>
    part.tube(axis(a),axis(b),r,m,16,r2,false)
  const end = (u: number,r: number) => {
    const pt = (phi: number, d: number): Point => [side*u,d*Math.sin(phi),d*Math.cos(phi)]
    for(let i=0;i<16;i++) {
      const a=i*Math.PI/8, b=(i+1)*Math.PI/8
      part.quad(pt(a,r),pt(b,r),pt(b,radius-.004),pt(a,radius-.004),m.aluminium)
    }
  }
  wall(-length,0,radius-.004,radius-.004,m.dark)
  wall(-length,-.032,radius,radius,finish)
  wall(-.032,-.027,radius,radius+.006,m.steel)
  wall(-.027,-.009,radius+.006,radius+.006,m.dark)
  wall(-.009,0,radius+.006,radius+.004,m.nickel)
  end(-length,radius)
  end(0,radius+.004)
}

function midBoom(root: T.Object3D, material: T.Material, side: Side) {
  const base = group(root, 'Telescoping mid-boom')
  const b = new Parts()
  b.box([0, 0, 0], [.132, .216, .427], m.film, .023)
  b.tube([0,0,0], [0,.22,0], .059, m.steel, 10)
  b.tube([-side*.068,boomY+.228,0], [0,boomY+.228,0], .053, m.nickel, 16)
  spreader(b, 0, 0)
  const tip = b.mesh(material, 'Outer spreader', base)
  const sleeves = Array.from({ length: boomStages }, (_, i) => {
    const part = new Parts()
    cylinder(part,side,sleeveLength,sleeve(i,boomStart).radius,i === boomStages-1 ? m.film : m.steel)
    return part.mesh(material, 'Mid-boom sleeve', base)
  })
  const housing = new Parts()
  cylinder(housing,side,cassette.end-cassette.start,cassette.radius,m.film)
  for (const d of [.182,.78]) {
    housing.box([-side*d,-.133,0],[.089,.015,.242],m.nickel,.005)
    housing.tube([-side*d,-.135,-.106],[-side*d,-.078,-.106],.021,m.dark,8)
    housing.tube([-side*d,-.135,.106],[-side*d,-.078,.106],.021,m.dark,8)
  }
  housing.mesh(material,'Boom cassette',base).position.set(side*cassette.end,boomY,0)
  return (f: Flight) => {
    const x = boom(side, f)
    tip.position.set(x, -.228, 0)
    sleeves.forEach((part,i) => part.position.set(side*sleeve(i,Math.abs(x)).end,boomY,0))
  }
}

// The cloth is a regular grid. Its two local tangents give the normal at
// each vertex without re-walking and accumulating all the indexed faces.
function updateNormals(points: T.TypedArray, normals: T.TypedArray, start: number, sign: number) {
  const row = 3*(across+1)
  let k = start
  for (let j=0;j<=along;j++) for (let i=0;i<=across;i++,k+=3) {
    const a = i ? k-3 : k, b = i<across ? k+3 : k
    const c = j ? k-row : k, d = j<along ? k+row : k
    const ux=points[b]-points[a], uy=points[b+1]-points[a+1], uz=points[b+2]-points[a+2]
    const vx=points[d]-points[c], vy=points[d+1]-points[c+1], vz=points[d+2]-points[c+2]
    const x=vy*uz-vz*uy, y=vz*ux-vx*uz, z=vx*uy-vy*ux
    const scale = sign/Math.sqrt(x*x+y*y+z*z)
    normals[k]=x*scale
    normals[k+1]=y*scale
    normals[k+2]=z*scale
  }
}

/** One buffer for all 20 connected quadrants. Its topology and UV seams never
 * change. In particular, reversing a drag doesn't exchange any geometry. */
function membranes(root: T.Object3D, material: T.Material) {
  const b = new Parts(), point: Point = [0, 0, 0]
  const stride = across + 1
  // Draw the buried parts of the three inner sheets last. While the covers
  // are closed, we need only their rims and the bend at the pallet roots.
  const covered: number[] = []
  for (let l = 0; l < SHIELD.layers; l++) for (const end of SIDES) for (const side of SIDES) {
    for (let j = 0; j <= along; j++) for (let i = 0; i <= across; i++) {
      const k = b.v(point, [0,1,0], m.membrane + (l << 16), side * i / across, end * j / along)
      if (i && j) {
        const left = side === end ? k-1 : k-stride
        const right = side === end ? k-stride : k-1
        if (l > 0 && l < SHIELD.layers-1 && j > 8 && j <= along-2 && i <= across-4) covered.push(k-stride-1, left, k, right)
        else b.face(k-stride-1, left, k, right)
      }
    }
  }
  for (let i=0; i<covered.length; i+=4) b.face(covered[i],covered[i+1],covered[i+2],covered[i+3])
  const skin = b.mesh(material, 'Five Kapton membranes', root)
  const exposed = skin.geometry.index!.count - (covered.length / 4) * 6
  skin.frustumCulled = false
  const pos = skin.geometry.getAttribute('position') as T.BufferAttribute
  const normals = skin.geometry.getAttribute('normal') as T.BufferAttribute
  pos.setUsage(T.DynamicDrawUsage)
  normals.setUsage(T.DynamicDrawUsage)
  const count = stride*(along+1)
  const folds = Array.from({length:count},(_,i) => creases((i%stride)/across,Math.floor(i/stride)/along))
  const last: string[] = []
  const wire = new T.BufferGeometry()
  const line = new T.BufferAttribute(new Float32Array(SHIELD.layers * 6 * 3 * 2 * 3), 3)
  wire.setAttribute('position', line)
  const cables = new T.LineSegments(wire, new T.LineBasicMaterial({ color: 0xaca19c, transparent: true, opacity:.64, depthWrite: false }))
  cables.frustumCulled = false
  cables.name = 'Corner tension lines'
  root.add(cables)

  return (f: Flight, section:number) => {
    skin.geometry.setDrawRange(0, f.covers > 0 ? Infinity : exposed)
    let quadrant=0, j=0, changed=false
    pos.clearUpdateRanges()
    normals.clearUpdateRanges()
    const tie = (from: Point, to: Point) => {
      line.setXYZ(j++, ...from)
      line.setXYZ(j++, ...to)
    }
    for (let layer = 0; layer < SHIELD.layers; layer++) for (const end of SIDES) {
      const p = pallet(end, f)
      for (const side of SIDES) {
        const cloth = fabric(side, p, layer, f)
        // The other pallet and the opposite side keep their vertex data.
        const key = [p.open,cloth.spread,cloth.tight,cloth.raised,section].join(',')
        if (key !== last[quadrant]) {
          last[quadrant] = key
          changed = true
          const start = quadrant*count*3
          let dst = start, src=0
          for (let v = 0; v <= along; v++) {
            const row = foldRow(cloth, v/along)
            for (let u = 0; u <= across; u++) {
              filmPoint(row,u/across,point,folds[src++])
              pos.array[dst++]=point[0]
              pos.array[dst++]=cutawayHeight(point[1],layer,cloth.raised,section)
              pos.array[dst++]=point[2]
            }
          }
          updateNormals(pos.array,normals.array,start,side*end)
          pos.addUpdateRange(start,count*3)
          normals.addUpdateRange(start,count*3)
        }
        quadrant++
        const level = .288 + SHIELD.rimGap * layer
        const post = onTray(p, side *.723, level, p.length + .035)
        tie(post, filmPoint(foldRow(cloth, 1), 1))
        tie(post, filmPoint(foldRow(cloth, .983), 1))
        tie(post, filmPoint(foldRow(cloth, 1), .79))
        if (end > 0) {
          const head: Point = [boom(side, f), level - .228, 0]
          tie(head, filmPoint(foldRow(cloth, 0), 1))
          tie(head, filmPoint(foldRow(cloth, .027), 1))
          const other = fabric(side, pallet(-1, f), layer, f)
          tie(head, filmPoint(foldRow(other, .027), 1))
        }
      }
    }
    cables.material.opacity = .64 * ease(.022,.12,f.portBoom)
    cables.visible = cables.material.opacity > 0
    if (changed) line.needsUpdate = pos.needsUpdate = normals.needsUpdate = true
  }
}

export function shield(root: T.Object3D, material: T.Material, film: T.Material) {
  const trays = SIDES.map(s => palletRig(root, material, s))
  const arms = SIDES.map(s => midBoom(root, material, s))
  const cloth = membranes(root, film)
  let last = -1, previous = 0
  return (f: Flight, section=0) => {
    const value = Math.min(.779, Math.max(.138, f.t))
    if (value === last && section===previous) return
    previous=section
    last = value
    for (const tray of trays) tray(f)
    for (const arm of arms) arm(f)
    cloth(f,section)
  }
}
