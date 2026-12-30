import { describe, expect, it } from 'vitest'
import { Mesh, MeshStandardMaterial } from 'three'
import { createPlatform } from './platform'
import { energyTrace, RECOVERY } from './fabrication'
import { heatPosition, temperatureColor, thermalPaint, THERMAL_STOPS } from './thermal'
import { clipOffset, SECTION, sectionFaces } from './section'
import { advance, start } from './tour'

describe('Electric car • surface and thermal instruments',()=>{
  it('uses the same ticks for the bar and all coloured surfaces and restores each metal',()=>{
    for(const [t,hex] of THERMAL_STOPS)expect(temperatureColor(t).getHexString()).toBe(hex.slice(1))
    expect(heatPosition(-20)).toBe(0)
    expect(heatPosition(48)).toBe(.5)
    expect(heatPosition(172)).toBe(1)
    const part=new MeshStandardMaterial({color:0x406e82,emissive:0x06231d,metalness:.72})
    const before=part.clone()
    const paint=thermalPaint(part)
    paint(23,1)
    const cold=part.color.clone()
    paint(70,1)
    expect(part.color.r).toBeGreaterThan(cold.r)
    expect(part.color.b).toBeLessThan(cold.b)
    paint(70,0)
    expect(part.color).toEqual(before.color)
    expect(part.emissive).toEqual(before.emissive)
    expect(part.metalness).toBe(before.metalness)
    part.dispose();before.dispose()
  })
  it('keeps the coolant route visible at rest without drawing flow arrows or a second line',()=>{
    const line=energyTrace([[0,0,0],[1,0,0]],.064,9)
    const {uniforms}=line.mesh.material
    line.set(1,0,false,RECOVERY,.86)
    expect(line.mesh.visible).toBe(true)
    expect(uniforms.guide.value).toBe(.86)
    expect(uniforms.strength.value).toBe(0)
    expect(uniforms.tint.value.getHex()).toBe(RECOVERY)
    line.set(2,1,false,RECOVERY,.86)
    expect(uniforms.strength.value).toBe(1)
    expect(uniforms.shift.value).toBe(2)
    line.set(3,0)
    expect(line.mesh.visible).toBe(false)
    expect(uniforms.guide.value).toBe(0)
    line.mesh.geometry.dispose()
    line.mesh.material.dispose()
  })

  it('batches the bus bars but keeps the removable cells on the live thermal map',()=>{
    const platform=createPlatform(), car=start('heat').car
    const fixed=platform.pack.getObjectByName('modules')!
    const lifted=platform.pack.getObjectByName('Nine-cell module')!
    const finishes=(part:typeof fixed)=>new Set(part.children
      .filter((o):o is Mesh<import('three').BufferGeometry,MeshStandardMaterial> =>
        o instanceof Mesh && o.material instanceof MeshStandardMaterial)
      .map(o=>o.material))
    const tray=finishes(fixed), row=finishes(lifted)
    const shared=[...row].filter(m=>tray.has(m))
    expect(shared).toHaveLength(2)
    expect([...row].filter(m=>m.vertexColors)).toHaveLength(1)
    const before=[...row].map(m=>m.color.getHex())
    const update=(map:number)=>platform.update(car,0,0,1,0,1,true,1,map)
    update(1)
    expect(lifted.position.y).toBeGreaterThan(fixed.position.y)
    for(const [i,m] of [...row].entries()) {
      expect(m.color.getHex()!==before[i]).toBe(shared.includes(m))
    }
    update(0)
    expect([...row].map(m=>m.color.getHex())).toEqual(before)
  })
  it('heats the drive more quickly than the pack and increases cooling under load',()=>{
    const flat=start('heat'),hill=start('heat')
    flat.grade=0
    hill.grade=12
    for(let n=0;n<124;n++) {
      advance(flat,.1)
      advance(hill,.1)
    }
    expect(hill.car.motorC-flat.car.motorC).toBeGreaterThan(9)
    expect(hill.car.coolingKW).toBeGreaterThan(flat.car.coolingKW)
    expect(hill.car.packC).toBeLessThan(hill.car.motorC)
    expect(hill.car.packC).toBeGreaterThan(flat.car.packC)
  })
  it('closes the centre slice without gaps in the cabin or shell outline',()=>{
    const cut=sectionFaces()
    const z=clipOffset(SECTION)
    expect(cut.root.visible).toBe(false)
    const finishes: Record<string,number> = {}
    cut.root.traverse(o=>{
      if(!('isMesh' in o)||!('geometry' in o))return
      const g=o.geometry as import('three').BufferGeometry
      g.computeBoundingBox()
      expect(g.boundingBox!.min.z).toBeGreaterThan(z-.027)
      expect(g.boundingBox!.max.z).toBeLessThan(z+.027)
      expect(Number.isFinite(g.boundingBox!.max.x)).toBe(true)
      // Each rigid part is now one draw. Count the finishes on its actual
      // vertices so losing e.g. a layer of seat foam fails the test.
      const rgb=g.getAttribute('color'), mr=g.getAttribute('uv')
      expect(rgb.count).toBe(g.getAttribute('position').count)
      expect(mr.count).toBe(rgb.count)
      const paints=new Set<string>()
      for(let i=0;i<rgb.count;i++) {
        paints.add([rgb.getX(i),rgb.getY(i),rgb.getZ(i),mr.getX(i),mr.getY(i)].join())
      }
      finishes[o.parent!.name]=paints.size
      g.dispose()
    })
    expect(finishes).toEqual({'Closed cabin sections':4,Hems:3,'Case section':2})
  })
})
