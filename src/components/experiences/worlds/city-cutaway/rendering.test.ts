import { Group, PerspectiveCamera, Texture, Vector3, type BufferGeometry, type Mesh, type MeshStandardMaterial } from 'three'
import { describe, expect, it } from 'vitest'
import { coupe, distantCoupe, roadWheel } from './car'
import { HERO } from './car-motion'
import { PAINT } from './car-skin'
import { bicycle } from './cycle'
import { DetailBands, detailWeight, pixelsPerMetre } from './detail'
import { motorcar } from './motorcars'
import { omnibus } from './omnibus'
import { ids } from './story'
import { chassis, type Chassis, type Vehicle } from './vehicle-body'
import { aim, descent, viewFor } from './view'
import { disposeTree } from './workshop'

describe('Resolution of the cut face', () => {
  it('fades narrow bars in monotonically over a finite range of pixel widths', () => {
    expect(detailWeight(.9)).toBe(0)
    expect(detailWeight(2.5)).toBe(1)
    expect(detailWeight(1.68)).toBeCloseTo(.5)
    for (let i = 1; i <= 300; i++) {
      const diff = detailWeight(i / 100) - detailWeight((i-1) / 100)
      expect(diff).toBeGreaterThanOrEqual(0)
      expect(diff).toBeLessThan(.01)
    }
  })

  it('keeps the elevation behind the fading bars in both zoom directions', () => {
    const bands = new DetailBands(), wall = new Group(), camera = new PerspectiveCamera(26)
    camera.position.z = 12
    camera.updateMatrixWorld()
    bands.add(wall,'rail',.07,{ w:2,h:1,at:[0,0,0] },new Texture(),kit => {
      kit.rod([-1,0,0],[1,0,0],.035,0x6a7880)
    })
    type Part = Mesh<BufferGeometry,MeshStandardMaterial>
    const sheet = wall.getObjectByName('rail / elevation') as Part
    const solid = wall.getObjectByName('rail')!
    const bar = solid.children[0] as Part
    const width = .07 * pixelsPerMetre(camera,1,new Vector3())
    for (const px of [.5,1.2,1.68,2,3,2,1.68,1.2,.5]) {
      bands.update(camera,px/width)
      const front = solid.visible ? bar.material.opacity : 0
      const back = sheet.visible ? sheet.material.opacity : 0
      expect(front + (1-front)*back).toBeGreaterThan(.86)
      if (px === .5) expect([front,back]).toEqual([0,1])
      if (px === 3) expect([front,back]).toEqual([1,0])
      if (px === 1.68) {
        expect(front).toBeGreaterThan(0)
        expect(back).toBeGreaterThan(0)
        expect(sheet.renderOrder).toBeLessThan(bar.renderOrder)
      }
    }
    disposeTree(wall)
  })

  for (const [w,h] of [[1440,900],[390,844],[360,640],[844,390],[667,375]]) {
    it(`matches projected pixel size and keeps the block in the depth range at ${w}×${h}`, () => {
      const camera = new PerspectiveCamera(26)
      const views = ids.flatMap(step => [false,true].map(detail => viewFor({step,detail,acted:detail}, w/h)))
      for (let i=0; i<=10; i++) views.push(descent(i/10,w/h))
      for (const shot of views) {
        aim(camera,shot,w,h)
        const point = new Vector3(...shot.slice(0,3))
        const unit = point.clone().add(new Vector3().setFromMatrixColumn(camera.matrixWorld,1))
        const measure = (unit.project(camera).y - point.clone().project(camera).y) * h/2
        expect(pixelsPerMetre(camera,h,point)).toBeCloseTo(measure,6)
        expect(camera.near).toBeGreaterThan(0)
        for (const x of [-60,80]) for (const y of [-24,51]) for (const z of [-40,11]) {
          const depth = -new Vector3(x,y,z).applyMatrix4(camera.matrixWorldInverse).z
          if (depth <= 1.2) continue
          expect(depth).toBeGreaterThan(camera.near)
          expect(depth).toBeLessThan(camera.far)
        }
      }
    })
  }
})

