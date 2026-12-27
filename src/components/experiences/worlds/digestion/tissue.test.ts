import { describe, expect, it } from 'vitest'
import { relief, sheet, turn } from './tissue'

describe('digestive tissue meshes', () => {
  it('stitches cylinder normals but retains independent texture coordinates at the seam', () => {
    const geo = sheet(12, 3, (u,v,p,c) => {
      p.set(Math.cos(turn*u), Math.sin(turn*u), v)
      if (u === 0) c.setRGB(.25, .5, .75)
    })
    const { normal, uv, color } = geo.attributes
    expect(geo.index?.array).toBeInstanceOf(Uint16Array)
    expect(geo.index?.count).toBe(12*3*6)
    expect(Array.from(geo.index!.array.slice(0,6))).toEqual([0,1,13,1,14,13])
    expect(Array.from(geo.index!.array.slice(-6))).toEqual([37,38,50,38,51,50])
    for (let j=0; j<=3; j++) {
      const a = j*13, b = a+12
      expect([uv.getX(a),uv.getX(b)]).toEqual([0,1])
      expect([color.getY(a),color.getY(b)]).toEqual([.5,1])
      expect(normal.getX(a)).toBeGreaterThan(.9)
      expect(normal.getX(b)).toBe(normal.getX(a))
      expect(normal.getY(b)).toBe(normal.getY(a))
    }
    geo.dispose()
  })

  it('avoids the reserved WebGL index when a surface reaches 65,536 vertices', () => {
    const geo = sheet(255,255,(u,v,p)=>{p.set(u,v,0)},false)
    expect(geo.index?.array).toBeInstanceOf(Uint32Array)
    expect(geo.index!.array.at(-2)).toBe(65535)
    expect(geo.attributes.position.count).toBe(65536)
    geo.dispose()
  })

  it('varies relief by seed while independent lens repeats and disposal preserve the same pixels', () => {
    const a = relief(371,4,3), b = relief(371,1,2), c = relief(372,4,3)
    expect(a.image.data).not.toBe(b.image.data)
    expect(a.repeat.toArray()).toEqual([4,3])
    expect(b.repeat.toArray()).toEqual([1,2])
    a.dispose()
    const pixels = b.image.data as Uint8Array
    expect(pixels.every((v,i)=>v===a.image.data![i])).toBe(true)
    expect(pixels.some((v,i)=>v!==c.image.data![i])).toBe(true)
    b.dispose()
    c.dispose()
  })
})
