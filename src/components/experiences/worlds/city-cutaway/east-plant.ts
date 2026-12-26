import * as T from 'three'
import { build, group, seeded, texture, type XYZ, type Workshop } from './workshop'
import { mark, trace } from './flow'
import { buildBoiler } from './east-boiler'
import { buildGenerator } from './east-generator'
import { buildTransfer } from './east-transfer'
import { amber, blue, ink, iron, ivory, shadows, silver, zinc } from './east-tools'

/** The loading bay and the energy park share a cutaway. The road journey in
 * between is compressed. The furnace is fed from a bunker, not from the press. */
function site(c:Workshop,mobile:boolean) {
  c.box(101,-5.621,-12.5,49.789,12.692,50.872,0x30383d,'wall')
  c.box(101,-11.976,-12.5,49.991,.324,50.988,0x172b3a,'black')
  c.box(101,.996,-12.5,50,.577,51,0x85939a,'wall')
  c.box(101,1.36,-12.5,50,.18,51,0x516470,'wall')
  for(let j=0;j<10;j++){
    const x = 78.5+5*j,z = 10.45-5.1*j
    c.box(x,-3.04,12.958,4.941,7.396,.126,j%2?0x445059:0x3d4950,'wall')
    c.box(76.068,-4.21,z,.142,9.707,5.047,j%2?0x424f59:0x3e4851,'wall')
    c.box(x,-9.342,12.963,4.922,4.995,.136,0x33404a,'wall')
    c.box(x,1.455,-12.5,.026,.012,50.912,0x324654,'wall')
    c.box(101,1.455,z,49.972,.013,.024,0x344450,'wall')
    for(const dx of [-1.885,1.885]) {
      for(const y of [-.481,-5.871])c.rod([x+dx,y,13.021],[x+dx,y,13.093],.072,0x152533,'steel',6)
    }
  }
  c.box(101,-11.719,13.013,49.883,.044,.055,0xa77242,'steel')
  c.box(101,1.016,13.022,49.994,.065,.073,0xc7d7da)
  c.box(101,1.482,-3.946,49.93,.052,6.391,0x293b49,'wall')
  for (let i=0;i<16;i++){
    c.box(77.521+i*3.088,1.519,-3.948,1.525,.022,.086,0xede5c4)
    c.box(77.521+i*3.088,1.462,11.729,1.677,.011,.116,0xc99536)
  }
  for (const z of [-7.045,-.855]) c.box(101,1.529,z,49.941,.026,.094,0xb6b7ae)
  for(const x of [78.114,103.992,124.66])for(let j=0;j<7;j++){
    c.box(x,1.538,-6.529+j*.872,1.783,.022,.321,0x9badaf)
  }
  for(const x of [80.38,104.76,119.352]){
    c.box(x,1.463,11.948,4.417,.029,.464,ink,'black')
    if(!mobile)for(let i=0;i<24;i++)c.box(x-2.103+i*.18,1.483,11.947,.073,.017,.417,0x768591,'steel')
  }
  // North walls stay intact. The roof and the river-facing walls are cut.
  const random=seeded(1128)
  c.box(92.749,9.957,-28.562,30.561,16.99,15.794,0x304657,'wall')
  c.box(92.749,18.714,-27.569,30.825,.615,18.177,0x8c9fa3,'steel')
  c.box(92.749,18.967,-18.137,30.841,.164,1.566,ivory)
  for(let i=0;i<10;i++){
    const x=78.88+i*3.051
    c.box(x,11.516,-20.474,.314,14.821,.345,0x668293,'steel')
    c.box(x,18.186,-19.381,.267,.334,3.073,iron,'steel')
    c.rod([x,16.647,-20.285],[x,18.172,-18.202],.08,silver,'steel')
    for (const y of [9.758,14.926]) {
      c.box(x+1.451,y,-20.601,2.537,1.861,.165,ink,'glass')
      for(let j=0;j<3;j++){
        const lit = random()>.58
        c.box(x+.652+j*.797,y,-20.503,.721,1.693,.054,lit?0x957856:0x385868,lit?'light':'glass')
      }
    }
    c.box(x,18.321,-18.315,2.211,.083,.152,0xffdd99,'light')
  }
  for(let i=0;i<5;i++) {
    const x = 80.933+i*5.957
    c.box(x,19.576,-26.924,4.378,1.049,5.525,iron)
    c.box(x,20.132,-26.924,4.416,.13,5.622,zinc,'steel')
    for(const offset of [-1.331,1.331]) {
      c.rod([x,20.199,-26.924+offset],[x,20.468,-26.924+offset],1.071,ink,'black')
      for(let j=0;j<6;j++)c.box(x,20.479,-26.924+offset,1.998,.051,.057,zinc,'steel',0,0,.524*j)
    }
  }
  for(let i=0;i<3;i++){
    const x=111.3+i*5.487
    c.rod([x,1.46,-27.9],[x,8.564,-27.9],2.239,0x8295a1,'steel',22)
    c.rod([x,8.524,-27.9],[x,8.776,-27.9],2.294,ivory)
    for(const h of [2.415,7.51])c.rod([x,h,-27.9],[x,h+.164,-27.9],2.264,blue)
    c.bend([[x,8.586,-27.9],[x,9.722,-27.9],[x,9.722,-24.937],[x,1.454,-24.937]],.217,blue)
  }
  for(const x of [77.95,94.547,118.673]) {
    c.rod([x,1.47,-.318],[x,7.951,-.318],.082,zinc,'steel')
    c.rod([x,7.909,-.318],[x,7.909,-1.633],.073,zinc,'steel')
    c.box(x,7.871,-1.595,.51,.17,.839,ink)
    c.box(x,7.764,-1.594,.413,.055,.757,0xffe2ae,'light')
  }
}

