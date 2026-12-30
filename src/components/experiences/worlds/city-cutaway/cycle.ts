import { Bodywork, BRIGHT, LAMP, PAINT, mix, points, tau, type P } from './car-skin'
import { chassis, gasket, rim, tyre } from './vehicle-body'

/** Step-through e-bike. Low battery, enclosed rear hub motor, chain guard
 * and a pair of offset pedals. The rider's weight rests on the saddle. */
export function bicycle() {
  const b = new Bodywork(), trim = new Bodywork()
  const {rear,front,radius:r}=chassis.bike
  for(const x of [rear,front]){
    b.lathe(x,r,0,1,[[.191,-.019],[.219,-.039],[.24,-.022],[.24,.024],[.212,.039],[.191,.022],[.191,-.019]],tyre,0,24)
    b.lathe(x,r,0,1,[[.206,-.033],[.186,-.013],[.186,.013],[.206,.033]],rim,BRIGHT,24)
    const hub=x===rear ? .102 : .045
    b.lathe(x,r,0,1,[[0,-.052],[hub,-.046],[hub,.046],[0,.052]],0x4a5660,BRIGHT,16)
    trim.wheel(x,r,()=>{
      for (let i=0;i<14;i++){
        const angle=tau*i/14
        const z=i%2 ? -.029 : .029
        trim.bead([[x+hub*Math.cos(angle+.47),r+hub*Math.sin(angle+.47),z],
          [x+.193*Math.cos(angle),r+.193*Math.sin(angle),z*.5]],.0037,0x8b999b,BRIGHT,4)
      }
    })
    b.skin(14,4,0xffffff,PAINT,(u,v)=>{
      const a=.62+u*2.521, rad=.257+.016*Math.sin(Math.PI*v)
      return [x+rad*Math.cos(a),r+rad*Math.sin(a),.105*(v-.5)]
    })
  }
  for (const s of [-1,1]) {
    b.bead([[rear,.24,s*.071],[-.198,.266,s*.067],[-.333,.692,s*.052],[rear,.24,s*.071]],.018,0x314753)
    b.bead([[front,.24,s*.064],[.472,.518,s*.064],[.386,.747,0]],.024,rim,BRIGHT)
    trim.bead([[rear,.257,s*.061],[-.693,.556,s*.086],[-.258,.577,s*.086]],.011,gasket)
    trim.bead([[.271,.998,s*.208],[.304,1.105,s*.253]],.009,0x4b595f)
    trim.pod(.311,1.13,s*.257,.029,.068,.092,gasket,0,.83,8)
    trim.pod(.294,1.13,s*.257,.015,.057,.079,0x8799a8,BRIGHT,.81,8)
  }
  b.bead([[-.277,.491,0],[-.126,.258,0],[.151,.241,0],[.411,.694,0]],.051,0xffffff,PAINT,8)
  b.pod(-.176,.427,0,.249,.37,.197,0xffffff,PAINT,.48)
  b.pod(-.19,.62,0,.183,.072,.183,gasket,0,.63,8)
  b.bead([[-.243,.567,0],[-.295,.75,0]],.031,rim,BRIGHT)
  b.pod(-.281,.77,0,.31,.086,.211,tyre,0,.64)
  b.pod(-.57,.589,0,.379,.058,.17,0x34434a,0,.52,8)
  b.pod(-.749,.57,0,.042,.05,.082,0xf13127,LAMP,.79,8)
  b.pod(-.331,.243,.082,.513,.081,.044,0x343a42,BRIGHT,.49,8)
  b.bead([[.416,.648,0],[.32,.972,0]],.023,0x222c34)
  b.bead([[.229,1.003,-.277],[.351,.966,-.101],[.351,.966,.101],[.229,1.003,.277]],.017,tyre)
  b.pod(.419,.941,0,.118,.1,.108,0x29414e,BRIGHT,.81,8)
  b.pod(.469,.941,0,.034,.083,.091,0xfff1c5,LAMP,.77,8)
  // Basket with a rolled lip and a canvas lining.
  b.pod(.561,.726,0,.271,.203,.326,0x826040,0,.39,12)
  trim.bead(points(16,u=>{
    const c=Math.cos(u*tau),d=Math.sin(u*tau)
    return [.561+.143*Math.sign(c)*Math.sqrt(Math.abs(c)),.82,.172*Math.sign(d)*Math.sqrt(Math.abs(d))]
  }),.009,gasket)
  for(let j=0;j<4;j++)trim.bead([[.43,.807,.164-j*.108],[.428,.635,.164-j*.108],[.694,.636,.164-j*.108],[.699,.807,.164-j*.108]],.007,gasket)
  rider(b,trim)
  return {shell:b.geometry(),trim:trim.geometry()}
}

