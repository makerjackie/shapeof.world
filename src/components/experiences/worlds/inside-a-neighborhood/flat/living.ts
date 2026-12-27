import * as T from 'three'
import { ball, box, group, mat, mesh, pipe, rod, shade, type Ink } from '../kit'
import { port, type P } from '../plan'
import {
  ash, book, brass, chalk, cup, cushion, disc, ink, ivory, oak, plant, profile, sheet, shell, table,
  TAU, walnut, type Host, type Palette,
} from './forms'

const green='#4c7868'
const pearl='#f3dec0'
const cinnamon='#c7723f'
const saddle='#a45b36'

function couch(parent:Host,p:Palette) {
  const sofa=group(parent,[1.695,0,1.872],'sofa')
  const deep='#356556'
  for(const x of [-.39,.39])for(const z of [-1.29,1.29]) {
    rod(sofa,[x,.02,z],[x,.17,z],.035,walnut)
    disc(sofa,[x,.017,z],.036,.03,p.bronze)
  }
  shade(sofa,[0,.028,0],1.75,4)
  for(const z of [-1.05,1.05])shade(sofa,[-.231,.028,z],1.597,1.427)
  box(sofa,[-.564,.229,.804],[.574,.21,.793],deep,.051)
  for(const z of [.481,1.101]) {
    rod(sofa,[-.731,.019,z],[-.731,.195,z],.033,walnut)
    disc(sofa,[-.731,.033,z],.034,.028,p.bronze)
  }
  box(sofa,[0,.175,0],[.987,.112,2.792],walnut,.046)
  box(sofa,[0,.248,0],[1.016,.153,2.852],deep,.064)
  box(sofa,[.37,.617,0],[.271,.705,2.821],deep,.092)
  for(const d of [-1,1]){
    box(sofa,[-.048,.433,1.319*d],[.927,.425,.23],deep,.085)
    box(sofa,[-.044,.626,1.319*d],[.922,.103,.229],green,.047)
    pipe(sofa,[[-.4,.64,1.208*d],[-.34,.646,1.204*d],[.206,.644,1.204*d]],.0028,'#a3a779')
  }
  for(let j=-1;j<=1;j++){
    const z=j*.795
    const depth=j===1?1.16:.853
    const shift=j===1?-.149:0
    cushion(sofa,[-.11+shift,.356,z],[depth,.234,.799],j===0?'#558271':green,0,'#90a77d')
    const pad=cushion(sofa,[.206,.674,z],[.609,.262,.803],j===0?'#558271':green,j*.012,'#83a28b')
    pad.rotation.z=1.405+j*.028
  }
  // An open woven throw lies on the arm and rolls down over the seat.
  const throwG=group(sofa,[0,.004,-.983])
  const cloth=mat('#d78a4e',.81,0,{side:T.DoubleSide})
  const path:P[]=[
    [.09,.512,0],[-.12,.517,0],[-.362,.523,0],[-.496,.498,0],[-.559,.431,0],
    [-.556,.371,0],[-.558,.281,0],[-.562,.175,0],[-.564,.11,0],
  ]
  sheet(throwG,path,.43,cloth,.013)
  for(const z of [-.161,.158]){
    const band=group(throwG,[0,.007,z])
    sheet(band,path,.015,p.fabric,.004,'z',3)
  }
  for(let i=0;i<12;i++)rod(throwG,[-.57,.127,-.19+.033*i],[-.577,.088+Math.sin(i*3)*.012,-.187+.033*i],.0026,ivory,undefined,5)
  const pillows:[number,number,number,Ink,number,number][]=[
    [-.024,.69,-.911,pearl,-.12,.08],[-.125,.641,-.555,'#d09a59',.18,-.16],
    [-.057,.659,.945,'#e6c396',-.25,.14],[-.173,.626,.625,'#b36743',-.19,-.17],
  ]
  for(const [x,y,z,colour,roll,tip] of pillows){
    const pillow=cushion(sofa,[x,y,z],[.49,.235,.471],colour,0,ivory)
    pillow.rotation.set(tip,roll,1.24+tip)
  }
}

