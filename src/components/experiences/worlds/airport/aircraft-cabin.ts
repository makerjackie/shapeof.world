import * as THREE from 'three'
import { CAPACITY } from './model'
import { cutBack, entryCut } from './aircraft-hull'
import { cabinPassengers } from './aircraft-passengers'
import { fittings, servicePortrait } from './aircraft-interior'
import { Skin, sides, DECK, PI, TAU, cos, sin, lerp, hull, rad, sum, type Point } from './aircraft-shapes'

const carpet=0x304455, navy=0x1b3f57, pale=0xe0e2db, shell=0x9aabb5, edge=0x338493, steel=0x7b919f
const ROWS=CAPACITY/6
const pitch=.84
const rowX=(i:number)=>-9.14+pitch*i

/** Soft-edged textile/foam volumes, lofted from superelliptic cross-sections. */
function pad(skin:Skin, center:Point, size:Point, tint:number, lean=0, n=8) {
  const ease=(x:number)=>Math.sign(x)*Math.pow(Math.abs(x),.444)
  const [w,h,d]=size
  // Shared caps avoid two rings of zero-area triangles on each of 150 seats.
  const foot=skin.vertex(sum(center,[lean*.5,-h*.5,0]),tint)
  const crown=skin.vertex(sum(center,[-lean*.5,h*.5,0]),tint)
  const rows=[[.066,.947],[.872,1],[.981,.847]]
  for(const [j,[f,r]] of rows.entries()) {
    const begin=skin.pos.length/3
    for(let i=0;i<n;i++) {
      const angle=TAU*i/n
      const point:Point=[w*.5*r*ease(sin(angle))-lean*(f-.5),h*(f-.5),d*.5*r*ease(cos(angle))]
      const k=skin.vertex(sum(center,point),tint)
      const next=begin+(i+1)%n
      if(j===0) skin.faces.push(foot,next,k)
      else skin.quad(k-n,next-n,next,k)
      if(j===rows.length-1) skin.faces.push(crown,k,next)
    }
  }
}

function seat() {
  const g = new Skin()
  g.block([.02,.349,0],[.415,.059,.396],0x5c7582)
  pad(g,[.021,.427,0],[.472,.117,.424],navy)
  pad(g,[-.191,.787,0],[.112,.787,.417],navy,.102)
  pad(g,[-.224,1.104,0],[.124,.211,.411],edge,.026)
  // A fitted cloth wraps the headrest and falls slightly lower on the front.
  const fold=[[-.068,1.108],[-.078,1.191],[-.053,1.215],[.031,1.215],[.055,1.19],[.067,1.078]]
  g.patch(2,fold.length-1,0xf0ece0,(u,v)=>{
    const [x,y]=fold[Math.round(v*(fold.length-1))]
    return [-.224+x-Math.sign(x)*Math.abs(u-.5)*.009,y-.003*Math.abs(u-.5),(u-.5)*.271]
  })
  g.block([-.265,.876,0],[.027,.282,.365],shell,.124)
  g.block([-.288,1.009,0],[.033,.039,.088],0x465c6b,.124)
  g.block([-.235,.612,0],[.028,.13,.344],0x174259,.102)
  g.block([-.239,.685,-.028],[.017,.032,.224],0xd9cbb7,.102)
  g.block([.044,.493,.056],[.047,.017,.062],0xc1c0b2,.048)
  for(const s of sides) {
    g.block([-.083,.532,.203*s],[.067,.203,.027],steel)
    g.block([.018,.625,.205*s],[.351,.053,.031],0x283747)
    g.panel([-.124,.484,.169*s],[-.124,.484,.138*s],[.056,.493,.036*s],[.056,.493,.079*s],0x556e77)
  }
  return g
}

