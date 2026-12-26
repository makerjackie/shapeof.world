import * as T from 'three'
import { build, group, sign, texture, TAU, glow, type Workshop } from './workshop'
import { kitchen, burner } from './consumer'
import { thermalStore } from './thermal-store'
import { trace, mark } from './flow'
import type { StepId } from './story'
import { feeder, packets } from './communications'
const zinc=0xa2adb1, gold=0xe9a335, iron=0x40596a, slate=0x1b2a38, brass=0xdf9656

function powerNetwork(parent:T.Group,surface:T.Group) {
  const main=group(parent,'Power feeders')
  const cabinet=group(surface,'Compact substation',[12.825,.164,8.27])
  build(main,'Three-phase cable trays',c=>{
    c.box(0,5.031,6.52,120,.127,1.35,0x646b70,'steel')
    for(let i=0;i<3;i++){
      const z=6.06+i*.34
      c.rod([-60,5.38,z],[60,5.38,z],.139,[0x9b411e,0x9f601b,0xd9912a][i])
    }
    for(let i=-59;i<60;i+=2.421){
      c.box(i,5.06,5.883,.149,.794,.074,0x8098a4,'steel')
      c.box(i,5.151,6.527,.173,.075,1.368,0xf0c364,'steel')
      c.box(i,5.562,6.527,.119,.057,1.347,0xbbc0b8,'steel')
      c.box(i,5.352,7.051,.115,.388,.078,0x77736a,'steel')
      c.box(i,4.775,6.513,.194,.551,.172,0x7f9196,'steel')
    }
    for(let i=0;i<3;i++){
      const x=12.156+i*.283, z=6.06+i*.34
      c.bend([[x-2,5.383,z],[x,5.383,z],[x,5.383,8.837],[x,9.573,8.837]],.104,0xbe7d29,'paint',.413)
      for(let j=0;j<3;j++)c.rod([x,6.4+j,8.837],[x,6.5+j,8.837],.134,0x374958,'black')
    }
    for(let i=0;i<6;i++) {
      const x=i===2?-10.89:i*20-52.5
      c.bend([[x+1.84,5.426,6.93],[x,5.426,6.93],[x,5.426,7.647],[x,9.571,7.647]],.105,0xde9136)
      for(const y of [6.027,7.267,8.212]) c.rod([x,y,7.647],[x,y+.187,7.647],.145,0x929c9e,'steel')
    }
  })
  build(cabinet,'Transformer and feeder switch',c=>{
    c.box(0,.098,0,3.863,.211,2.023,0x8b928e,'wall')
    c.box(0,1.267,-.881,3.632,2.269,.127,iron)
    c.box(0,2.407,0,3.864,.156,1.992,0x465b60)
    c.box(0,2.282,.047,3.61,.135,1.863,0x758990)
    for(const side of [-1,1])c.box(side*1.816,1.257,0,.074,2.131,1.808,0x5e7879)
    c.box(-1.252,1.207,0,1.151,2.06,1.748,0x668183)
    for(let i=0;i<11;i++)c.box(-1.252,.446+i*.067,.895,.798,.027,.027,0x293948)
    c.box(-1.394,1.782,.892,.445,.28,.069,slate)
    c.box(-1.406,1.801,.934,.334,.166,.027,0xa4c3af,'light')
    for(let i=0;i<3;i++) {
      const x=-.217+i*.756
      c.rod([x,.333,0],[x,1.847,0],.293,0xce7941,'steel')
      for(let j=0;j<9;j++) c.rod([x,.48+j*.144,0],[x,.503+j*.144,0],.313,0x7f3823)
      c.box(x,.942,-.465,.225,1.314,.297,0x242c37,'steel')
      c.bend([[x,1.85,0],[x,2.077,0],[x,2.077,-.618]],.033,[0xf4c145,0x589b92,0xc94937][i])
    }
    for(const y of [.36,1.785])c.box(.529,y,-.122,2.237,.162,.907,0x66767e,'steel')
    c.box(.48,2.172,.568,2.25,.062,.061,0xffd798,'light')
  })
  sign(cabinet,[-1.244,1.379,.908],.887,.235,'变电  04','#d6a841','#1f2b34')
  const feed=trace(main,'Transmission to distribution',[[60,5.38,6.993],[12.723,5.38,6.993],[12.723,5.38,8.951],[12.723,9.573,8.951]],.113,0xffb422,['lamp','generator','furnace'],8)
  const branch=trace(main,'Lighting circuit',[[12.156,9.514,9.01],[12.156,5.422,9.01],[12.156,5.422,7.178],[7.5,5.422,7.178],[7.5,5.422,7.779],[7.5,9.439,7.779]],.114,0xffde72,['lamp'],6)
  const riser=trace(cabinet,'Lamp leads',[[-5.325,.011,-1.159],[-5.325,7.836,-1.159],[-5.325,8.416,-3.34]],.053,0xffd280,['lamp'],6)
  mark(main,'lamp');mark(cabinet,'lamp')
  return (time:number,stage:StepId,lit:number)=>{
    feed(time,stage);branch(time,stage,lit);riser(time,stage,lit*(stage==='lamp'?1:0))
  }
}