function rug(parent:Host){
  const g=group(parent,[.156,.011,1.79],'rug')
  const width=3.125,depth=2.578
  // Bound edge, low pile, flatwoven stripes and hand-cut tassels.
  table(g,[0,0,0],width,.02,depth,'#cdb794',.055)
  table(g,[0,.009,0],width-.031,.009,depth-.031,'#e8d6b3',.047)
  for(const z of [-1.229,1.229]) {
    for(let i=0;i<4;i++) box(g,[0,.014,z-Math.sign(z)*.024*i],[width-.116,.0018,i===0?.019:.007],['#98765b','#9a7356','#d0b08c','#b18d6c'][i])
    for(let i=-20;i<=20;i++) {
      const stripe=group(g,[i*.071,.0143,z-Math.sign(z)*.13])
      stripe.rotation.y=Math.PI/4
      box(stripe,[0,0,0],[.043,.002,.043],i%2?'#b99c6d':'#c2a784')
      box(stripe,[0,.0012,0],[.023,.001,.023],'#e7cca3')
    }
    for(let i=-39;i<=39;i++)box(g,[i*.039,.002,Math.sign(z)*1.309],[.012,.007,.054+.01*Math.sin(i*7)],'#d9c49d')
  }
  for(const x of [-1.491,1.491]) box(g,[x,.014,0],[.018,.002,depth-.117],'#aa8664')
}

function tea(parent:Host,p:Palette){
  const g=group(parent,[.286,.026,1.937],'living')
  shade(g,[0,.004,0],1.45,1.22)
  disc(g,[0,.032,0],.274,.053,walnut,32)
  profile(g,[0,.057,0],[[.249,.002],[.173,.131],[.137,.31],[.212,.395]],oak,30)
  for(let i=0;i<28;i++) {
    const a=i*TAU/28
    rod(g,[.239*Math.sin(a),.072,.239*Math.cos(a)],[.152*Math.sin(a),.367,.152*Math.cos(a)],.010,walnut,undefined,6)
  }
  const top=profile(g,[0,.433,0],[[0,0],[.418,0],[.428,.009],[.428,.036],[.42,.044],[0,.044]],'#faf1de',46)
  top.scale.set(1.125,1,1)
  profile(g,[0,.474,0],[[0,0],[.415,0],[.419,.007],[.417,.014],[0,.014]],'#f1e9d7',46).scale.set(1.126,1,1)
  const saucer=group(g,[-.243,.49,-.076])
  disc(saucer,[0,.005,0],.086,.009,p.ceramic)
  cup(saucer,[0,.009,0],p.ceramic).rotation.y=1.36
  book(g,[.133,.509,-.179],[.149,.038,.184],'#a25135',.117)
  book(g,[.145,.542,-.181],[.142,.024,.161],ink,.053)
  table(g,[.016,.496,.005],.191,.016,.229,'#956039',.021)
  const side=group(g,[-.29,0,.433])
  shade(side,[0,.002,0],.761,.75)
  disc(side,[0,.018,0],.158,.033,walnut)
  disc(side,[0,.188,0],.041,.325,p.bronze)
  disc(side,[0,.365,0],.237,.033,walnut,30)
  disc(side,[0,.383,0],.229,.008,oak,30)
  profile(side,[0,.387,0],[[0,0],[.064,0],[.106,.034],[.109,.042],[.101,.042],[.058,.012],[0,.012]],p.ceramic)
  for(let i=0;i<4;i++)ball(side,[.044*Math.sin(i*1.571),.437,.044*Math.cos(i*1.571)],[.063,.065,.063],i===1?'#b63c26':'#d4983a')
}
function standingLamp(parent:Host,p:Palette){
  const g=group(parent,[1.874,0,3.765],'lamp')
  shade(g,[0,.002,0],.62,.67)
  disc(g,[0,.027,0],.187,.047,walnut)
  disc(g,[0,.052,0],.149,.014,p.bronze)
  rod(g,[0,.06,0],[0,1.50,0],.015,p.bronze)
  profile(g,[0,1.36,0],[[.23,0],[.219,.052],[.149,.331],[.141,.333],[.217,0],[.23,0]],p.lamp,24)
  for(let i=0;i<22;i++){
    const a=i*TAU/22
    rod(g,[Math.sin(a)*.23,1.36,Math.cos(a)*.23],[Math.sin(a)*.15,1.691,Math.cos(a)*.15],.0028,ivory,undefined,5)
  }
  ball(g,[0,1.47,0],[.103,.116,.103],p.lamp)
}

function airConditioner(parent:Host,p:Palette){
  const ac=group(parent,port.ac,'ac')
  box(ac,[.008,0,0],[.204,.304,.883],p.ceramic,.039)
  box(ac,[.096,.036,0],[.035,.194,.836],chalk,.017)
  box(ac,[.087,-.097,0],[.034,.054,.744],ink,.009)
  for(let i=-5;i<=5;i++)box(ac,[.106,-.097,.064*i],[.016,.042,.006],'#647980')
  box(ac,[.119,-.126,0],[.067,.013,.78],p.ceramic,.005).rotation.z=-.43
  box(ac,[.115,.064,.307],[.004,.019,.052],p.pilot.ac,.001)
  for(let i=0;i<4;i++)box(ac,[.012,.151,-.04+.044*i],[.11,.004,.009],'#6b7a79')
  pipe(ac,[[-.04,.045,-.41],[-.04,.045,-.498],[-.1,.045,-.498]],.023,ivory)
}