function trainer(g:Skin,x:number,z:number) {
  // The same off-white low tops, blue heel inserts and teal side tape as in the terminal.
  const curve=(u:number)=>Math.sign(u)*Math.abs(u)**.714
  const shell=(levels:number[][],shade:number)=>{
    g.patch(14,levels.length-1,shade,(u,v)=>{
      const [y,offset,length,width]=levels[Math.round(v*(levels.length-1))]
      return [x+offset+length*curve(cos(TAU*u)),y,z+width*curve(sin(TAU*u))]
    },true)
  }
  shell([[.004,.048,.104,.045],[.012,.048,.119,.053],[.027,.048,.119,.054]],0xc4cbd0)
  shell([[.025,.048,.118,.053],[.043,.049,.116,.053],[.065,.044,.109,.05],
    [.086,.014,.073,.047],[.114,-.006,.052,.044]],0xf7f6ed)
  shell([[.103,-.008,.057,.045],[.115,-.007,.053,.044],[.126,-.007,.049,.043]],0x2c4e6e)
  for(const s of sides) {
    g.panel([x-.055,.034,z+s*.042],[x+.02,.033,z+s*.055],[x+.033,.045,z+s*.055],[x-.052,.049,z+s*.043],0x18757b)
  }
  for(let j=0;j<4;j++) {
    const xx=x+.041+j*.014, y=.098-.007*j
    g.rod([xx,y,z-.024],[xx+.003,y,z+.023],.0034,0xb3bdc3,5)
  }
}

function seatNumber(g:Skin) {
  // Physical 1F identifier on the outboard armrest, visible in the cutaway.
  g.block([.014,.545,.204],[.223,.116,.024],0x0f3441)
  const ink=(x:number,y:number,w:number,h:number,colour=0xfff5d5)=>{
    g.panel([x,y,.217],[x+w,y,.217],[x+w,y+h,.217],[x,y+h,.217],colour)
  }
  ink(-.093,.493,.012,.104,0xf2b34d)
  ink(-.029,.505,.017,.082)
  ink(-.049,.567,.022,.012)
  ink(-.048,.505,.055,.012)
  ink(.027,.505,.017,.082)
  ink(.043,.572,.048,.015)
  ink(.043,.541,.039,.014)
}

/** Seat 1F. The passenger turns towards the window. The jacket, satchel and
 * swept-back hair use the same palette and proportions as the walking rig. */