/** Tapered sections normal to the long axis of each arm or leg. */
function rider(b:Bodywork,trim:Bodywork) {
  const trousers=0x273949, skin=0xb87852, jacket=0xc26333, shoe=0xe3e0cc
  const limb=(a:P,d:P,ra:number,rd:number,color:number)=>{
    const angle=Math.atan2(d[1]-a[1],d[0]-a[0])
    b.skin(8,4,color,0,(u,v)=>{
      const r=mix(ra,rd,v)*(.95+.12*Math.sin(v*Math.PI)), c=r*Math.cos(u*tau)
      return [mix(a[0],d[0],v)-c*Math.sin(angle),mix(a[1],d[1],v)+c*Math.cos(angle),
        mix(a[2],d[2],v)+r*Math.sin(u*tau)]
    })
  }
  b.pod(-.258,.854,0,.294,.185,.303,trousers,0,.75)
  for(const s of [-1,1]){
    const hip:P=[-.237,.864,s*.098]
    const knee:P=[.083,.644+s*.072,s*.15]
    const ankle:P=[-.107+.073*s,.334+s*.067,s*.143]
    const pedal:P=[ankle[0]+.061,ankle[1]-.052,ankle[2]]
    b.bead([[-.046,.282,0],pedal],.012,0x6d8185,BRIGHT)
    b.box(...pedal,.079,.031,.108,tyre)
    limb(hip,knee,.097,.067,trousers)
    b.pod(...knee,.142,.123,.135,trousers,0,.89,8)
    limb(knee,ankle,.069,.046,trousers)
    b.pod(ankle[0]+.053,ankle[1]-.009,ankle[2],.19,.088,.101,shoe,0,.72,8)
    trim.pod(pedal[0],pedal[1]+.026,pedal[2],.201,.025,.101,0x8a6e4b,0,.52,8)
    const shoulder:P=[-.134,1.303,s*.153], elbow:P=[.025,1.093,s*.198], wrist:P=[.231,1.008,s*.232]
    b.pod(...shoulder,.157,.172,.134,jacket,0,.77,8)
    limb(shoulder,elbow,.076,.06,jacket)
    b.pod(...elbow,.118,.126,.117,jacket,0,.87,8)
    limb(elbow,wrist,.061,.039,jacket)
    b.pod(...wrist,.098,.079,.074,0x3c3230,0,.78,8)
  }
  b.skin(12,6,jacket,0,(u,v)=>{
    const x=-.255+.129*v
    const width=.147+.039*Math.sin(Math.PI*v*.764)
    return [x+(.123+.024*Math.sin(v*Math.PI))*Math.cos(u*tau),.894+.453*v,width*Math.sin(u*tau)]
  })
  b.pod(-.134,1.32,0,.257,.129,.361,jacket,0,.87)
  b.pod(-.239,.919,0,.249,.084,.306,0xa8462a,0,.61)
  b.pod(-.165,1.369,0,.249,.091,.283,0x9d452c,0,.63)
  b.pod(-.378,1.154,0,.177,.356,.306,0x294c50,0,.51)
  trim.pod(-.469,1.092,0,.045,.151,.237,0x346063,0,.41,8)
  for (const s of [-1,1]) trim.bead([[-.313,1.288,.143*s],[-.158,1.39,.122*s],[-.027,1.282,.113*s],[-.076,1.189,.138*s],[-.138,1.082,.168*s],[-.305,1.032,.166*s],[-.397,1.05,.139*s]],.017,0x233e43)
  b.pod(-.103,1.415,0,.119,.146,.132,skin,0,.85)
  b.pod(-.055,1.516,0,.204,.242,.174,skin,0,.84)
  b.pod(-.119,1.494,0,.169,.199,.194,0x291f1e,0,.83)
  b.pod(-.085,1.588,0,.277,.202,.238,0xf0dcaa,0,.94,16)
  b.pod(.029,1.561,0,.16,.033,.21,0x283433,0,.72,8)
  trim.bead(points(16,u=>[-.085+.137*Math.cos(u*tau),1.561,.119*Math.sin(u*tau)]),.008,gasket)
  trim.pod(.04,1.504,0,.044,.047,.039,skin,0,.88,8)
  for(const s of [-1,1]){
    trim.bead([[-.124,1.54,.113*s],[-.072,1.464,.094*s],[-.022,1.405,.045*s]],.008,gasket)
    trim.pod(-.041,1.507,.09*s,.045,.059,.026,skin,0,.89,8)
    trim.pod(.024,1.531,.054*s,.014,.009,.013,0x302126,0,.9,8)
  }
}
