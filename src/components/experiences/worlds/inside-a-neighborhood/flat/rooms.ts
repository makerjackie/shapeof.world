import * as T from 'three'
import { ball, box, group, mat, mesh, pipe, rod, shade } from '../kit'
import type { P } from '../plan'
import {
  ash, book, brass, chalk, cup, cushion, disc, ink, ivory, library, oak, plant, profile, random, sheet, table,
  TAU, walnut, surface, type Host, type Palette,
} from './forms'

function books(parent:Host,from:P,n:number,seed:number){
  const q=group(parent,from)
  const rnd=random(seed)
  let x=.008
  for(let j=0;j<n;j++){
    const w=.022+rnd()*.036,h=.184+rnd()*.089,d=.125+rnd()*.047
    const g=group(q,[x+w/2,h/2,d/2])
    if(j===n-1) {g.rotation.z=-.19; g.position.x+=h*.096}
    box(g,[0,0,0],[w,h,d],library[Math.floor(rnd()*library.length)])
    box(g,[0,.074,d/2],[w*.73,.005,.002],ivory)
    box(g,[0,-.054,d/2],[w*.77,.018,.002],ash)
    box(g,[0,h/2,.003],[w*.83,.002,d-.014],ivory)
    x+=w+.003
  }
}
function bedside(parent:Host,p:Palette,x:number,z:number,small=false){
  const g=group(parent,[x,0,z])
  shade(g,[0,.002,0],.863,.801)
  disc(g,[0,.061,0],.172,.115,walnut)
  profile(g,[0,.095,0],[[.171,0],[.226,.019],[.237,.314],[.221,.357],[.106,.374]],oak,24)
  for(let i=0;i<18;i++){
    const a=i*TAU/18
    rod(g,[.228*Math.cos(a),.129,.228*Math.sin(a)],[.237*Math.cos(a),.419,.237*Math.sin(a)],.008,ash,undefined,6)
  }
  disc(g,[0,.472,0],.252,.037,'#ead2ac',26)
  if(small) {
    book(g,[.026,.51,.002],[.176,.034,.235],ink,.138)
    book(g,[.034,.546,.008],[.166,.037,.203],'#bc6f49',-.069)
    const clock=group(g,[-.093,.636,-.049])
    rod(clock,[-.022,0,0],[.021,0,0],.069,ink,undefined,20)
    rod(clock,[-.025,0,0],[-.022,0,0],.063,ivory,undefined,20)
    rod(clock,[-.027,0,0],[-.027,.021,.034],.002,ink,undefined,6)
    rod(clock,[-.027,0,0],[-.027,.026,-.007],.003,ink,undefined,6)
    return
  }
  const lamp=group(g,[.045,.493,.018],'lamp')
  disc(lamp,[0,.016,0],.096,.032,p.bronze)
  rod(lamp,[0,.032,0],[0,.326,0],.010,p.bronze)
  profile(lamp,[0,.212,0],[[0,-.002],[.145,0],[.161,.015],[.162,.053],[.148,.095],[.120,.129],[.069,.15],[0,.16]],p.lamp,22)
  disc(lamp,[0,.374,0],.024,.009,p.bronze)
}

