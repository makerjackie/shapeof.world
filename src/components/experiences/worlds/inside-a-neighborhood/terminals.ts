import * as T from 'three'
import type { Assembly } from './plan'
import type { Journey } from './journey'
import { smooth } from './model'
import { facing, terminalPose } from './terminals/lens'
import { mounting, fascia, neighbour } from './terminals/wall'
import { jack } from './terminals/jack'
import { cable } from './terminals/pairs'
import { patch } from './terminals/plug'
import { traffic } from './terminals/traffic'

/** All three room outlets share one detailed model at the actual home-run end.
 * The two bedroom drops are spare. Only the TV has a patch lead and mains plug. */
export function createTerminals(j:Journey):Assembly {
  const root=new T.Group()
  root.scale.setScalar(.001)
  const face=fascia(root),socket=jack(root),loom=cable(root)
  const wall=mounting(root)
  let tv:ReturnType<typeof patch>|undefined,power:T.Group|undefined
  // The cropped lead ends on the same vertical as the room-scale TV cable.
  const lead=(j.layout.byId['livingPort-tv'].points[1][0]-j.layout.p.livingPort[0])*1000
  const show=traffic(root,lead)
  return {
    root,
    update(v){
      const {focus:k,progress:t}=v
      if(k!=='livingPort'&&k!=='roomPort'&&k!=='bedPort')return
      const living=k==='livingPort',at=j.layout.p[k]
      root.position.fromArray(at)
      root.rotation.y=Math.PI*.5*facing(k)
      root.userData.pick=k
      wall(living)
      const pose=terminalPose(t)
      const {jack:z,cover,lift,plug,open}=pose
      face.position.set(0,lift,cover)
      socket.g.position.z=z
      socket.shell.position.set(1.15*open,18.97*open,-1.1*open)
      loom(pose)
      if(living){
        tv??=patch(root,lead)
        power??=neighbour(root)
        const [x,y,s]=j.layout.p.socket
        power.position.set((at[2]-s)*1000,(y-at[1])*1000,(x-at[0])*1000)
        tv.g.position.z=plug
        tv.clip.rotation.x=-.16*(smooth(t,0,.038)-smooth(t,.054,.14))
      }
      if(tv)tv.g.visible=living
      if(power)power.visible=living
      show(living&&v.video&&v.powered.tv&&j.net.wired&&j.net.router,v.time,t,pose)
    }
  }
}
