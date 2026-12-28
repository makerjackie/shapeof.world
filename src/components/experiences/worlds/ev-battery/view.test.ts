import { PerspectiveCamera, Vector3 } from 'three'
import { expect, it } from 'vitest'
import { fitProbe, rig } from './view'

// Actual control extents on a short phone, its rotation, and a wide phone.
// Include a near-square split window where fitting by height alone clips a foil.
it.each([
  [320,568,265,77,260,443],
  [568,320,227,69,252,219],
  [390,844,343,86,318,679],
  [844,390,338,70,249,289],
  [768,760,292,94,365,594],
])('keeps the disc clear of the controls at %d × %d',(width,height,right,top,bottom,rail)=>{
  const portrait = width<=height, ratio = width/height
  const base = rig('charge',portrait,ratio,false,false,height<480)
  const adjusted = fitProbe(base,width,height,{ right,top,bottom,rail })
  expect(adjusted.yaw).toBe(base.yaw)
  expect(adjusted.pitch).toBe(base.pitch)
  if (width===390 || width===844) expect(adjusted.away).toBe(base.away)
  const { away,yaw,pitch,tx,ty,tz,fov } = adjusted
  const camera = new PerspectiveCamera(fov,ratio,away*.04,away*60)
  const angle = Math.PI/2+yaw
  camera.position.set(tx+Math.cos(angle)*Math.cos(pitch)*away,
    ty+Math.sin(pitch)*away,tz+Math.sin(angle)*Math.cos(pitch)*away)
  camera.lookAt(tx,ty,tz)
  camera.projectionMatrix.elements[8] = -adjusted.x
  camera.projectionMatrix.elements[9] = -adjusted.y
  camera.updateMatrixWorld()
  for (let i=0;i<24;i++) {
    const phase = i*Math.PI/12
    const p = new Vector3(10*Math.cos(phase),43+10*Math.sin(phase),-4).project(camera)
    const x = (1+p.x)*width/2, y = (1-p.y)*height/2
    expect(x).toBeGreaterThan(portrait ? 0 : right)
    expect(x).toBeLessThan(width)
    expect(y).toBeGreaterThan(portrait ? bottom : 48)
    expect(y).toBeLessThan(rail)
  }
})