function blanket(g:Host,width:number,p:Palette,small:boolean) {
  // A single cloth crosses the mattress, curves around three edges and hangs
  // down. Every runner and woven selvedge follows the same surface.
  const d=width+.174
  const base=small?'#94acbd':'#ce9c70'
  const cloth=mat(base,.89,.007,{side:T.DoubleSide})
  cushion(g,[-.256,.53,0],[1.564,.142,width+.033],base)
  const nx=28, nz=32
  function quilt(xmin:number,xmax:number,zWidth:number,h:number,tint:T.Material,edge:number,samples:number) {
    const vertices:number[]=[],indices:number[]=[]
    for(let i=0;i<=samples;i++) {
      const u=i/samples
      const crease=edge?Math.max(0,1-u*6):0
      const rx=(1-Math.cos(crease*Math.PI/2))
      const tx=xmin+(xmax-xmin)*u
      for(let j=0;j<=nz;j++){
        const v=j/nz
        const fold=Math.max(0,1-Math.min(v,1-v)*6)
        const drop=1-Math.cos(fold*Math.PI/2)
        const dz=(drop>0?Math.sin(fold*Math.PI/2)-fold:0)*zWidth/6
        const z=(v-.5)*zWidth+Math.sign(v-.5)*dz
        const x=tx-(Math.sin(crease*Math.PI/2)-crease)*(xmax-xmin)/6
        const f=.006*Math.cos(17*x+6*z)+.006*Math.sin(17*z+13*x)+.006*Math.sin(z*4)
        const pleat=.014*Math.sin(31*x+v*1.1)*drop
        const middle=.009*Math.cos(z*18+u*1.55)
        const y=h+f+middle-(.347*Math.max(drop,rx))-.018*Math.min(drop,rx)
        vertices.push(x-.011*Math.sin(26*z)*rx,y,z+pleat)
        if(i&&j) {
          const k=i*(nz+1)+j
          indices.push(k-nz-2,k-nz-1,k,k,k-1,k-nz-2)
        }
      }
    }
    const m=mesh(g,surface(vertices,indices),tint)
    m.userData.cloth=true
  }
  quilt(-1.109,.427,d,.684,cloth,1,nx)
  const rolled=cushion(g,[.365,.67,0],[.298,.113,d-.099],small?'#e1e7da':'#f5dbc1',-.012,ivory)
  rolled.rotation.z=-.108
  const runner=mat(small?'#dfa656':'#4d7a70',.9,.006,{side:T.DoubleSide})
  quilt(-.881,-.401,d+.026,.714,runner,0,15)
  for(const x of [-.847,-.452])quilt(x,x+.019,d+.035,.725,p.fabric,0,2)
}
function bear(parent:Host){
  const g=group(parent,[.243,.801,-.179])
  const caramel='#af7345'
  ball(g,[0,.013,0],[.18,.235,.229],caramel)
  ball(g,[-.018,.163,0],[.21,.199,.247],'#bb8356')
  for(const z of [-.125,.125]){
    ball(g,[.012,.235,z*.765],[.072,.098,.083],caramel)
    ball(g,[-.026,.234,z*.765],[.021,.047,.048],ash)
    ball(g,[-.025,.062,z],[.101,.159,.097],caramel).rotation.x=Math.sign(z)*.429
    ball(g,[-.07,-.061,z*.746],[.153,.108,.091],caramel)
    ball(g,[-.097,.191,z*.375],[.019,.020,.023],ink,undefined,9)
  }
  ball(g,[-.114,.143,0],[.057,.065,.117],ivory)
  ball(g,[-.144,.158,0],[.024,.021,.039],ink)
}