function windowTraveller() {
  const g=new Skin()
  const coat=0x008b93, denim=0x365577, skin=0xe6ac86, hair=0x231a1c
  const trim=0x074b53, strap=0x9c581c, gold=0xf7aa25
  seatNumber(g)
  pad(g,[-.22,1.158,0],[.151,.159,.347],coat,.016)
  g.block([-.222,1.211,0],[.164,.028,.352],gold,.104)
  g.block([-.232,1.237,0],[.132,.011,.321],0xffc957,.104)
  pad(g,[.082,.545,0],[.348,.119,.298],denim,.021)
  for(const s of sides) {
    const thigh:Point=[.241,.554,.084*s]
    const boot:Point=[.292-.031*s,.113,.095*s]
    g.rod([-.018,.572,.081*s],thigh,.077,denim,10)
    g.ball(thigh,[.079,.076,.075],denim)
    const leg=[thigh[0]-boot[0],thigh[1]-boot[1],thigh[2]-boot[2]] as Point
    g.lathe(boot,leg,[[.003,.051],[.031,.055],[.107,.052],[.271,.069],[.376,.064],[.443,.074]],denim,11)
    g.lathe(boot,leg,[[0,.054],[.016,.057]],0x294969,11)
    trainer(g,boot[0],boot[2])
    g.rod([-.054,.518,.178*s],[.109,.618,.147*s],.017,0x24333c,5)
    g.rod([.109,.618,.147*s],[.147,.623,.044*s],.017,0x24333c,5)
  }
  pad(g,[-.004,.784,0],[.226,.482,.329],coat,.069,16)
  pad(g,[.024,.604,0],[.228,.063,.337],trim,.013,12)
  g.rod([-.021,.971,0],[-.007,1.101,0],.062,skin,12)
  g.ball([-.006,1.002,0],[.094,.051,.128],trim,14,5)
  g.ball([-.097,.968,0],[.066,.087,.135],0x087c83,12,6)
  g.rod([.076,.961,0],[.124,.613,0],.005,0xa2d5ce,5)
  g.rod([.076,.964,0],[.083,.941,0],.009,0xe7ba74,5)
  for(const s of sides) {
    g.panel([.078,.992,.061*s],[.076,.969,.091*s],[.09,.921,0],[.08,.97,0],0xf3ede0)
    const elbow:Point=[.037,.726,.174*s]
    const wrist:Point=s===1?[.219,.726,.081]:[.193,.697,-.043]
    g.ball([-.021,.917,.137*s],[.084,.081,.061],coat,10,5)
    g.rod([-.019,.922,.132*s],elbow,.064,coat,10)
    g.ball(elbow,[.064,.064,.055],coat,9,5)
    g.rod(elbow,wrist,.051,coat,9)
    g.rod([.199,wrist[1],wrist[2]+s*.008],wrist,.054,trim,9)
    const palm:Point=[wrist[0]+.035,wrist[1]-.008,wrist[2]-.013*s]
    g.ball(palm,[.043,.025,.033],skin,9,5)
    for(let f=0;f<4;f++) {
      const z=(f-1.5)*.012
      g.rod(sum(palm,[.016,0,z]),sum(palm,[.066-.004*Math.abs(f-1),-.026,z-.003*s]),.0067,skin,5)
    }
    g.rod(sum(palm,[.002,.005,-.022*s]),sum(palm,[.036,.011,-.04*s]),.011,skin,6)
  }
  pad(g,[.168,.666,.052],[.117,.157,.241],0xdc8d1e,-.026)
  pad(g,[.198,.706,.052],[.091,.077,.243],0xffb731,-.023)
  g.block([.247,.682,.052],[.015,.055,.022],strap)
  g.ball([.259,.692,.052],[.009,.013,.011],0xf7dc98,8,4)
  const sash:Point[]=[[-.072,1.02,-.129],[.047,.998,-.12],[.101,.94,-.086],[.124,.817,-.023],[.151,.73,.084]]
  for(let i=1;i<sash.length;i++) g.rod(sash[i-1],sash[i],.014,strap,7)
  const headStart=g.pos.length
  const headShape=[
    [1.054,.021,.019,.071],[1.069,.053,.044,.047],[1.111,.083,.068,.024],
    [1.143,.094,.078,.012],[1.179,.093,.076,.011],[1.216,.088,.077,.006],
    [1.238,.054,.055,0],[1.245,.003,.003,0],
  ]
  g.patch(18,headShape.length-1,skin,(u,v)=>{
    const [y,w,d,x]=headShape[Math.round(v*(headShape.length-1))]
    return [x+w*sin(TAU*u),y,d*cos(TAU*u)]
  })
  g.ball([-.035,1.181,0],[.092,.102,.086],hair,16,9)
  g.ball([.008,1.234,0],[.091,.056,.087],hair,16,8)
  g.ball([-.102,1.138,.012],[.048,.063,.051],hair)
  g.rod([-.112,1.131,.011],[-.13,1.093,.018],.043,0x1d4148,8)
  g.rod([-.123,1.109,.014],[-.126,.995,.048],.04,hair,10,true)
  g.ball([.105,1.119,0],[.012,.021,.011],skin)
  for(const s of sides) {
    g.ball([.033,1.177,.069*s],[.021,.067,.017],hair,9,6)
    g.ball([.015,1.133,.076*s],[.016,.024,.009],skin,9,6)
    g.ball([.015,1.115,.083*s],[.006,.006,.005],0xd7a14a,7,4)
    g.ball([.097,1.149,.032*s],[.005,.006,.015],0xe1d3bb,9,5)
    g.ball([.102,1.149,.032*s],[.004,.006,.006],0x262122,7,4)
    g.rod([.105,1.155,.019*s],[.091,1.154,.047*s],.0021,0x322229,5)
    g.ball([.106,1.151,.03*s],[.0014,.0015,.0014],0xfff1d8,5,3)
    g.rod([.105,1.17,.016*s],[.091,1.166,.047*s],.0025,0x513631,5)
    g.rod([.101,1.09,0],[.097,1.094,.019*s],.0026,0x9e4b41,5)
  }
  for(let i=0;i<4;i++) {
    const y=1.201+i*.007
    g.rod([.074,y+.017,.046],[.102,y,-.004],.008,0x312126,6)
    g.rod([.102,y,-.004],[.066,y-.025,-.066],.008,0x312126,6)
  }
  const angle=.395
  for(let i=headStart;i<g.pos.length;i+=3) {
    const [x,z]=[g.pos[i],g.pos[i+2]]
    g.pos[i]=x*cos(angle)-z*sin(angle)-.009
    g.pos[i+2]=x*sin(angle)+z*cos(angle)
  }
  return g
}