const steam:XYZ[] = [
  [104.714,15.39,-14.489],[104.714,17.089,-14.489],[104.714,17.089,-10.823],
  [106.067,17.089,-10.823],[106.067,10.356,-10.823],[106.067,10.356,6.4],
  [103.098,10.356,6.4],[103.098,6.175,6.4],[103.098,6.175,8.197],
  [103.098,4.479,8.197],[101.939,4.479,7.298],
]
const condensate:XYZ[] = [
  [97.998,2.574,5.853],[97.998,1.069,5.853],[97.998,1.069,-18.432],
  [97.998,15.446,-18.432],[99.479,15.446,-18.432],[99.479,15.446,-14.492],
]
const feeder=(z:number):XYZ[] => [[85.648,4.086,z],[83.082,4.086,z],[83.082,5.38,z],[76,5.38,z]]

function services(c:Workshop) {
  // Feedwater circuit in blue; the insulated steam pipe runs in amber.
  c.bend(steam,.311,0xca7728,'paint',.678,20)
  c.bend(condensate,.172,0x448fa8,'paint',.424,12)
  for(const z of [-9.686,-5.044,-.402,4.112]){
    const x=106.067
    c.rod([x,10.356,z-.123],[x,10.356,z+.123],.386,zinc,'steel')
    if(z!==-5.044){
      c.box(x,5.719,z,.224,8.684,.256,iron,'steel')
      c.box(x,1.826,z,.601,.592,.568,0x81939b,'wall')
      c.box(x,9.957,z,.861,.169,.819,blue)
      c.rod([x,10.356,z+.863],[x,10.356,z+1.001],.343,0xffab32,'light')
    }
  }
  for(const x of [103.828,105.017]) c.flange(x,10.356,6.4,.318,zinc,true)
  c.valve(104.429,10.356,6.4,.282,0xb06c32)
  c.rod([103.098,7.488,6.4],[103.098,7.717,6.4],.459,zinc,'steel')
  // Low-load demonstration of a three-phase transformer and switch bay.
  c.box(79.486,1.818,6.398,4.376,.717,4.786,0x788e99,'wall')
  c.box(79.486,3.156,6.398,3.144,2.239,2.877,0x456e7d)
  c.box(79.486,4.328,6.398,3.259,.163,2.966,zinc,'steel')
  c.rod([78.147,4.712,5.415],[80.818,4.712,5.415],.344,iron,'steel')
  for(let i=0;i<17;i++){
    c.box(78.148+i*.171,3.159,8.03,.09,1.799,.481,0x82a2aa,'steel')
    c.box(78.148+i*.171,3.159,4.773,.09,1.799,.481,0x82a2aa,'steel')
  }
  for(let i=0;i<3;i++){
    const z=6.06+.34*i
    for(const x of [78.16,80.801]) {
      c.rod([x,4.302,z],[x,5.333,z],.089,0x936144)
      for(let j=0;j<6;j++){
        const h=4.466+j*.138
        c.rod([x,h,z],[x,h+.044,z],.154,ivory,'paint',10)
      }
    }
    c.bend(feeder(z),.139,0xb7883d,'paint',.282,10)
  }
  c.box(82.88,2.607,6.395,1.318,2.226,2.413,0x517780)
  c.box(82.88,3.744,6.396,1.428,.122,2.661,zinc,'steel')
  c.box(82.88,2.926,7.645,.828,.485,.086,ink)
  for(let i=0;i<3;i++) c.box(82.627+i*.25,2.927,7.703,.108,.118,.029,i===2?amber:0x9cfbd2,'light')
}

