import { describe, expect, it } from 'vitest'
import { Vector3 } from 'three'
import { Director } from './camera'
import { gauge } from './tools/gauge'
import { start } from './tour'
import { hillCrop } from './hill-card'

describe('Electric car • share framing', () => {
  it('fits the sedan and charge post without moving the camera on the page',()=>{
    for(const [w,h] of [[1440,900],[1280,1024],[820,1180],[1024,1024],[844,390],[667,375],[390,844],[360,640]]) {
      for(const id of ['car','plug'] as const) {
        const d=new Director(), state=start(id)
        d.update(state,0,w,h,0,true,false,0)
        const matrix=d.eye.projectionMatrix.clone(), photo=d.photo(state,1080,918)
        expect(photo.position).toEqual(d.eye.position)
        expect(photo.quaternion.equals(d.eye.quaternion)).toBe(true)
        expect(d.eye.projectionMatrix).toEqual(matrix)
        const points=[...gauge.body,...gauge.lid].map(p=>new Vector3().fromArray(p))
        points.push(new Vector3(-2.2,.52,.74),new Vector3(-2.2,.52,-.74))
        if(id==='plug')points.push(new Vector3(3.26,0,1.67),new Vector3(3.21,1.79,1.64))
        const places=points.map(p=>p.project(photo))
        const x=places.map(p=>p.x),y=places.map(p=>p.y)
        expect(Math.max(...x.map(Math.abs))).toBeLessThan(.97)
        expect(Math.max(...y.map(Math.abs))).toBeLessThan(.9)
      }
    }
  })
  it('uses the lens shift, keeps the crop on screen and preserves the projection', () => {
    for (const [w,h,cx,cy] of [
      [1440,900,.616,.444], [844,390,.622,.38], [390,844,.46,.486],
      [320,568,.482,.502], [2048,2048,.616,.444], [2400,820,.616,.444],
    ]) {
      const {x,y,sw,sh} = hillCrop(w,h,cx,cy)
      expect(sw/sh).toBeCloseTo(1080/600,8)
      expect(x).toBeGreaterThanOrEqual(0)
      expect(y).toBeGreaterThanOrEqual(0)
      expect(x+sw).toBeLessThanOrEqual(w)
      expect(y+sh).toBeLessThanOrEqual(h)
      if (w>1.5*h) expect((cx*w-x)/sw).toBeCloseTo(.5,6)
      expect((cy*h-y)/sh).toBeCloseTo(.45,6)
    }
  })
})