function chair(parent:Host,at:P,yaw:number,material:Ink) {
  const g=group(parent,at)
  g.rotation.y=yaw
  shade(g,[0,.004,0],.72,.75)
  for(const a of [-1,1])for(const b of [-1,1]){
    rod(g,[a*.184,.018,b*.193],[a*.147,.432,b*.143],.0195,walnut)
    ball(g,[a*.184,.016,b*.193],[.045,.032,.045],ink,undefined,7)
  }
  for(const x of [-.15,.15])rod(g,[x,.431,-.166],[x,.77,-.245],.018,oak)
  table(g,[0,.435,0],.444,.045,.446,oak,.084)
  cushion(g,[0,.465,0],[.426,.08,.411],material)
  const back=group(g,[0,.65,-.208])
  back.rotation.x=-.19
  shell(back,[0,0,0],[[.385,.049,.021,-.073],[.42,.058,.024,-.05],[.428,.063,.026,.135],[.40,.053,.023,.161]],oak,3,true)
  box(back,[0,.052,.026],[.378,.163,.047],material,.023)
}

function dining(parent:Host,p:Palette){
  const g=group(parent,[-.924,0,-2.463],'entry')
  shade(g,[0,.002,0],1.84,1.69)
  profile(g,[0,.006,0],[[.026,0],[.366,0],[.366,.036],[.257,.064],[.108,.314],[.118,.61],[.244,.709]],walnut,26)
  disc(g,[0,.714,0],.424,.035,brass,30)
  disc(g,[0,.75,0],.561,.046,ash,36)
  disc(g,[0,.772,0],.553,.008,'#c39262',36)
  for(const a of [0,.5,1,1.5]){
    const t=a*Math.PI, x=Math.sin(t),z=Math.cos(t)
    chair(g,[x*.701,0,z*.702],t+Math.PI, a<1?green:'#c69466')
    const setting=group(g,[x*.368,.777,z*.368])
    setting.rotation.y=t
    table(setting,[0,.003,0],.312,.006,.247,'#dac798',.042)
    profile(setting,[0,.006,0],[[.043,.002],[.070,.002],[.104,.023],[.103,.026],[.091,.024],[.064,.008],[0,.008]],p.ceramic,18)
    for(const xx of [.128,.139])rod(setting,[xx,.011,-.107],[xx,.011,.099],.0028,walnut,undefined,5)
  }
  plant(g,[0,.777,0],.48,71,'#faf6e7','stem')
}

function entry(parent:Host,p:Palette){
  const g=group(parent,[2.237,0,-2.03],'entry')
  shade(g,[-.179,.003,0],.69,2.166)
  box(g,[0,.4,0],[.47,.766,1.246],oak,.018)
  box(g,[0,.796,0],[.488,.039,1.278],'#d4c5b0',.006)
  for(const i of [-1,1]){
    box(g,[-.237,.418,.307*i],[.022,.695,.603],ash,.004)
    for(let j=-4;j<=4;j++)box(g,[-.249,.421,.307*i+.061*j],[.005,.658,.023],'#bd936b')
    rod(g,[-.269,.575,.054*i],[-.269,.66,.054*i],.006,p.bronze)
  }
  plant(g,[0,.819,.353],.56,98,ivory,'herb')
  book(g,[-.024,.838,-.289],[.152,.041,.215],'#a06b45',-.098)
  profile(g,[.018,.816,-.033],[[0,.00],[.071,0],[.095,.028],[.093,.035],[.071,.007],[0,.007]],p.bronze)
  for(let i=0;i<2;i++) {
    const shoes=group(parent,[1.598+i*.148,.035,-3.064-i*.065],'entry')
    shoes.rotation.y=.23-i*.17
    table(shoes,[0,-.017,0],.115,.037,.256,'#74513a',.049)
    box(shoes,[0,.022,-.044],[.115,.061,.126],i?green:'#507867',.03)
  }
  table(parent,[.025,.008,-3.789],1.044,.017,.614,'#846846',.04)
  for(let i=0;i<9;i++)box(parent,[.025,.0186,-4.018+i*.0575],[.923,.004,.021],'#af946c',0,'entry')
}

export function living(parent:Host,p:Palette){
  const g=group(parent,undefined,'living')
  rug(g); couch(g,p); tea(g,p); standingLamp(g,p)
  plant(g,[-1.55,0,3.78],1.34,48,'#d2a26a')
  airConditioner(g,p)
  dining(parent,p)
  entry(parent,p)
}