/** Fixed seats are instanced. Travellers fill the cabin in boarding order. */
function seating(root:THREE.Group,finish:THREE.Material) {
  const placements:THREE.Matrix4[]=[]
  for(let i=0;i<ROWS;i++) {
    for(let j=0;j<6;j++) {
      const z=(.502+Math.floor((5-j)/2)*.455)*(j%2===0?-1:1)
      placements.push(new THREE.Matrix4().makeTranslation(rowX(i),DECK,z))
    }
  }
  // Board the two other right-hand seats in this row first. This leaves 1F
  // free until the tracked traveller takes it on departure, and keeps all
  // 150 places available on the inbound flight.
  const windowIndex=CAPACITY-5
  const firstRowWindow=placements[windowIndex]
  placements[windowIndex]=placements[CAPACITY-1]
  placements[CAPACITY-1]=firstRowWindow
  const hero=windowTraveller().finish(root,finish,'1F · Bay Air passenger',false)
  hero.position.setFromMatrixPosition(firstRowWindow)
  hero.visible=false
  const seats=new THREE.InstancedMesh(seat().geometry(),finish,CAPACITY)
  for(const [i,pose] of placements.entries()) seats.setMatrixAt(i,pose)
  seats.name='3 + 3 seats'
  seats.receiveShadow=true
  seats.computeBoundingSphere()
  root.add(seats)
  const people=cabinPassengers(root,finish,placements)
  return (rate:number, heroSeated:boolean) => {
    const total=THREE.MathUtils.clamp(Math.round(rate*CAPACITY),0,CAPACITY)
    hero.visible=heroSeated && total>0
    people(total-Number(hero.visible))
  }
}

function deck(liner:Skin, light:Skin) {
  liner.block([1.335,DECK-.057,0],[25.81,.114,3.736],carpet)
  liner.block([1.49,DECK+.002,0],[25.40,.006,.542],0x6b7070)
  for(const s of sides) {
    liner.block([1.34,DECK-.132,1.75*s],[24.31,.053,.077],steel)
    light.block([1.31,DECK+.008,.265*s],[24.573,.009,.016],0xffde98)
    light.block([1.37,DECK-.039,1.869*s],[24.63,.036,.017],0xffad42)
  }
  for(const x of [-11.06,14.12]) {
    liner.block([x,DECK-.011,0],[1.073,.036,3.638],0x88898a)
    light.block([x>0 ? 14.231 : x,5.34,0],[.073,.037,x>0 ? 1.045 : 1.51],0xffe3af)
  }
  // The near wall and locker bank disappear with the sectioned skin.
  liner.patch(12,18,pale,(u,v)=>hull(lerp(-10.04,12.86,u),lerp(-.041,cutBack,v),-1,-.068))
  liner.patch(16,1,shell,(u,v)=>hull(lerp(-10.04,12.86,u),cutBack,-1,-.068*v))
  for(const [a,b] of [[12.86,entryCut.aft],[entryCut.fore,14.73]]) {
    liner.patch(2,4,pale,(u,v)=>hull(lerp(a,b,u),lerp(entryCut.top,cutBack,v),-1,-.068))
    liner.patch(2,1,shell,(u,v)=>hull(lerp(a,b,u),cutBack,-1,-.068*v))
  }
  for(let i=0;i<ROWS;i++) {
    const end=rowX(i)+pitch*.5
    liner.patch(1,4,0xa7b2b2,(u,v)=>hull(end+.009*u,lerp(1.056,cutBack,v),-1,-.071))
  }
  for(let i=0;i<=40;i++) {
    const x=12.02-i*.533
    if(i===13 || Math.abs(4.37-x)<.46 || Math.abs(3.52-x)<.46) continue
    const oval=(w:number,h:number,d:number,c:number,skin:Skin)=>skin.patch(12,1,c,(u,v)=>
      hull(x+w*v*sin(u*TAU),rad(4.32+h*v*cos(u*TAU)),-1,d))
    oval(.168,.233,-.077,0x95a8aa,liner)
    oval(.119,.17,-.084,0x87b1c2,light)
  }
  for(let i=0;i<ROWS;i++) {
    const x=rowX(i)
    const bin=[
      [4.819,-1.389],[4.785,-1.019],[4.794,-.854],[4.837,-.747],[4.941,-.691],
      [5.059,-.691],[5.169,-.733],[5.208,-.864],[5.13,-1.092],[4.919,-1.315],[4.819,-1.389],
    ]
    const bank=(u:number,v:number):Point=>{
      const [y,z]=bin[Math.round(v*(bin.length-1))]
      return [x+.833*(u-.5),y,z]
    }
    liner.patch(1,bin.length-1,0xd3d9d9,bank)
    for (const s of sides) {
      liner.patch(1,bin.length-1,0x7b8a92,(u,v)=>u===1 ? bank((s+1)/2,v):[x+.4165*s,4.959,-1.071],s===1)
      liner.block([x,DECK+.008,s*1.111],[.018,.014,1.22],0x263946)
      const mid=liner.vertex([x-.076,DECK+.005,s*1.037],0x142634)
      for(let k=0;k<=16;k++) {
        const a=k*TAU/16
        const j=liner.vertex([x-.076+.322*sin(a),DECK+.005,s*1.037+.708*cos(a)],carpet)
        if(k) liner.faces.push(mid,j-1,j)
      }
    }
    liner.block([x,4.935,-.689],[.168,.033,.022],0x495b62)
    liner.block([x,4.934,-.674],[.126,.014,.011],0x9aa9ae)
    liner.block([x,4.827,-.746],[.828,.016,.026],shell)
    light.block([x-.333,4.833,-.732],[.041,.013,.024],i===8||i===9?0xf77835:0x51cebd)
  }
  light.block([.893,4.781,-.919],[21.098,.017,.071],0xffde95)
  liner.block([.945,5.215,-.861],[21.205,.035,.077],0xadbbb9)
  light.block([.945,5.222,-.816],[21.205,.017,.034],0xfff3c4)

  for(const x of [-11.432,14.275]) {
    const dir=x<0?1:-1
    // Bulkheads and galley carts are separated from the transverse door passage.
    liner.patch(16,1,0xbcc6c8,(u,v)=>{
      const z=(u-.5)*3.498
      const roof=3.556+1.92*Math.sqrt(1-(z/1.877)**2)
      return [x,lerp(DECK,roof,v),z]
    },dir===1)
    liner.block([x+.044*dir,4.347,0],[.044,1.737,.636],0x515e67)
    liner.block([x+.078*dir,4.287,.173],[.026,.038,.119],aluminium)
  }
  for(const x of [-9.96,12.028]) {
    for(const s of sides) {
      if(x>0 && s===1) {
        liner.block([x,3.916,.993],[.435,.888,1.126],0xb7c2c6)
        liner.block([x,4.393,.993],[.49,.033,1.24],0xcdd7d6)
        continue
      }
      liner.block([x,4.084,s*1.036],[.383,1.249,1.262],0xd7d9d5)
      for(let i=0;i<3;i++) {
        const z=s*(.651+.381*i)
        liner.block([x+.197,3.914,z],[.032,.809,.342],0xb5c2ca)
        liner.block([x+.22,4.213,z],[.022,.072,.198],0x41515e)
      }
      liner.block([x,4.364,s*1.039],[.441,.044,1.227],steel)
    }
  }
}

