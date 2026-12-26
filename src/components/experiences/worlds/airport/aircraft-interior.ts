import { Skin, DECK, sides, type Point } from './aircraft-shapes'

const steel=0x8c9ba4, pale=0xc8d1d1, shadow=0x273844, rail=0x536674
const navy=0x123e50, amber=0xe9a939, cream=0xeee9db

function galley(g:Skin) {
  // Cart brakes, door catches and counter seals. Keep the entry cross-aisle
  // clear between the forward cabinet and the flight-deck partition.
  const x=12.028
  g.block([x,3.522,.993],[.449,.125,1.145],shadow)
  g.block([x,4.367,.993],[.467,.042,1.154],rail)
  for(let j=0;j<3;j++) {
    const z=.619+j*.375
    g.block([x+.231,3.965,z],[.025,.773,.352],steel)
    g.block([x+.246,3.939,z],[.01,.644,.31],pale)
    g.block([x+.256,4.214,z],[.018,.066,.187],shadow)
    g.block([x+.265,4.228,z],[.014,.019,.152],0xc5c6c3)
    g.block([x+.258,4.313,z+.114],[.026,.017,.081],0xbb543c)
    for(const s of sides) {
      g.block([x+.242,3.568,z+s*.058],[.033,.037,.071],s===1 ? 0xa03c2b : 0x236c63)
      g.rod([x+.135,3.502,z+s*.131],[x+.135,3.502,z+s*.157],.046,0x23333c,9,true)
    }
    for(let k=0;k<3;k++) g.block([x+.255,3.699+.028*k,z],[.009,.01,.19],rail)
  }
  // Section-facing service panel with a recess for the latch and a kick plate.
  g.block([x,3.953,1.568],[.441,.801,.037],steel)
  g.block([x,3.951,1.592],[.392,.736,.018],0xb4bfc3)
  g.block([x,3.643,1.606],[.369,.101,.024],rail)
  for(const s of sides) {
    g.block([x+s*.201,3.944,1.602],[.013,.791,.022],pale)
    for(let k=0;k<3;k++) g.rod([x+.197*s,3.704+.263*k,1.607],[x+.197*s,3.704+.263*k,1.621],.009,rail,7,true)
  }
  for(let j=0;j<7;j++) g.block([x,3.773+.024*j,1.604],[.282,.01,.01],0x4a5c68)
  g.block([x,4.171,1.608],[.331,.23,.02],0x183d4b)
  g.block([x,4.212,1.622],[.239,.063,.012],0x142430)
  g.block([x,4.21,1.642],[.194,.023,.028],pale)
  g.block([x-.069,4.126,1.622],[.134,.013,.008],0xd8d4bb)
  g.block([x-.087,4.1,1.622],[.098,.008,.008],0x99b5b2)
  for(const s of sides) g.rod([x+.094+s*.024,4.12,1.616],[x+.094+s*.024,4.12,1.634],.012,s>0?0x27b998:amber,8,true)

  // Built-in beverage unit. A low front shoulder leaves 1F's sightline open.
  g.block([x+.012,4.539,.912],[.387,.267,.862],0xd2d8d3)
  g.block([x+.012,4.676,.912],[.4,.015,.866],steel)
  g.block([x+.012,4.529,1.351],[.382,.217,.018],0x405768)
  g.block([x+.012,4.538,1.362],[.326,.147,.01],0x26353a)
  for(const s of sides) {
    const xx=x+.012+s*.078
    g.block([xx,4.545,1.383],[.109,.091,.039],0x839397)
    g.block([xx,4.55,1.407],[.078,.039,.016],shadow)
    g.block([xx,4.607,1.368],[.061,.006,.014],s===1 ? 0x59b7b5 : amber)
  }
  // Flight deck door surround, entry light, interphone handset and vent.
  g.block([14.18,4.762,0],[.067,.461,.424],0x203445)
  g.block([14.141,4.762,0],[.022,.398,.356],0x394d56)
  g.block([14.181,4.797,-.419],[.069,.286,.139],rail)
  g.rod([14.124,4.695,-.414],[14.124,4.901,-.414],.023,shadow,8)
  for(const s of sides) {
    g.block([14.197,4.321,s*.327],[.046,1.684,.029],pale)
    g.block([14.144,4.805+s*.112,-.413],[.082,.057,.058],shadow)
  }
  for(let i=0;i<5;i++) g.block([14.178,3.745+.031*i,0],[.049,.012,.372],0x203342)
  // Escape-route pictogram, fixed to the remaining liner beside the L1 opening.
  g.block([13.091,5.313,-.784],[.358,.117,.047],0x116052)
  g.block([13.025,5.312,-.751],[.009,.078,.011],cream)
  g.block([13.056,5.351,-.751],[.066,.009,.011],cream)
  g.block([13.089,5.312,-.751],[.009,.078,.011],cream)
  g.block([13.151,5.321,-.751],[.012,.065,.011],cream)
  for(const s of sides) g.block([13.151+s*.015,5.303,-.751],[.048,.012,.011],cream,.761*s)
}