function bed(parent:Host,p:Palette,small:boolean){
  const g=group(parent,small?[-4.629,0,2.743]:[4.707,0,2.084],small?'smallBedroom':'bedroom')
  if(small)g.rotation.y=Math.PI
  const width=small?1.28:1.80
  const hue=small?'#d3b698':'#738779'
  shade(g,[0,.003,0],3.77,width+1.731)
  for(const x of [-.759,.68])shade(g,[x,.026,0],1.58,width+1.654)
  table(g,[-.444,.012,0],2.199,.023,width+.671,small?'#d5ccb1':'#bdab8f',.109)
  for(const z of [-.5,.5]){
    for(const d of [.203,.255,.297])box(g,[-.61,.024,z*(width+2*d)],[1.758,.002,.015],ivory)
  }
  box(g,[.012,.192,0],[2.06,.225,width+.095],walnut,.024)
  table(g,[0,.295,0],2.14,.104,width+.139,oak,.083)
  cushion(g,[0,.414,0],[2.087,.282,width+.062],'#e5dece',0,'#d6c4a6')
  box(g,[1.089,.555,0],[.125,1.05,width+.239],walnut,.048)
  const sections=small?5:7
  for(let i=0;i<sections;i++){
    const pitch=(width+.173)/sections
    box(g,[1.022,.759,pitch*(i-(sections-1)/2)],[.116,.57,pitch-.008],hue,.054)
  }
  for(const sign of [-1,1]){
    const pillow=cushion(g,[.721,.661,sign*width*.229],[.489,.212,width*.44],chalk,.066*sign,ivory)
    pillow.rotation.z=.120
    if(!small) {
      const back=cushion(g,[.79,.812,.432*sign],[.473,.191,.641],'#efe7d6',.11*sign,ash)
      back.rotation.set(.042*sign,.067*sign,.97)
      const pad=cushion(g,[.568,.744,.342*sign],[.375,.169,.423],sign>0?'#a26442':'#61776e',-.089*sign,ivory)
      pad.rotation.z=1.034
    }
  }
  blanket(g,width,p,small)
  if(small)bear(g)
  bedside(g,p,.891,-width/2-.397)
  bedside(g,p,.867,width/2+.382,true)
  const slippers=group(g,[-.221,0,-width/2-.316])
  slippers.rotation.y=-.087
  for(const x of [-.084,.084]){
    table(slippers,[x,.036,0],.119,.023,.255,walnut,.055)
    box(slippers,[x,.072,.054],[.113,.066,.106],ivory,.028)
  }
}
function wardrobe(parent:Host){
  const g=group(parent,[5.557,0,-.417],'bedroom')
  shade(g,[0,.003,0],1.25,2.43)
  shade(g,[-.26,.004,0],.54,2.22)
  box(g,[0,1.136,0],[.617,2.272,1.481],oak,.025)
  box(g,[0,.041,0],[.621,.081,1.485],walnut,.007)
  for(let i=0;i<3;i++){
    const z=(i-1)*.487
    box(g,[-.316,1.179,z],[.032,2.15,.479],i===1?'#d5b390':'#b88b62',.008)
    const dz=z+(i===0?.193:-.19)
    rod(g,[-.351,.891,dz],[-.351,1.364,dz],.009,brass)
    for(const y of [.891,1.364])rod(g,[-.331,y,dz],[-.356,y,dz],.007,brass)
  }
  const chest=group(parent,[4.418,0,-.878],'bedroom')
  shade(chest,[0,.004,.21],1.924,.609)
  box(chest,[0,.401,0],[1.313,.76,.539],'#b3875c',.02)
  box(chest,[0,.792,0],[1.34,.046,.552],ivory,.012)
  for(let i=0;i<3;i++){
    box(chest,[0,.167+i*.233,.282],[1.256,.226,.029],ash,.006)
    rod(chest,[-.074,.211+i*.233,.313],[.074,.211+i*.233,.313],.008,brass)
  }
  plant(chest,[.327,.815,-.062],.77,88,ivory,'herb')
  book(chest,[-.314,.853,.028],[.228,.064,.251],ink,.024)
  book(chest,[-.303,.901,.029],[.212,.029,.267],'#a98359',-.039)
}
function storage(parent:Host){
  const g=group(parent,[-3.728,0,1.282],'smallBedroom')
  box(g,[0,.402,-.145],[2.139,.793,.033],walnut,.007)
  for(let i=0;i<=5;i++)box(g,[(i-2.5)*.418,.407,0],[.02,.762,.333],oak,.005)
  for(const y of [.042,.407,.781])box(g,[0,y,0],[2.129,.032,.338],ash,.007)
  shade(g,[0,.003,.041],3.427,.625)
  for(let i=0;i<5;i++)for(let j=0;j<2;j++){
    const x=(i-2)*.418,y=.23+j*.37
    box(g,[x,y,-.119],[.399,.345,.013],'#79593d')
    if((i+j)%2===0) {
      books(g,[x-.176,y-.167,-.027],7,71+i+j)
    }else {
      box(g,[x,y,.033],[.374,.305,.281],i%2?'#f7e1bd':'#789684',.014)
      box(g,[x,y+.047,.173],[.104,.031,.013],walnut,.006)
    }
  }
  // Wooden train and nesting arches.
  const toys=group(g,[-.367,.802,.024])
  for(let j=0;j<3;j++) {
    const wagon=group(toys,[j*.208,0,0])
    box(wagon,[0,.064,0],[.186,.057,.101],j%2?'#c56a48':'#5f8d81',.007)
    box(wagon,[0,.117,0],[.117,.063,.085],j===0?'#d59b42':ash,.009)
    for(const x of [-.05,.05])for(const z of [-.054,.054])rod(wagon,[x,.032,z],[x,.032,z*1.2],.031,walnut)
  }
  plant(g,[.822,.799,0],.6,80,chalk,'herb')
}
function deskChair(parent:Host,p:Palette){
  const seat=group(parent,[-4.347,0,.041],'study')
  seat.rotation.y=-.316
  shade(seat,[0,.003,0],1.15,1.18)
  disc(seat,[0,.247,0],.037,.341,p.chrome)
  for(let j=0;j<5;j++) {
    const g=group(seat);g.rotation.y=j*TAU/5
    rod(g,[0,.141,0],[.279,.069,0],.023,ink)
    ball(g,[.279,.046,0],[.077,.083,.061],ink)
  }
  table(seat,[0,.404,0],.518,.071,.52,ink,.087)
  cushion(seat,[0,.479,0],[.49,.126,.49],'#4f7071')
  const back=group(seat,[0,.736,.25])
  back.rotation.x=.135
  box(back,[0,0,0],[.524,.536,.089],ink,.044)
  box(back,[0,.035,-.037],[.497,.451,.066],'#4e6d72',.031)
  for(const d of [-1,1]){
    pipe(seat,[[d*.241,.395,-.122],[d*.3,.416,-.122],[d*.3,.645,-.122],[d*.3,.645,.147],[d*.241,.738,.196]],.018,ink)
    box(seat,[d*.3,.646,.011],[.056,.044,.297],'#41595a',.017)
  }
}
function study(parent:Host,p:Palette){
  const g=group(parent,[-4.615,0,-.823],'study')
  shade(g,[0,.003,0],2.115,1.088)
  table(g,[0,.752,0],2.023,.054,.692,ash,.055)
  for(const x of [-.918,.918]) {
    for(const z of [-.272,.272])rod(g,[x,.006,z],[x,.731,z],.028,walnut)
    rod(g,[x,.082,-.272],[x,.082,.272],.022,walnut)
  }
  box(g,[-.644,.375,0],[.431,.692,.591],oak,.017)
  for(let j=0;j<3;j++){
    box(g,[-.644,.149+j*.22,.297],[.397,.214,.022],ash,.006)
    rod(g,[-.702,.179+j*.22,.323],[-.594,.179+j*.22,.323],.009,p.bronze)
  }
  const screen=group(g,[.355,.783,-.117],'desk')
  table(screen,[0,.022,0],.265,.043,.204,ink,.029)
  box(screen,[0,.137,0],[.047,.214,.032],ink,.005)
  box(screen,[0,.297,0],[.609,.359,.028],ink,.013)
  box(screen,[0,.299,.016],[.588,.327,.008],'#204448',.003)
  box(screen,[0,.322,.023],[.512,.205,.006],'#486165')
  for(let i=0;i<6;i++)box(screen,[-.062,.39-.022*i,.028],[.244+.081*Math.cos(i),.006,.002],i%2?ash:'#c6e0d1')
  table(g,[.356,.791,.157],.409,.021,.132,ink,.01)
  for(let i=0;i<14;i++)for(let j=0;j<4;j++)box(g,[.356+(i-6.5)*.027,.803,.153+(j-1.5)*.026],[.024,.006,.023],'#87928f')
  ball(g,[.675,.797,.162],[.073,.042,.123],ink)
  cup(g,[-.204,.783,.122],ivory)
  const lamp=group(g,[-.832,.781,-.112],'lamp')
  disc(lamp,[0,.013,0],.103,.024,ink)
  pipe(lamp,[[0,.026,0],[0,.359,0],[.236,.522,0],[.304,.485,0]],.014,p.bronze)
  const head=group(lamp,[.302,.428,0]);head.rotation.z=.39
  profile(head,[0,0,0],[[.091,0],[.058,.094],[.042,.112],[0,.117]],ink)
  disc(head,[0,.005,0],.088,.015,p.lamp)
  book(g,[-.488,.807,.067],[.171,.049,.214],ink,-.083)
  book(g,[-.49,.841,.075],[.165,.023,.209],'#bd8156',.042)
  const shelf=group(parent,[-3.177,0,.778],'study')
  box(shelf,[0,.37,.176],[1.648,.731,.026],walnut,.006)
  for(const d of [-1,1])box(shelf,[.808*d,.37,0],[.03,.712,.39],oak,.006)
  for(const y of [.063,.391,.719])box(shelf,[0,y,0],[1.648,.027,.391],ash,.005)
  shade(shelf,[0,.003,-.024],2.55,.747)
  for(const y of [.076,.408]){
    box(shelf,[0,y+.149,.141],[1.591,.304,.021],walnut)
    const booksRow=group(shelf,[.728,y,-.027])
    booksRow.rotation.y=Math.PI
    books(booksRow,[0,0,0],30,y>.1?219:38)
  }
  plant(shelf,[.464,.739,.005],.773,12,'#bd7443','herb')
  deskChair(parent,p)
}
export function rooms(parent:Host,p:Palette,closet:Host) {
  bed(parent,p,false)
  bed(parent,p,true)
  wardrobe(closet)
  storage(parent)
  study(parent,p)
}