function fan(parent:T.Group,x:number,y:number,z:number) {
  return build(parent,'Chiller fan',c=>{
    for(let i=0;i<9;i++){
      const a=TAU*i/9
      c.box(.304*Math.cos(a),.304*Math.sin(a),0,.44,.147,.047,0x9ababd,'steel',a+.56,.26)
    }
    c.rod([0,0,-.09],[0,0,.14],.139,0x416f78,'paint',16)
  },[x,y,z])
}

function districtCooling(parent:T.Group,map:T.Texture) {
  const main=group(parent,'District cooling loop')
  const supply=0x209eab, warm=0x75bbb0
  const sx=-35.27, x2=-14.081
  build(main,'Supply and return lines',c=>{
    for(const [y,col] of [[2.171,supply],[3.176,warm]]) {
      c.rod([sx,y,6.649],[x2,y,6.649],.318,col)
      for(let x=-31.764;x<-15.27;x+=3.616)c.flange(x,y,6.649,.328,0xc3d5cd,true)
      c.valve(-25.995,y,6.649,.312,col,0xce6e42)
      c.valve(-18.91,y,6.649,.312,col,0xd79734)
    }
    for(let i=0;i<8;i++) {
      const x=-33.6+i*2.6
      c.box(x,2.353,6.003,.184,2.889,.149,iron,'steel')
      for(const y of [1.748,2.803])c.box(x,y,6.678,.197,.116,1.493,zinc,'steel')
    }
    c.box(-14.086,2.718,6.44,2.102,2.331,1.894,0x649193)
    c.box(-14.161,2.716,7.429,1.923,2.163,.095,slate)
    for(let i=0;i<13;i++)c.box(-14.945+i*.134,2.722,7.53,.067,1.974,.208,i%2?0x70bcc5:0xc7aa80,'steel')
    for(const [x,color] of [[-14.653,supply],[-13.523,warm]]) {
      c.bend([[x,3.16,6.324],[x,3.16,5.622],[x,7.683,5.622],[x,7.683,-1.173]],.179,color)
      c.rod([x,3.867,5.622],[x,4.102,5.622],.257,zinc,'steel')
    }
  })
  const station=build(main,'Chiller modules and ice store',c=>{
    c.box(-36.145,2.681,5.545,7.051,3.174,.315,0x233b4b)
    c.box(-36.145,1.19,6.787,7.232,.324,2.974,0x3e5362)
    c.box(-36.145,3.995,6.728,7.267,.197,2.967,0x465763,'steel')
    for (const x of [-38.661,-36.651,-34.645]) {
      c.box(x,2.614,6.44,1.892,2.348,1.432,0x75989b)
      c.rod([x,2.874,7.137],[x,2.874,7.223],.596,0x122b3a,'black',28)
      c.ring(x,2.874,7.307,.594,zinc,'steel')
      for(let i=0;i<3;i++)c.box(x,1.664+i*.12,7.178,1.119,.067,.046,0x314857)
      c.box(x,3.652,7.176,.875,.046,.059,0xd5ffec,'light')
    }
    c.box(-41.781,2.688,6.581,3.798,2.999,2.533,0x609fa7)
    c.box(-41.781,2.637,7.855,3.373,2.476,.086,0x153a4b)
    c.box(-41.768,4.176,6.69,3.976,.173,2.666,zinc,'steel')
    for (const y of [1.417,3.908]) c.box(-41.78,y,7.937,3.46,.117,.052,zinc,'steel')
    c.bend([[-40,2.697,7.421],[-39.827,2.697,7.421],[-39.827,1.476,7.841],[-32.611,1.476,7.841],[-32.611,2.165,6.649]],.112,0x38bec4)
  })
  const bank=thermalStore(station)
  const fans=[-38.661,-36.651,-34.645].map(x=>fan(station,x,2.874,7.32))
  const ice=glow(station,map,[-41.648,2.618,8.116],5.4,4.25,0x45eaff,.17)
  const cool=trace(main,'Chilled supply',[[sx,2.171,7.006],[x2,2.171,7.006]],.115,0x43e8ff,['cooling'],3.7)
  const back=trace(main,'Warmer return',[[x2,3.176,7.006],[sx,3.176,7.006]],.114,0xc7ffb1,['cooling'],3.7)
  const stored=trace(main,'Ice branch',[[-41.356,1.469,8.1],[-32.618,1.469,8.1],[-32.618,2.171,7.083]],.087,0x52edff,['cooling'],3.2)
  sign(main,[-22.764,2.129,7.075],2.204,.472,'7 °C    →','#145861','#affbfa')
  sign(main,[-22.764,3.171,7.075],2.204,.472,'←    12 °C','#2f5b51','#e1faad')
  sign(main,[-41.78,4.219,8.061],3.363,.61,'蓄冰    ICE','#155565','#befbff')
  mark(main,'cooling')
  let previous=0, spin=0
  return (time:number,stage:StepId,action:number,elapsed:number)=>{
    bank(time,action,elapsed)
    spin+=Math.max(0,time-previous)*(1-.6*action)*6.3; previous=time
    for(const f of fans)f.rotation.z=-spin
    ice.material.opacity=.149+.19*action
    cool(time,stage);back(time,stage);stored(time,stage,action)
  }
}