/** The plant clock uses seconds. action is 0…1, elapsed resets whenever the
 * viewer asks for another load. Both alternator and turbine share one shaft. */
export function buildEastPlant(parent:T.Group,mobile:boolean) {
  const root=group(parent,'East bank energy park')
  build(root,'Retaining quays, turbine apron and tipping hall',c=>site(c,mobile))
  shadows(root,[
    [93.6,6.4,24.05,10.071],[79.6,6.35,6.153,6.461],[116.2,5.699,21.191,8.617,1.452,.392],
    [99.24,-14.783,45.831,16.426,1.452,.415],[122.819,-14.49,5.061,5.316],
    [86.092,-14.323,18.42,12.58],[102.063,-14.49,11.284,7.632],
    [110.281,-14.49,4.16,4.135],[115.13,-14.49,6.218,5.119],[119.38,-14.49,3.861,3.46],
    [106.067,-.402,1.641,1.517],[106.067,4.112,1.611,1.47],[82.88,6.395,2.49,3.746],
    [79.486,6.398,4.328,4.382,2.178,.62],
  ],1.452)
  const turbine = group(root,'Power house')
  const generating=buildGenerator(turbine,mobile)
  build(turbine,'Hot steam, cooler return and substation',services)
  equipmentLabels(root)
  const delivery=trace(turbine,'Energy to city',feeder(6.74),.156,0xffc14c,['generator','lamp','furnace'],7.7)
  const live=trace(turbine,'Steam to turbine',steam,.342,0xffc754,['furnace','generator'],4.731)
  const returnLine=trace(turbine,'Condensate return',condensate,.198,0x75d6ff,['furnace','generator'],2.826)
  mark(turbine,'generator')
  const dock=group(root,'Collect and compact')
  const packing=buildTransfer(dock,mobile)
  mark(dock,'waste')
  const recovery=group(root,'Energy recovery')
  const burn=buildBoiler(recovery,mobile)
  mark(recovery,'furnace')
  return {
    update(t:number,active:string,action:number,elapsed:number) {
      const stage=active==='generator' || active==='furnace' || active==='lamp' ? active : 'waste'
      live(t,stage)
      delivery(t,stage)
      returnLine(t,stage,.66)
      generating(t,active==='generator'?action:0)
      packing(active==='waste'?action:0,elapsed)
      burn(t,active==='furnace')
    },
  }
}


/** Fixed equipment plates, hazard pictograms and gauges share the original
 * TG plate's single draw. Panels have a physical housing in the workshop.
 * The faces are all on Z-facing service surfaces, never on a moving part. */