/** Check the actual wheel vertices rather than just the input radius.
 * An off-by-one tessellation can leave both rear wheels above the road. */
function contacts(geometry:BufferGeometry, spec:Chassis) {
  const p=geometry.getAttribute('position')
  geometry.computeBoundingBox()
  expect(geometry.boundingBox!.min.y).toBeCloseTo(0,5)
  for (const axle of [spec.front,spec.rear]) for (const side of [-1,1]) {
    let touches=false
    for (let i=0; i<p.count; i++) {
      if (Math.abs(p.getX(i)-axle) < .001 && Math.abs(p.getY(i)) < .001 &&
          Math.abs(p.getZ(i)-side*spec.track) < spec.radius*.35) {
        touches=true
        break
      }
    }
    expect(touches).toBe(true)
  }
}

describe('Paint across the front of each car', () => {
  for (const kind of ['taxi','suv','van','saloon'] as const) {
    it(`keeps the ${kind} bonnet, wings and nose smooth across panel boundaries`, () => {
      const {shell,trim}=motorcar(kind)
      const {position,normal,finish}=shell.attributes
      const shared=new Map<string,Vector3>()
      let joins=0
      for (let i=0; i<position.count; i++) {
        const x=position.getX(i), y=position.getY(i)
        if (finish.getW(i)!==PAINT || x<chassis[kind].length*.4 || y<.6 || y>1.055) continue
        const key=[x,y,position.getZ(i)].map(v=>v.toFixed(5)).join(',')
        const direction=new Vector3().fromBufferAttribute(normal,i)
        expect(direction.length()).toBeCloseTo(1,6)
        const other=shared.get(key)
        if (other) {
          // Double-sided patches can have opposite triangle winding.
          expect(Math.abs(direction.dot(other))).toBeCloseTo(1,6)
          joins++
        } else shared.set(key,direction)
      }
      expect(joins).toBeGreaterThan(30)
      shell.dispose()
      trim.dispose()
    })
  }
})

describe('Wheels on the avenue', () => {
  for (const kind of Object.keys(chassis) as Vehicle[]) {
    it(`puts the ${kind} on its own two axles and preserves its silhouette without trim`, () => {
      const {shell,trim}=kind==='bike' ? bicycle() : kind==='bus' ? omnibus() : motorcar(kind)
      const spec=chassis[kind]
      contacts(shell,spec)
      const size=shell.boundingBox!.getSize(new Vector3())
      // The city bus has two outboard mirrors ahead of the front glass.
      expect(Math.abs(size.x-spec.length)).toBeLessThan(kind==='bus' ? .33 : .23)
      expect(Math.abs(size.y-spec.height)).toBeLessThan(.26)
      expect(size.z).toBeGreaterThan(.83*spec.width)
      for (const part of [shell,trim]) {
        for (const attr of Object.values(part.attributes)) expect(attr.array.every(Number.isFinite)).toBe(true)
        expect(part.getIndex()!.count).toBeGreaterThan(0)
        part.dispose()
      }
    })
  }

  it('keeps both resolutions of the rain close-up and the parked models grounded', () => {
    const {body,windows,trim:lines}=coupe()
    const far=distantCoupe()
    expect(far.getIndex()!.count).toBeLessThan(body.getIndex()!.count / 2)
    contacts(far,chassis.saloon)
    for (const mobile of [false,true]) {
      const wheel=roadWheel(mobile)
      wheel.computeBoundingBox()
      expect(wheel.boundingBox!.min.y).toBeCloseTo(-HERO.radius,3)
      wheel.dispose()
    }
    const {shell,trim}=motorcar('saloon',true)
    contacts(shell,chassis.saloon)
    for (const attr of Object.values(lines.attributes)) expect(attr.array.every(Number.isFinite)).toBe(true)
    for (const mesh of [far,body,windows,lines,shell,trim]) mesh.dispose()
  })
})