const aluminium=0xa8b5b9
function hold(liner:Skin,light:Skin) {
  // Separate forward and aft holds. The centre wing box stays clear.
  for(const [a,b] of [[-8.991,-2.26],[5.458,12.061]]) {
    const x=(a+b)/2, len=b-a
    liner.block([x,1.855,0],[len,.057,2.057],0x727d7b)
    liner.block([x,2.619,-1.029],[len,1.464,.076],0x394855)
    liner.block([x,3.312,0],[len,.043,2.213],0x4a5661)
    for(let n=0;n<12;n++) {
      const xx=a+n*.553
      liner.block([xx,2.609,-.971],[.056,1.402,.045],0x6e7b83)
      liner.block([xx,3.272,.042],[.064,.079,2.095],0x68747c)
    }
    for(const z of [-.911,-.555,.365,.952]) {
      liner.block([x,1.905,z],[len,.05,.087],0xb3bdba)
    }
    // Front hold: the tracked bag settles on the roller tops at [10.64, 1.956, .52].
    // Its free bay is deliberately clear of the stacked bags against the far wall.
    if(a>0) {
      for(const side of sides) {
        const rail = 10.64 + .374*side
        liner.block([rail,1.966,.476],[.036,.088,.812],0x42555d)
        light.block([rail,2.015,.478],[.024,.012,.684],0xffae2b)
      }
    }
    for(let i=0;i<len/.27;i++) {
      const xx=a+i*.27
      liner.rod([xx,1.934,-.89],[xx,1.934,.98],.022,0x99a7a6,6)
    }
    for(const end of [a,b]) liner.block([end,2.607,0],[.061,1.375,1.978],0x64757c)
    light.block([x,3.267,.523],[len,.026,.031],0xffdf9c)
    for(let i=0;i<3;i++) {
      const xx=a+.844+i*1.436
      liner.block([xx,2.449,-.171],[1.384,.936,1.594],i%2 ? 0x697a80 : 0x87949b)
      liner.block([xx,3.003,-.073],[1.384,.235,2.166],0xacb5b5)
      liner.block([xx,2.593,.755],[1.306,.716,.174],0x435368)
      for(const offset of [-.55,0,.55]) {
        liner.rod([xx+offset,1.987,.677],[xx+offset,3.17,1.06],.026,0xa2b0b2)
      }
      for(let j=0;j<4;j++) {
        const l=xx-.627+j*.31
        for(const s of sides) {
          liner.rod([l+.157*s,2.17,.852],[l-.157*s,2.927,.99],.014,0xa99267,5)
        }
      }
      liner.block([xx+.277,2.635,.967],[.364,.218,.026],0xd6d3c3)
      for(let k=0;k<3;k++) liner.block([xx+.279,2.594+k*.041,.99],[.26-.031*k,.013,.018],0x455761)
      liner.block([xx,3.12,1.007],[1.417,.047,.042],0xe8ae58)
    }
    for(let j=0;j<5;j++) {
      const xx=b-.283-j*.421
      const p:Point=[xx,2.129,-.588]
      pad(liner,p,[.392,.344,.617],[0x8c3134,0x225671,0x9e5436,0x354963,0x8b3f36][j])
      liner.block([xx,2.159,-.274],[.17,.035,.026],0xa3a8a4)
      liner.block([xx,2.117,-.272],[.367,.019,.031],0x192835)
      liner.block([xx+.094,2.169,-.258],[.053,.081,.018],pale)
      if(j%3!==0) {
        pad(liner,[xx,2.448,-.611],[.372,.304,.53],j===2?0x3e726b:0x554963)
        liner.block([xx,2.438,-.342],[.313,.026,.019],0x233442)
        liner.block([xx,2.49,-.325],[.164,.031,.022],aluminium)
      }
    }
  }
}