function regulator(c:Workshop,x:number,y:number,z:number) {
  c.ellipsoid(x,y,z,.462,.377,.37,brass,'steel')
  c.rod([x,y,z],[x,y+.754,z],.173,0xc78945,'steel')
  c.rod([x,y+.395,z],[x,y+.638,z],.624,0xbd4234)
  c.rod([x,y+.536,z],[x,y+.586,z],.663,iron,'steel',24)
  c.ellipsoid(x,y+.669,z,.477,.211,.46,0xcd4735)
  c.rod([x,y+.785,z],[x,y+.976,z],.182,0x8b322b)
  for(let j=0;j<10;j++){
    const a=j*TAU/10, px=x+.553*Math.sin(a),pz=z+.553*Math.cos(a)
    c.rod([px,y+.349,pz],[px,y+.68,pz],.037,zinc,'steel',6)
  }
  c.bend([[x-.411,y+.234,z],[x-.62,y+.96,z],[x-1.071,y+.96,z],[x-1.071,y+.118,z]],.042,brass,'steel')
}
function gasNetwork(parent:T.Group,map:T.Texture) {
  const main=group(parent,'Natural gas distribution')
  build(main,'Pressure regulator and metering',c=>{
    c.box(30.1,1.448,6.217,40.927,.181,3.67,0x465560,'wall')
    c.bend([[25.316,2.596,6.85],[49.647,2.596,6.85],[49.647,2.596,-1.048]],.223,gold,'paint',.795,20)
    for(const z of [4.926,2.239])c.rod([49.647,2.596,z-.075],[49.647,2.596,z+.075],.29,0xe2b258,'steel',16)
    for(let x=28;x<49;x+=3.937) {
      c.flange(x,2.596,6.85,.235,0xe5b965,true)
      c.box(x,1.958,6.718,.298,.884,.353,iron,'steel')
      c.box(x,2.299,6.719,.559,.098,.967,zinc,'steel')
    }
    c.valve(32.47,2.596,6.85,.256,gold,0xf69037)
    regulator(c,28.984,2.596,6.85)
    c.valve(26.724,2.596,6.85,.256,gold)
    c.box(24.348,2.636,6.947,1.304,1.495,1.177,0xb3a886)
    c.box(24.348,2.782,7.55,1.237,.762,.06,0xc8c4af)
    c.box(24.289,2.925,7.589,.977,.226,.048,0x273342,'black')
    c.rod([24.249,2.372,7.53],[24.249,2.372,7.637],.216,iron,'steel')
    c.rod([24.249,2.372,7.63],[24.249,2.372,7.649],.184,0xf9f0d8)
    c.bend([[23.372,2.625,6.962],[21.833,2.625,6.962],[21.833,3.191,6.962]],.116,gold)
    c.box(21.09,2.299,6.721,3.917,1.49,2.61,0x374d5d)
    c.box(21.09,3.118,6.725,3.997,.135,2.662,zinc,'steel')
    for(const x of [20.238,21.93]){
      c.rod([x,3.161,6.83],[x,3.248,6.83],.581,0x1a2531,'black')
      c.ring(x,3.298,6.83,.459,0x364956,'steel','y')
      c.rod([x,2.683,8],[x,2.683,8.149],.151,0x8795a8,'steel')
    }
    for(const x of [27.84,30.28]){
      c.rod([x,2.736,6.878],[x,3.129,6.876],.067,zinc,'steel')
      c.rod([x,3.316,6.83],[x,3.316,7.061],.268,iron,'steel',24)
      c.rod([x,3.316,7.061],[x,3.316,7.081],.227,0xf1e3bc,'light',24)
      for(let i=0;i<11;i++){
        const a=.22+i*.27
        c.box(x+.175*Math.cos(a),3.316+.175*Math.sin(a),7.087,.05,.011,.011,slate,'black',a)
      }
    }
    kitchen(c)
    c.box(30.28,3.377,7.094,.019,.172,.023,0x91342b,'paint',.58)
  })
  const needle=build(main,'Outlet pressure',c=>c.box(0,.074,0,.016,.185,.018,0xc14027,'paint'),[27.84,3.316,7.118])
  const dial=build(main,'Gas meter dial',c=>c.box(0,.058,0,.024,.138,.018,0x883927),[24.249,2.372,7.669])
  const wheel=texture(512,96,()=>{})
  const face=new T.Mesh(new T.PlaneGeometry(.951,.193),new T.MeshBasicMaterial({map:wheel,toneMapped:false}))
  face.position.set(24.29,2.924,7.618);main.add(face)
  const ctx=(wheel.image as HTMLCanvasElement).getContext('2d')!
  let number=-1
  function count(value:number) {
    const whole=Math.floor(value)
    if(whole===number)return
    number=whole
    ctx.fillStyle='#181f27';ctx.fillRect(0,0,512,96)
    ctx.textAlign='center';ctx.textBaseline='middle'
    const glyphs=String(number%100000).padStart(5,'0')
    for(let j=0;j<5;j++){
      ctx.fillStyle=j<3?'#152332':'#932f1f'
      ctx.fillRect(11+80*j,2,75,92)
      ctx.fillStyle='#fff6db'
      ctx.font='bold 78px monospace'
      ctx.fillText(glyphs[j],49+80*j,51)
    }
    ctx.font='600 50px sans-serif';ctx.fillText('m³',459,52)
    wheel.needsUpdate=true
  }
  count(1847)
  const stem=build(main,'Regulating stem',c=>{
    c.rod([0,-.304,0],[0,.174,0],.099,zinc,'steel')
    c.rod([0,.119,0],[0,.21,0],.211,0xb84842,'paint')
  },[28.984,3.553,6.85])
  const flame=burner(main,map)
  sign(main,[29.484,1.905,7.217],2.327,.465,'调压   REGULATOR','#7e4b10','#ffdf92')
  const line=trace(main,'Gas consumption',[[49.647,2.596,-.492],[49.647,2.596,7.106],[25.345,2.596,7.106],[25.345,3.769,7.094],[24.761,3.769,7.094],[24.761,3.344,7.094],[23.934,3.344,7.094],[23.934,3.769,7.094],[23.392,3.769,7.094],[23.392,2.596,7.106],[21.864,2.596,7.106],[21.864,3.2,7.106]],.075,0xffca44,['gas'],3.1)
  mark(main,'gas')
  let reading=0,previous=0
  return (t:number,stage:StepId,action:number,reset:boolean)=>{
    if(reset){reading=0;previous=t}
    line(t,stage,action)
    flame(t,action)
    reading+=Math.max(0,Math.min(.1,t-previous))*action*3.447
    previous=t
    dial.rotation.z=-reading
    needle.rotation.z=-.277-.114*action*(1-action)*3
    stem.position.y=3.553+action*.167
    count(1847+reading*.44)
  }
}

