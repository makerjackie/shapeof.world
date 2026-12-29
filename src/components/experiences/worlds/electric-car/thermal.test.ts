import { describe, expect, it } from 'vitest'
import { MeshStandardMaterial } from 'three'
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