function worker(root:THREE.Group,finish:THREE.Material,zone:number) {
  const outfit=zone ? 0x008983 : 0x008b94, trousers=0x124052
  const skin=zone ? 0xc28b62 : 0xd69d7b
  const body = new THREE.Group()
  body.name='Cabin service'
  root.add(body)
  const lower=new Skin(), torso=new Skin(), arm=new Skin()
  const legs = sides.map(s=>{
    const leg=new Skin()
    leg.rod([.084*s,0,0],[.116*s,-.39,.038],.082,trousers,9)
    leg.rod([.116*s,-.39,.038],[.128*s,-.793,-.023],.062,trousers,9)
    leg.ball([.116*s,-.39,.038],[.073,.084,.072],trousers)
    leg.ball([.128*s,-.811,.044],[.072,.059,.132],0x202d31)
    pad(leg,[.128*s,-.852,.044],[.135,.026,.242],0x414a52)
    const mesh=leg.finish(body,finish,'Step',false)
    mesh.position.y=.867
    return mesh
  })
  pad(lower,[0,.854,0],[.324,.202,.217],trousers)
  lower.finish(body,finish,'Uniform',false)
  // Upper body hinges at the pelvis, the wiping arm rotates at the shoulder.
  pad(torso,[0,.247,.018],[.348,.506,.229],outfit,0,14)
  pad(torso,[0,.477,.023],[.202,.055,.178],0x13576a,0,12)
  torso.block([0,.164,-.096],[.286,.047,.026],0xb5ddd0)
  torso.block([0,.336,-.094],[.218,.062,.024],0xdef1db)
  torso.block([0,.269,.126],[.016,.387,.021],0xa3dbcb)
  torso.block([-.078,.307,.123],[.083,.054,.026],0xd5e4dd)
  servicePortrait(torso,zone,skin)
  for(const s of sides) {
    torso.rod([s*.132,.132,.119],[s*.071,.063,.137],.009,0x13576a)
    torso.rod([s*.134,.435,.079],[s*.067,.468,.094],.014,0x15616b)
  }
  torso.rod([-.147,.414,.048],[-.18,.172,.135],.068,outfit,9)
  torso.rod([-.18,.172,.135],[-.108,.11,.372],.039,skin,8)
  torso.ball([-.108,.11,.372],[.047,.06,.069],0x97e4da)
  torso.lathe([-.11,0,.38],[0,1,0],[
    [-.079,0],[-.076,.043],[-.063,.047],[.041,.048],[.082,.033],[.098,.024],[.151,.022],
  ],0xf5d37b,12)
  torso.rod([-.11,.143,.38],[-.11,.165,.38],.027,0x227778,9,true)
  torso.block([-.11,.187,.408],[.052,.047,.128],0xdee6e1)
  torso.block([-.11,.189,.477],[.038,.034,.025],0x227778)
  torso.rod([-.11,.176,.447],[-.11,.117,.461],.008,0x1a7276)
  for(let j=0;j<3;j++) torso.rod([-.144,.097+.015*j,.414],[-.09,.095+.015*j,.425],.009,0x97e4da,6)
  const chest=torso.finish(body,finish,'Service crew',false)
  chest.position.y=.867

  arm.rod([0,0,0],[.027,-.23,.158],.071,outfit,9)
  arm.ball([0,0,0],[.076,.084,.091],outfit)
  arm.ball([.027,-.228,.157],[.068,.064,.064],outfit,9,5)
  arm.rod([.024,-.229,.158],[.018,-.234,.204],.061,0x13576a,9)
  arm.rod([.017,-.234,.202],[-.018,-.249,.414],.046,skin,9)
  arm.ball([-.025,-.253,.44],[.061,.042,.086],0xa5e0dd)
  for(let i=-1;i<=2;i++) arm.rod([i*.017-.026,-.255,.459],[i*.017-.026,-.267,.532],.011,0xa5e0dd)
  arm.block([-.019,-.29,.468],[.157,.028,.143],0xffcf5e)
  arm.block([-.019,-.336,.521],[.157,.101,.016],0xf5b946,.085)
  arm.block([-.019,-.359,.529],[.142,.018,.011],0xe88837,.085)
  const hand=arm.finish(chest,finish,'Wiping',false)
  hand.position.set(.142,.422,.04)
  return (progress:number, time:number) => {
    body.visible=progress>.004 && progress<.996
    if(!body.visible) return
    const step=progress*12.97
    const row=Math.floor(step), phase=step-row
    const move=THREE.MathUtils.smoothstep(phase,.004,.39)
    const reach=Math.sin(PI*THREE.MathUtils.smoothstep(phase,.24,.99))
    const f=zone+.5
    const stride=Math.sin(PI*move)
    body.position.set(rowX(12+zone*12-Math.min(12,row+move))+.18,DECK+(stride*.027),0)
    body.rotation.y=(zone?PI:0)+(zone?1:-1)*stride*.985
    chest.rotation.x=.16+.54*reach+.09*sin(time*3+f)
    chest.rotation.z=.082*cos(time*5+f)
    hand.rotation.x=.219-.41*reach+.159*cos(time*6.3+f)
    hand.rotation.y=.33*sin(time*6.3+f)
    legs[0].rotation.x=stride*.41
    legs[1].rotation.x=-stride*.41
  }
}

export function makeCabin(root:THREE.Group) {
  const room=new THREE.Group()
  room.name='Passenger cabin and lower hold'
  root.add(room)
  const interior = new Skin(), light=new Skin()
  deck(interior,light)
  hold(interior,light)
  const finish = new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,roughness:.71,metalness:.072,emissive:0x111311})
  interior.finish(room,finish,'Liners and baggage hold',false)
  light.finish(room,new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide}),'Interior lights',false)
  // Only the liners and hold need to draw from outside through the open doors.
  const rows=new THREE.Group()
  room.add(rows)
  const seats=seating(rows,finish)
  const cleaners=[worker(rows,finish,0),worker(rows,finish,1)]
  let dressed=false
  return (section:boolean, open:boolean, rate:number, progress:number, time:number, heroSeated=false) => {
    room.visible=section || open
    rows.visible=section
    if(!section) return
    if(!dressed) {
      fittings(ROWS,rowX).finish(rows,finish,'Galley, seat fittings and cargo restraints',false)
      dressed=true
    }
    seats(rate,heroSeated)
    for(const animate of cleaners) animate(progress,time)
  }
}
