import * as T from 'three'
import { bake, box, group, mat, pipe, rod, shade } from '../kit'
import { hub, ROOF, type Frame, type P } from '../plan'
import { machineSlab, stairX } from './mechanics'
import { brass, concrete, dark, graphite, ink, lamp, pale, steel, stone, zinc } from './palette'

/** Recessed terrace, dedicated lift headhouse, stair caps, exhaust cowls and rainwater drain. */
export function roof(parent:T.Group){
  const base=group(parent,[0,ROOF,0],'roof')
  const lights=lamp(0xbe6143,0xff583d,.98)
  const metal=mat(0x8c999a,.37,.48)
  const charcoal=0x414c52
  const m=machineSlab-ROOF+2.98
  box(base,[6,-.098,-3.153],[24.329,.212,15.696],concrete)
  for(let i=0;i<=12;i++)box(base,[-6+.001+i*2,.01,-3.163],[.018,.008,15.571],0x77796d)
  for(let i=1;i<8;i++)box(base,[6,.009,-11+i*1.956],[24.282,.009,.018],0x858475)
  for(const z of [4.436,-10.89]){
    box(base,[6,.537,z],[24.318,1.095,.185],pale)
    box(base,[6,1.103,z],[24.447,.104,.29],dark)
    box(base,[6,.099,z+.164*Math.sign(z)],[24.545,.309,.368],stone)
    rod(base,[-6.04,1.26,z],[18.04,1.26,z],.024,metal)
    for(let i=0;i<=12;i++){
      rod(base,[-6+i*2,1.146,z],[-6+i*2,1.26,z],.017,metal,undefined,6)
    }
  }
  for(const x of [-6.074,18.074]){
    box(base,[x,.536,-3.213],[.181,1.097,15.332],stone)
    box(base,[x,1.108,-3.213],[.299,.119,15.421],dark)
    box(base,[x,.099,-3.213],[.488,.316,15.946],stone)
    rod(base,[x,1.26,-10.89],[x,1.26,4.436],.024,metal)
    for(const z of [-10.83,4.32]){
      rod(base,[x,1.132,z],[x,2.022,z],.037,metal)
      rod(base,[x,1.976,z],[x,2.11,z],.069,lights)
    }
  }
  // A slatted soffit over the two top-floor balconies.
  for(const x of [.30,11.70]){
    box(base,[x,.036,5.143],[4.507,.329,1.75],stone,.019,'balcony')
    box(base,[x,-.161,5.203],[4.334,.079,1.538],graphite,0,'balcony')
    for(let i=0;i<18;i++)box(base,[x-2.052+i*.241,-.238,5.221],[.083,.119,1.398],brass,0,'balcony')
    box(base,[x,.247,5.872],[4.507,.229,.308],pale,0,'balcony')
  }
  // The machine room is centred on the two shafts. Stair access remains independent at both ends.
  const room=group(base,undefined,'machine')
  box(room,[5.074,m*.5,-8.677],[7.287,m,4.063],stone,.019)
  box(room,[5.074,m+.092,-8.677],[7.687,.214,4.596],pale,.012)
  box(room,[5.074,m-.119,-8.677],[7.493,.221,4.381],dark)
  for(const x of [2.257,6.766]){
    box(room,[x,2.37,-6.626],[1.264,1.586,.063],ink)
    for(let j=0;j<10;j++)box(room,[x,1.681+j*.153,-6.586],[1.221,.071,.143],metal)
  }
  box(room,[4.157,1.114,-6.591],[1.337,2.233,.128],graphite)
  box(room,[4.157,1.097,-6.523],[1.25,2.174,.043],charcoal)
  rod(room,[4.484,1.113,-6.464],[4.68,1.113,-6.464],.019,steel)
  for(let j=0;j<23;j++)box(room,[1.711+j*.31,2.104,-10.736],[.087,4.209,.138],j%4===0?pale:brass)
  for(const x of stairX){
    box(base,[x,1.449,-7.645],[3.161,2.907,5.839],0xd8d3c9,.012,'stairs')
    box(base,[x,2.811,-7.645],[3.367,.136,6.02],graphite,0,'stairs')
    box(base,[x,3.009,-7.645],[3.446,.292,6.13],stone,.016,'stairs')
    box(base,[x,1.109,-4.664],[1.347,2.221,.149],dark,0,'stairs')
    box(base,[x,1.097,-4.563],[1.223,2.18,.072],0x7f9498,0,'stairs')
    box(base,[x,.063,-4.367],[1.486,.118,.478],pale,0,'stairs')
    box(base,[x+.398,1.057,-4.481],[.177,.044,.093],metal,0,'stairs')
    for(let i=0;i<8;i++)box(base,[x,.332+i*.073,-4.51],[.623,.034,.051],graphite,0,'stairs')
  }
  // Rooftop air paths match the two kitchens and vented waste stacks.
  for(const x of [-5.31,17.31]){
    const flue=group(base,[x,0,-4.21],'roofVent')
    box(flue,[0,.436,0],[.713,.89,.489],pale,.026)
    box(flue,[0,.917,0],[.568,.354,.362],ink)
    for(let i=0;i<4;i++)box(flue,[0,.807+i*.076,0],[.736,.024,.454],metal)
    box(flue,[0,1.173,0],[.903,.133,.611],charcoal,.029)
  }
  for(const x of [5.53,6.47]){
    box(base,[x,.081,-4.23],[.376,.155,.382],pale,.017,'vent')
    rod(base,[x,.146,-4.23],[x,1,-4.23],.072,0x586064,'vent')
    rod(base,[x,.951,-4.23],[x,1.004,-4.23],.093,metal,'vent')
    rod(base,[x,.992,-4.23],[x,1.006,-4.23],.055,ink,'vent')
  }
  const [x,,z]=hub.roofDrain
  box(base,[x,.018,z],[.524,.012,.526],ink,0,'roofDrain')
  for(let i=0;i<10;i++)box(base,[x-.232+i*.051,.029,z],[.023,.013,.506],metal,0,'roofDrain')
  for(const d of [-1,1]){
    box(base,[x,.023,z+d*.27],[.617,.017,.042],zinc,0,'roofDrain')
    box(base,[x+d*.27,.023,z],[.044,.017,.578],zinc,0,'roofDrain')
  }
  // A daylight-grey panel tank, separated from drinking water, feeds the fire riser.
  const tank=group(base,[11.761,0,-7.49],'fire')
  for(const dx of [-1.538,0,1.538])box(tank,[dx,.243,0],[.286,.475,3.226],concrete,.016)
  box(tank,[0,.487,0],[4.236,.14,3.166],graphite)
  box(tank,[0,1.554,0],[4.023,2.006,3.028],metal,.018)
  for(const d of [-1,1]){
    for(let i=0;i<4;i++)for(let j=0;j<2;j++){
      const cx=-1.496+i, cy=1.058+j
      box(tank,[cx,cy,d*1.533],[.975,.975,.091],0x9da9a5,.041)
      box(tank,[cx,cy,d*1.577],[.678,.678,.063],zinc,.026).rotation.z=Math.PI/4
    }
    for(let i=0;i<3;i++)for(let j=0;j<2;j++){
      box(tank,[d*2.012,1.058+j,-1.006+i],[.09,.978,.978],0x9da9a5,.042)
      box(tank,[d*2.064,1.058+j,-1.006+i],[.049,.681,.681],zinc,.022).rotation.x=Math.PI/4
    }
  }
  rod(tank,[1.226,2.577,.828],[1.226,2.717,.828],.329,graphite)
  const supply:P[]=[[0,.912,1.563],[0,.912,2.254],[-1.981,.912,2.254],[-1.981,.036,2.254]]
  pipe(tank,supply,.069,0x944c3f,'fire',.134)
  // Condensers sit on resilient stands. Fan motion is deliberately slowed in close-up.
  const fans=[-2.24,-.59,1.06].map(x=>{
    const fan=group(base,[x,1.364,-1.531],'fan')
    box(base,[x,.122,-1.53],[1.419,.227,1.47],graphite,.032,'fan')
    box(base,[x,.726,-1.531],[1.319,1.075,1.352],0xebe7df,.035,'fan')
    box(base,[x,.712,-.846],[1.227,.953,.033],ink,0,'fan')
    for(let i=0;i<10;i++)box(base,[x,.312+i*.087,-.829],[1.113,.033,.047],zinc,0,'fan')
    rod(base,[x,1.253,-1.531],[x,1.341,-1.531],.608,dark,'fan',24)
    for(let i=0;i<5;i++){
      const part=group(fan); part.rotation.y=i*2*Math.PI/5
      box(part,[.311,0,0],[.458,.033,.143],steel,.015).rotation.x=.211
    }
    rod(fan,[0,-.025,0],[0,.021,0],.128,metal)
    shade(base,[x,.021,-1.531],2.4,2.37,.28)
    return fan
  })
  // Bake the stationary hardware separately from the three rotating hubs.
  base.remove(...fans)
  for(const fan of fans)bake(fan)
  bake(base); base.add(...fans)
  let spin=0
  return (v:Frame)=>{
    if(v.fan)spin=(spin+v.dt*3.42)%(Math.PI*2)
    for(const fan of fans)fan.rotation.y=spin
    lights.emissiveIntensity=v.grid||v.emergency?.94+.15*Math.sin(v.time):0
  }
}