function forwardHold(g:Skin) {
  g.block([8.754,1.862,1.031],[6.571,.076,.043],steel)
  g.block([8.754,1.896,1.057],[6.571,.012,.018],0xc9d0ce)
  for(let j=0;j<3;j++) {
    const x=6.302+1.436*j
    for(const s of sides) {
      g.block([x+s*.66,2.595,.858],[.032,.781,.044],steel)
      g.block([x+s*.56,2.097,.825],[.144,.048,.171],rail)
      g.block([x+s*.56,2.114,.911],[.062,.041,.022],amber)
    }
    g.block([x,2.233,.858],[1.312,.027,.041],0x8e9790)
    for(let i=0;i<10;i++) {
      g.block([x+.141+i*.029,2.717,.985],[i%3===0 ? .019 : .009,.046,.008],0x394d57)
    }
  }
  // Restrain the bag stack along the far wall. The gold guides and roller
  // cradle on the starboard side are reserved for the tracked suitcase.
  g.block([10.955,2.389,-.22],[2.08,.043,.019],0xb29163)
  for(const x of [10.119,11.375]) {
    g.rod([x,1.972,-.242],[x,2.654,-.233],.013,0x897565,5)
    g.block([x,2.389,-.2],[.073,.059,.019],rail)
  }
  for(const x of [5.969,7.416,8.846,10.14,11.132,11.917]) {
    g.block([x,1.901,.956],[.138,.086,.143],shadow)
    g.block([x,1.942,.957],[.078,.064,.084],steel)
    g.block([x,1.956,1.004],[.066,.027,.012],amber)
  }
}

/** Seated-eye detail for the crew seen through the open side of the cabin. */
export function servicePortrait(g:Skin,zone:number,tone:number) {
  const hair=zone ? 0x2c2021 : 0x212026
  const profile=(layers:number[][],tint:number)=>{
    g.patch(16,layers.length-1,tint,(u,v)=>{
      const [y,w,d,z]=layers[Math.round(v*(layers.length-1))]
      return [w*Math.sin(u*2*Math.PI),y,z+d*Math.cos(u*2*Math.PI)]
    })
  }
  g.rod([0,.441,.022],[0,.579,.054],.053,tone,11)
  profile([[.513,.024,.035,.109],[.532,.051,.067,.086],[.58,.076,.088,.073],
    [.617,.086,.101,.069],[.681,.082,.101,.067],[.708,.072,.076,.053]],tone)
  profile([[.54,.046,.063,-.002],[.647,.097,.104,.025],[.677,.102,.123,.054],
    [.734,.079,.082,.043],[.766,.006,.008,.034]],hair)
  for(const s of sides) {
    g.ball([s*.082,.599,.071],[.012,.026,.017],tone,7,4)
    g.rod([s*.017,.626,.17],[s*.046,.625,.155],.0054,0xe9d8bc,6)
    g.ball([s*.031,.626,.166],[.006,.006,.005],0x312222,7,4)
    g.rod([s*.016,.647,.171],[s*.048,.643,.154],.0038,hair,6)
    g.rod([s*.072,.669,.101],[s*.08,.617,.093],.009,hair)
    g.rod([0,.565,.157],[s*.018,.568,.149],.0026,0x754237,5)
  }
  g.rod([0,.624,.166],[0,.593,.179],.008,tone,7)
  g.ball([0,.591,.174],[.013,.009,.014],tone,8,4)
  if(zone) {
    g.ball([0,.635,-.067],[.067,.064,.06],hair,10,6)
    g.rod([-.06,.705,.123],[.017,.673,.167],.014,hair,8)
  } else {
    profile([[.677,.099,.126,.054],[.69,.107,.128,.054],[.737,.091,.109,.049],
      [.76,.061,.075,.05],[.766,.002,.002,.049]],0x007579)
    g.ball([0,.677,.171],[.096,.009,.08],0x124959,12,4)
    g.block([0,.711,.178],[.045,.013,.006],cream)
  }
}

/** All of these fittings share one material and are hidden with the cutaway. */
export function fittings(rows:number,xAt:(i:number)=>number) {
  const g=new Skin()
  galley(g)
  forwardHold(g)
  for(let i=0;i<rows;i++) {
    const x=xAt(i)
    for(const s of sides) {
      // Common floor beams, two pairs of splayed feet per three-seat bank.
      for(const xx of [x-.119,x+.116]) g.rod([xx,DECK+.291,s*.326],[xx,DECK+.291,s*1.595],.032,rail,6)
      for(const z of [.7295,1.1845]) {
        g.rod([x-.154,DECK+.026,s*z],[x+.116,DECK+.297,s*z],.032,steel,6)
        g.rod([x+.147,DECK+.026,s*z],[x-.119,DECK+.297,s*z],.029,rail,6)
      }
    }
    if(i<rows-7) continue
    const station:Point=[x,4.79,-.892]
    g.block(station,[.589,.021,.16],0xa8b4b7)
    for(let j=-1;j<=1;j++) {
      const xx=x+j*.172
      g.rod([xx,4.775,-.914],[xx,4.786,-.914],.041,rail,9,true)
      g.rod([xx,4.768,-.914],[xx,4.777,-.914],.028,0xc7cecf,8,true)
      g.rod([xx,4.767,-.914],[xx,4.771,-.914],.016,shadow,7,true)
      g.block([xx,4.779,-.839],[.071,.015,.019],cream)
    }
  }
  return g
}