function equipmentLabels(root:T.Group) {
  const textureMap=texture(1024,512,c=>{
    c.fillStyle='#192a34'; c.fillRect(0,0,1024,512)
    const screws=(w:number,h:number)=>{
      for(const x of [14,w-14]) for(const y of [14,h-14]){
        c.fillStyle='#13202c'; c.beginPath(); c.arc(x,y+1,6,0,Math.PI*2); c.fill()
        c.fillStyle='#bdc7c7'; c.beginPath(); c.arc(x,y-1,4,0,Math.PI*2); c.fill()
        c.fillStyle='#465567'; c.fillRect(x-3,y-2,6,2)
      }
    }
    const types=[['TG-01','发电机'],['ST-01','汽轮机'],['CP-01','压缩机'],['BH-01','余热锅炉']]
    types.forEach(([id,name],i)=>{
      c.save(); c.translate(0,i*128)
      const base=c.createLinearGradient(15,0,496,151)
      base.addColorStop(0,'#36454e'); base.addColorStop(.32,'#192630'); base.addColorStop(1,'#354756')
      c.fillStyle=base; c.fillRect(0,0,512,128)
      c.strokeStyle='#a0adac'; c.lineWidth=3; c.strokeRect(7,7,498,114)
      c.fillStyle='#d7963a'; c.fillRect(28,26,8,74)
      c.fillStyle='#f6d399'; c.font='bold 56px system-ui, sans-serif'
      c.fillText(id,49,82,183)
      c.fillStyle='#dce4dd'; c.font='600 45px system-ui, sans-serif'
      c.fillText(name,266,79,211)
      c.fillStyle='#91a1a5'; c.fillRect(264,96,209,3); c.fillRect(248,26,3,77)
      screws(512,128); c.restore()
    })
    for(let i=0;i<2;i++){
      c.save(); c.translate(512,256*i)
      c.fillStyle='#fac255'; c.fillRect(0,0,256,256)
      c.strokeStyle='#172433'; c.fillStyle='#172433'; c.lineJoin='round'; c.lineWidth=13
      c.beginPath(); c.moveTo(128,29); c.lineTo(234,219); c.lineTo(22,219); c.closePath(); c.stroke()
      if(i===0) {
        c.beginPath(); c.moveTo(136,75); c.lineTo(81,151); c.lineTo(128,145)
        c.lineTo(110,201); c.lineTo(176,115); c.lineTo(128,123); c.closePath(); c.fill()
      } else {
        c.fillRect(121,74,14,29)
        c.beginPath(); c.moveTo(104,101); c.lineTo(152,101); c.lineTo(128,122); c.closePath(); c.fill()
        c.fillRect(88,125,81,11); c.fillRect(71,185,114,11)
        c.beginPath(); c.moveTo(81,164); c.lineTo(121,144); c.lineTo(155,153)
        c.lineTo(165,170); c.lineTo(134,164); c.lineTo(108,178); c.lineTo(84,178); c.closePath(); c.fill()
      }
      screws(256,256); c.restore()
    }
    c.save(); c.translate(896,128)
    for(const [r,color] of [[118,'#9dacae'],[110,'#142934'],[98,'#dddcc7']] as const) {
      c.beginPath(); c.arc(0,0,r,0,Math.PI*2); c.fillStyle=color; c.fill()
    }
    for(let k=-12;k<=12;k++){
      c.save(); c.rotate(.186*k)
      c.fillStyle=k>8?'#bd4825':'#143241'
      c.fillRect(-3,-88,6,k%3===0?27:16); c.restore()
    }
    c.rotate(.722); c.fillStyle='#9b311d'; c.fillRect(-5,-78,10,98)
    c.beginPath(); c.arc(0,0,13,0,Math.PI*2); c.fill(); c.restore()
    c.save(); c.translate(768,256)
    c.fillStyle='#425d6b'; c.fillRect(0,0,256,256)
    c.fillStyle='#1e3440'; c.fillRect(19,21,218,214)
    for(let i=0;i<8;i++){
      const y=29+i*25
      c.fillStyle='#0d1d28'; c.fillRect(29,y,198,19)
      c.fillStyle='#718b99'; c.fillRect(27,y,202,12)
      c.fillStyle='#c0d1d3'; c.fillRect(27,y+8,202,4)
    }
    screws(256,256); c.restore()
  })
  textureMap.name='Equipment identification and service panels'
  const pos:number[]=[], uv:number[]=[], index:number[]=[]
  const face=(base:XYZ,tile:number,x:number,y:number,z:number,width:number)=>{
    const [bx,by,bz]=base
    const long=tile<4, w=long?512:256, h=long?128:256
    const sx=long?0:tile<6?512:768, sy=long?tile*128:(tile%2)*256
    const n=pos.length/3
    for(const v of [0,1]) for(const u of [0,1]) {
      pos.push(x+bx+(u-.5)*width,y+by+(v-.5)*width*h/w,z+bz)
      uv.push((sx+3+u*(w-6))/1024,1-(sy+3+(1-v)*(h-6))/512)
    }
    index.push(n,n+1,n+3,n,n+3,n+2)
  }
  const machine:XYZ=[93.6,5.38,6.4], station:XYZ=[116,1.45,6]
  face(machine,0,-4.841,-2.836,1.237,2.285)
  face(machine,1,4.831,-2.744,1.644,1.732)
  for(const x of [-9.049,-.965,.642,9.123]) face(machine,7,x,-1.571,1.126,.677)
  for(const x of [-.965,.642]) face(machine,6,x,-1.003,1.224,.333)
  face(machine,4,-9.049,-2.401,1.123,.391)
  face(station,2,-5.244,1.384,1.788,1.854)
  for (const x of [-5.942,-5.24,-4.538]) face(station,7,x,.789,1.779,.506)
  face(station,4,-3.257,.884,2.224,.383)
  face(station,5,.715,4.641,1.522,.371)
  face([0,0,0],3,101.953,14.653,-11.473,3.664)
  const geom=new T.BufferGeometry()
  geom.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  geom.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geom.setIndex(index)
  const labels=new T.Mesh(geom,new T.MeshBasicMaterial({map:textureMap,toneMapped:false}))
  labels.name=textureMap.name
  root.add(labels)
}
