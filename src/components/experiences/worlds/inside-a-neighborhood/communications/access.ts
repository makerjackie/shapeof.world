import * as T from 'three'
import type { Journey } from '../journey'
import type { Assembly } from '../plan'
import { bake, ball, box, group, mat, mesh } from '../kit'
import { aperture, body, disk, ink, led, live, mint, panel, screw } from './forms'

/** The public face of a fictional entry panel. This is a call receipt.
 * The system that decides access is separate and outside the model. */
export function access(j:Journey):Assembly{
  const root=body('access')
  root.position.fromArray(j.layout.p.access)
  root.rotation.y=Math.PI
  const plate=group(root),brass=mat('#b4996d',.285,.56)
  const dark=mat('#23303e',.26,.39),glass=mat('#0e1926',.13,.4)
  const signal=live(),check=live(),online=live()
  panel(plate,[0,0,-35],[212,441,71],7,1.2,dark)
  for(const edge of [-1,1])box(plate,[edge*101,0,1],[2,441,1.5],ink)
  panel(plate,[0,0,16],[183,233,34],16,5.6,brass)
  panel(plate,[0,0,35],[176,226,6],14,2,dark)
  panel(plate,[0,0,39],[161,212,6],12,1.8,glass)
  for(const x of [-78,78])for(const y of [-103,103])screw(plate,[x,y,37.8],1.97)
  // Slightly recessed illuminated bezel and separate acknowledgement glyph.
  disk(plate,[0,14,42.42],59.1,1.31,dark,64)
  disk(plate,[0,14,43.28],55.3,1.31,brass,64)
  disk(plate,[0,14,44.3],52.9,1.14,ink,64)
  disk(plate,[0,14,45.21],49.1,1.63,glass,64)
  const ring=mesh(plate,new T.TorusGeometry(46,2.21,8,72),signal,[0,14,46.1])
  ring.castShadow=false
  // A check and the status lights can also be read without colour.
  const glyph=group(plate,[0,14,46.9])
  box(glyph,[-14.21,-6.3,0],[22,6,.92],check,.44).rotation.z=-.785
  box(glyph,[7.5,0,0],[44,6,.93],check,.44).rotation.z=.785
  for(let i=0;i<3;i++)aperture(plate,[(i-1)*16.9,-57,42.35],2.12,i===1?online:ink)
  for(let k=-7;k<=7;k++){
    const x=k*6.42
    panel(plate,[x,-82,42.1],[2.85,8.9,.52],1.36,.24,'#33414a')
    panel(plate,[x,-82,42.54],[1.97,8.05,.37],.98,.18,'#080c14')
  }
  const glint=ball(plate,[-25,47,46.3],[11,1.4,.21],'#62707c')
  glint.rotation.z=.62
  bake(plate)
  return {root,update(v){
    const alive=j.e.feed.emergency
    const connected=j.net.lan
    led(online,alive,connected?mint:'#f5a957',.94)
    led(signal,connected,v.entryReply?mint:'#7caed6',v.entryReply?1.55:.4+.13*Math.sin(v.time*2))
    led(check,v.entryReply,mint,1.7)
  }}
}