function telecom(parent:T.Group,surface:T.Group,map:T.Texture) {
  const main = group(parent,'Fibre and switching')
  const x = -5.2
  build(main,'Fibre optic distribution frame', c=>{
    c.box(0,6.514,5.252,120,.135,1.754,0x283b52,'steel')
    for (let i=0;i<9;i++){
      const y = 6.739+(i%3)*.189,z=4.914+Math.floor(i/3)*.225
      c.rod([-60,y,z],[60,y,z],.084,[0x7a65bf,0x676ba8,0x9678b0][i%3])
    }
    for(let j=-58;j<60;j+=3.562) {
      c.box(j,6.824,5.912,.142,.787,.091,0x90a1b1,'steel')
      c.box(j,7.294,5.335,.148,.15,1.295,0x70849b,'steel')
    }
    for(const center of [x,-1.995]){
      c.box(center,6.973,6.513,2.766,2.512,1.479,0x283948)
      c.box(center,6.94,7.27,2.592,2.229,.119,slate,'black')
      for(let i=0;i<7;i++){
        c.box(center,6.086+i*.285,7.409,2.343,.231,.185,i<3?0x485d72:0x6f8195,'steel')
        for(let j=0;j<12;j++){
          const px=center-1.023+j*.185
          c.box(px,6.106+i*.285,7.526,.109,.109,.066,0x1a2b3b,'black')
          c.box(px,6.183+i*.285,7.533,.069,.021,.033,(j+i)%3===0?0x5effbb:0xe2a756,'light')
        }
      }
    }
    for(let j=0;j<14;j++){
      const u=j%7
      c.bend([[x+.623+j%3*.185,6.105+u*.285,7.585],[x+1.358,6.105+u*.285,7.731],[x+1.715,5.64+j*.084,8.189],[-2.983+j%6*.184,5.769+j*.149,7.99],[-2.983+j%6*.184,6.107+(6-u)*.285,7.575]],.024,[0xf7b848,0x55c2ef,0x83ddd0][j%3],'paint',.269,6)
    }
    feeder(c)
  })
  const antenna=build(surface,'Small-cell antenna',c=>{
    c.rod([0,0,0],[0,9.3,0],.107,iron,'steel')
    for(let i=0;i<3;i++){
      const a=TAU*i/3
      c.box(.27*Math.cos(a),8.571,.27*Math.sin(a),.186,1.661,.35,0xbcced3,'paint',0,0,-a)
    }
    c.box(0,1.265,0,.624,2.221,.622,0x697f8c)
    c.rod([0,9.32,0],[0,9.512,0],.091,0xff6e47,'light')
    for(const y of [7.764,8.913])c.rod([0,y,0],[0,y+.071,0],.32,zinc,'steel',14)
    for(const s of [-1,1]){
      c.bend([[s*.278,8.243,.212],[s*.278,7.398,.212],[s*.118,7.011,.139],[s*.118,2.244,.139]],.042,iron,'black',.23)
      for(let i=0;i<10;i++)c.box(s*.147,.635+i*.055,.315,.209,.019,.018,0x27343e)
    }
    for(let i=0;i<7;i++)c.rod([0,2.13+.791*i,0],[0,2.176+.791*i,0],.18,iron,'steel')
    c.box(0,1.87,.325,.41,.189,.019,0x10202f,'black')
    for(let j=0;j<5;j++)c.box((j-2)*.064,1.883,.341,.041,.055,.016,j===3?0xfcd065:0x91e1bb,'light')
  },[-26.81,.151,8.191])
  sign(main,[x,8.116,7.538],2.459,.326,'光纤    FIBRE','#332d54','#d8bef6')
  const signals=packets(main,antenna,map)
  mark(main,'fiber');mark(antenna,'fiber')
  return signals
}

export function networks(parent:T.Group,surface:T.Group,map:T.Texture){
  const lamp = powerNetwork(parent,surface)
  const cooling = districtCooling(parent,map)
  const gas = gasNetwork(parent,map)
  const fiber = telecom(parent,surface,map)
  return (t:number, stage:StepId, action:number, elapsed:number,reset:boolean)=>{
    lamp(t,stage,stage==='lamp'?1-action:1)
    cooling(t,stage,stage==='cooling'?action:0,elapsed)
    gas(t,stage,stage==='gas'?action:0,reset)
    fiber(t,stage,stage==='fiber'?action:0,elapsed)
  }
}
