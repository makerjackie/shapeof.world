import { atHome, floorY, hub, lightPole, port, tvLeads, ROOF, CH, type P, type Router, type System, type Frame } from './plan'
import { bound, lerp, phones, routerAt, zoneOf } from './model'

export const ink={
  fresh:'#36c9ff',hot:'#ff7c52',waste:'#94c4a8',vent:'#afdcde',rain:'#34dbbd',
  power:'#ffb547',data:'#b59aff',reply:'#88dffc',wireless:'#cfadff',fire:'#ff715b',alarm:'#ffb2a9',air:'#9fe1da',
} as const
export type Kind = keyof typeof ink
export const channels:Record<Kind,System>={fresh:'water',hot:'water',waste:'water',vent:'water',rain:'rain',power:'power',fire:'air',alarm:'air',data:'data',reply:'data',wireless:'data',air:'air'}
export type Reach='room'|'shaft'|'street'|'below'|'roof'
export type Connection={from:string;to:string;kind:Kind;reach:Reach;points:P[];radius:number;length:number;lengths:number[]}
export const keyOf=(a:string,b:string)=>a+'-'+b
export function length(a:P,b:P){return Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2])}
export function mix(a:P,b:P,t:number):P{return [lerp(a[0],b[0],t),lerp(a[1],b[1],t),lerp(a[2],b[2],t)]}

export function link(from:string,to:string,kind:Kind,reach:Reach,points:P[],radius:number):Connection{
  let d=0
  const lengths=points.map((p,i)=>{if(i) d+=length(points[i-1],p);return d})
  return {from,to,kind,reach,points,radius,length:d,lengths}
}
export function sample(line:Connection,t:number):P{
  const d=line.length*bound(t)
  const i=Math.max(1,line.lengths.findIndex(n=>n>=d-1e-8))
  return mix(line.points[i-1],line.points[i],bound((d-line.lengths[i-1])/Math.max(1e-8,line.lengths[i]-line.lengths[i-1])))
}

export type Layout=ReturnType<typeof layout>
export function layout(floor=12,router:Router='living',phone='living',zoning=true,probe?:P) {
  const y=floorY(floor), zone=zoning?zoneOf(floor):0
  const h=(x:number,dy:number,z:number):P=>[x,y+dy,z]
  const p: Record<string,P>={...hub}
  for(const [name,local] of Object.entries(port)) p[name]=atHome(local,floor)
  const rx=2.06+zone*.09
  Object.assign(p,{
    router:atHome(routerAt[router],floor),phone:atHome(probe??phones[phone]??phones.living,floor),
    inlet:hub.water, waterMain:[-13.4,-1.65,-17], waterBase:[rx,-1.77,-5.08],water:h(rx,1.14,-5.08),
    valve:h(2.12,1.13,-4.625), mixer:h(5.785,1.03,-1.87),shower:h(5.65,2.016,-1.87),drain:h(5.43,-.013,-1.91),hotTee:h(3.696,2.69,-4.18),
    coldTee:h(2.26,2.63,-4.2),bathTap:h(5.26,.665,-3.34),
    trap:h(5.43,-.3124,-2.24), branch:h(5.69,-.345,-3.84),stackFoot:[5.69,-2.04,-4.24],
    kitchenFoot:[-5.78,-1.94,-4.22],rainVent:[5.53,ROOF+1,-4.23],
    cleanout:[19.22,-2.61,-14.2],balconyStack:h(2.28,-.39,5.7),balconyFoot:[2.28,-1.94,5.7],
    meterPower:h(1.5,1.5,-4.77),bus:[1.48,-2.18,-5.02],outletJunction:h(1.62,2.76,-4.27),
    outletRun:h(-2.105,-.037,3.42), acRun:h(-2.145,-.037,3.53),dataRun:h(-2.217,-.037,3.91),
    kettle:h(-5.425,.98,-1.66),fridge:h(-3.069,.46,-4.237),split:h(1.63,2.78,-4.36),
    fiberBase:[-1.34,-2.12,-5.04],ont:h(-1.42,1.18,-4.24),switch:h(-1.2,1.09,-4.24),
    patch:h(-1.17,2.77,-4.28),bedPort:h(2.65,.32,3.9),roomPort:h(-2.2,.32,2.82),livingPort:h(-2.075,.33,2.774),
    security:[-8.38,-3.86,-20],comms:[-1.1,-2.17,-5.06],
    entryBus:h(-1.13,2.61,-5.04),alarm:h(.48,2.57,-3.18),alarmBus:h(-1.55,2.882,-5.22),alarmPanel:[-1.26,1.62,-9.94],sprinkler:[-17.4,-2.37,-7.55],
    landing:h(1.05,1.09,-6.31), outdoor:h(2.83,.67,4.93),hood:h(-4.17,1.7,-4.02),
    flue:h(-5.31,2.5,-4.21),roofVent:[-5.31,ROOF+.85,-4.21],
    blower:[-29,-2.47,-8.07], fan:[-17,-2.4,-8.07], louvre:[-22.55,1.55,-11.1],
    roofFoot:[15.91,-1.66,-4.11],grate:[12.65,-.93,21.46],rainGarden:[12.65,-1.6,21.46],
    stormMain:[30.5,-1.88,22],road:[-21,.04,33],gully:[-21,-.03,31.2],ramp:[-39,.05,44.34],
    trench:[-39,-5.24,6.83],pumpOutlet:[-35,.23,9.6],break:[-33,-1.58,15.44],
  })
  const lines:Connection[]=[], byId:Record<string,Connection>={}
  function wire(a:string,b:string,k:Kind,area:Reach,radius:number,...turns:P[]){
    const l=link(a,b,k,area,[p[a],...turns,p[b]],radius)
    lines.push(l)
    byId[keyOf(a,b)]=l
  }
  function indoor(a:string,b:string,k:Kind,r:number,...turns:P[]){
    wire(a,b,k,'room',r,...turns.map(t=>atHome(t,floor)))
  }
  // Parallel pressure zones. Only the selected floor's take-off is open.
  wire('inlet','waterMain','fresh','street',.104)
  if(zone){
    wire('waterMain','supplyTank','fresh','below',.083,[-9.51,-1.65,-17],[-9.51,-1.65,-16.36],[-9.51,-4.496,-16.36])
    wire('supplyTank','pump','fresh','below',.083,[-10.974,-4.496,-15.2],[-10.974,-4.496,-16.61],[-13.4,-4.496,-16.61],[-13.4,-4.496,-16])
    wire('pump','pumpHeader','fresh','below',.08,[-13.4,-4.496,-15.76])
    wire('vessel','pumpHeader','fresh','below',.053,[-16.45,-4.46,-14.89],[-14.97,-4.46,-14.89],[-14.97,-4.496,-15.39])
    wire('pumpHeader','waterBase','fresh','below',.058,[-11.414,-4.496,-15.39],[-11.414,-1.77,-15.39],[-11.414,-1.77,-16],[.52,-1.77,-16],[.52,-1.77,-6.45],[rx,-1.77,-6.45])
  } else wire('waterMain','waterBase','fresh','below',.058,[.52,-1.65,-17],[.52,-1.77,-6.45],[rx,-1.77,-6.45])
  wire('waterBase','water','fresh','shaft',.048)
  indoor('water','meter','fresh',.025,[rx,1.13,-4.99],[2.12,1.13,-4.99])
  indoor('meter','valve','fresh',.016)
  indoor('valve','coldTee','fresh',.015,[2.12,1.13,-4.28],[2.12,2.63,-4.28],[2.12,2.63,-4.2])
  indoor('coldTee','heater','fresh',.014,[3.224,2.63,-4.2],[3.224,2.63,-4.417],
    [3.224,1.796,-4.417],[3.224,1.796,-4.19],[3.224,1.954,-4.19])
  indoor('heater','hotTee','hot',.013,[3.696,2.18,-4.19],[3.696,1.796,-4.19],
    [3.696,1.796,-4.417],[3.696,2.69,-4.417])
  indoor('hotTee','mixer','hot',.013,[3.696,2.69,-4.058],[5.881,2.69,-4.058],[5.881,2.69,-1.974],[5.881,1.03,-1.974],[5.785,1.03,-1.974])
  indoor('coldTee','mixer','fresh',.013,[5.21,2.63,-4.2],[5.21,2.63,-4.02],[5.881,2.63,-4.02],[5.881,2.63,-1.766],[5.881,1.03,-1.766],[5.785,1.03,-1.766])
  indoor('mixer','shower','hot',.013,[5.881,1.03,-1.87],[5.881,2.182,-1.87],[5.65,2.182,-1.87])
  indoor('mixer','bathTap','hot',.013,[5.75,1.12,-3.34])
  indoor('bathTap','tub','hot',.009,[5.26,.585,-3.34])
  indoor('coldTee','sink','fresh',.013,[-4.65,2.63,-4.2],[-4.65,2.63,-3.918],[-5.65,2.63,-3.918],[-5.65,2.63,-2.57],[-5.65,.6,-2.57],[-5.44,.6,-2.57])
  indoor('hotTee','sink','hot',.012,[-4.72,2.69,-4.18],[-4.72,2.69,-3.947],[-5.72,2.69,-3.947],[-5.72,2.69,-2.63],[-5.72,.65,-2.63],[-5.44,.65,-2.63])
  indoor('coldTee','toilet','fresh',.012,[4.14,2.63,-4.2],[4.14,.37,-4.2])
  indoor('coldTee','basin','fresh',.012,[2.65,2.63,-4.2],[2.65,2.63,-2.21],[2.65,.54,-2.21],[3.05,.54,-2.21])
  indoor('coldTee','washer','fresh',.012,[2.51,2.63,-4.2],[2.51,2.63,4.39],[2.51,.56,4.39],[2.51,.56,5.25])
  // A shower stream is transient. Its line is used by the guide, not rendered as pipework.
  indoor('shower','drain','fresh',0,[5.49,1.92,-1.87],[5.45,.02,-1.89])
  indoor('drain','trap','waste',.031,[5.43,-.364,-1.91],[5.43,-.405,-1.927],[5.43,-.422,-1.968],
    [5.43,-.422,-2.059],[5.43,-.405,-2.100],[5.43,-.364,-2.117],[5.43,-.3265,-2.1325],[5.43,-.311,-2.17])
  indoor('trap','branch','waste',.031,[5.43,-.317,-2.47],[5.69,-.323,-2.73])
  indoor('branch','stack','waste',.057)
  indoor('tub','plug','waste',0)
  indoor('plug','branch','waste',.036,[5.46,-.31,-3.81])
  indoor('toilet','branch','waste',.056,[4.14,-.285,-3.95],[4.14,-.285,-3.84])
  indoor('basin','branch','waste',.029,[3.05,.43,-2.21],[2.79,.42,-2.21],[2.79,-.24,-2.21],[2.79,-.26,-3.84])
  indoor('sink','kitchenStack','waste',.032,[-5.44,.35,-2.57],[-5.64,.35,-2.57],[-5.64,-.26,-2.57],[-5.78,-.26,-2.57])
  indoor('washer','balconyStack','waste',.033,[2.28,.55,5.25],[2.28,-.36,5.25])
  wire('stack','stackFoot','waste','shaft',.066)
  wire('kitchenStack','kitchenFoot','waste','shaft',.052)
  wire('balconyStack','balconyFoot','waste','shaft',.052)
  wire('stack','vent','vent','shaft',.042,[5.69,y+.08,-4.24])
  wire('vent','rainVent','vent','shaft',.043)
  // The two foul branches skirt the stair and lift cores. They descend through
  // the open B1 gallery to the collector, then drop below the east ramp slab.
  wire('stackFoot','cleanout','waste','below',.088,[.045,-2.157,-4.24],[.045,-2.343,-14.2])
  wire('kitchenFoot','cleanout','waste','below',.076,[-6.65,-1.972,-4.22],[-6.65,-2.176,-14.72],[18.7,-2.589,-14.72])
  wire('balconyFoot','cleanout','waste','below',.065,[19.22,-2.29,5.7])
  wire('cleanout','sewer','waste','street',.115,[48.8,-2.9,-14.2],[49.1,-4.03,-14.2])
  // Utility transformer, main switchboard, metering and home runs. The EV has a separate feeder.
  wire('grid','transformer','power','street',.09,[-25,-1.8,-25],[-25,-1.8,-22])
  wire('transformer','panel','power','below',.083)
  // The generator joins at the changeover. The lighting battery is a
  // separate branch downstream, with no connection back to the pump.
  wire('panel','transfer','power','below',.032,[-20,-2.41,-22],[-20,-2.41,-24.56],[-24.12,-2.41,-24.56],[-24.12,-2.41,-30.16])
  wire('genset','transfer','power','below',.031,[-23.61,-4.28,-28],[-23.61,-4.28,-30.16],[-23.61,-3.84,-30.16])
  wire('transfer','emergencyBus','power','below',.023)
  wire('cells','emergencyBus','power','below',.023)
  wire('emergencyBus','safeLight','power','below',.016,[-25.12,-1.783,-30.16],[-23.61,-1.783,-30.16],[-23.61,-1.783,-6.004],[-23.28,-1.783,-6.004])
  wire('transfer','sumpPower','power','below',.022,[-24.42,-3.68,-30.16],[-24.42,-2.466,-30.16],[-24.42,-2.466,-26.76],[-36.18,-2.466,-26.76],[-36.18,-2.466,10.404],[-35.741,-2.466,10.404])
  wire('panel','ev','power','below',.045,[-20,-2.096,-22],[-20,-2.096,4.8],[-13,-2.096,4.8])
  // One typical garden luminaire, on a circuit separate from the battery lights.
  const [lx,,lz]=lightPole
  wire('panel','light','power','below',.014,[-20,-2.68,-22],[-14,-2.68,-22],[-14,-2.68,-18.41],[lx,-2.68,-18.41],[lx,-2.68,lz],[lx,4.16,lz],[lx,4.16,p.light[2]])
  // The selected zone motor is on the ordinary LV board, upstream of the flat's meter.
  wire('panel','pumpMotor','power','below',.022,[-20,-2.284,-22],[-19.64,-2.284,-22],[-19.64,-2.284,-16.9],[-13.146,-2.284,-16.9],[-13.146,-2.284,-15.941])
  wire('panel','bus','power','below',.06,[-20,-2.18,-22],[.93,-2.067,-22],[.93,-2.067,-5.78],[1.48,-2.18,-5.78])
  wire('bus','wiring','power','shaft',.052)
  indoor('wiring','meterPower','power',.021,[1.5,1.5,-5.02])
  indoor('meterPower','main','power',.019,[1.58,1.65,-4.77])
  indoor('main','split','power',.015,[1.63,1.65,-4.36])
  indoor('split','lamp','power',.012,[.13,2.78,-4.36],[.13,2.78,1.7])
  indoor('main','outletJunction','power',.012,[1.62,1.65,-4.27])
  indoor('outletJunction','outletRun','power',.012,[2.48,2.76,-4.27],[2.48,-.037,-4.27],[2.48,-.037,3.42])
  indoor('outletRun','socket','power',.012,[-2.105,-.037,2.68])
  indoor('socket','tv','power',.004,...tvLeads.power)
  indoor('main','acRun','power',.013,[1.68,1.65,-4.23],[1.68,2.82,-4.23],[2.52,2.82,-4.23],[2.52,-.037,-4.23],[2.52,-.037,3.53])
  indoor('acRun','ac','power',.013,[-2.145,-.037,.9],[-2.145,2.42,.9])
  indoor('split','hob','power',.013,[-4.17,2.78,-4.36],[-4.17,.91,-4.36])
  indoor('split','kettle','power',.011,[-4.954,2.78,-4.36],[-4.954,2.78,-4.429],[-5.77,2.78,-4.429],[-5.77,2.78,-1.66],[-5.77,.98,-1.66])
  indoor('split','fridge','power',.011,[-3.069,2.78,-4.36],[-3.069,.46,-4.36])
  indoor('split','heater','power',.013,[3.46,2.78,-4.36],[3.46,2.07,-4.36])
  indoor('split','dryer','power',.012,[2.604,2.78,-4.36],[2.604,2.78,port.dryer[2]],[2.604,port.dryer[1],port.dryer[2]])
  indoor('split','washer','power',.012,[2.55,2.78,-4.36],[2.55,2.78,4.47],[2.55,.56,4.47],[2.55,.56,5.25])
  indoor('outletJunction','media','power',.009,[1.62,2.76,-4.31],[-1.32,2.76,-4.31])
  // Passive fibre to the optical terminal. Distinct WAN and switched LAN routes.
  wire('isp','optical','data','street',.046,[-9,-1.55,-30],[-9,-1.55,-20])
  wire('optical','fiberBase','data','below',.035,[-9,-2.12,-19.43],[-.866,-2.12,-19.43],[-.866,-2.12,-6.22],[-1.34,-2.12,-6.22])
  wire('fiberBase','fibre','data','shaft',.028)
  indoor('fibre','media','data',.01,[-1.34,1.15,-5.04])
  indoor('media','ont','data',.007,[-1.42,1.15,-4.37])
  const [x,dy,z]=routerAt[router]
  // A separate mains drop feeds the router at its selected position.
  const cable:P[]=[[1.682,2.838,-4.313]]
  if(router==='entry')cable.push([-1.58,2.838,-4.313],[-1.58,dy,-4.313])
  else if(router==='study')cable.push([-4.89,2.838,-4.313],[-4.89,2.838,z+.13],[-5.732,2.838,z+.13],[-5.732,dy,z+.13])
  else cable.push([-2.157,2.838,-4.313],[-2.157,2.838,z],[-2.157,dy,z])
  indoor('outletJunction','router','power',.009,...cable)
  const run:P[]=[[-1.42,2.72,-4.24],[-2.015,2.72,-4.24],[-2.015,2.72,z],[-2.015,dy,z]]
  if(router==='study') run.splice(2,2,[x,2.72,-4.24],[x,2.72,z])
  if(router==='entry') run.splice(0,4,[-1.33,1.18,-4.24])
  indoor('ont','router','data',.009,...run)
  indoor('router','switch','data',.009,...run.slice().reverse().map(([a,b,c]):P=>[a+.034,b,c+.018]))
  indoor('router','phone','wireless',0)
  indoor('switch','patch','data',.011,[-1.17,1.09,-4.28])
  indoor('patch','desk','data',.009,[-4.65,2.77,-4.28],[-4.65,2.77,-1.15])
  indoor('patch','dataRun','data',.009,[-2.217,2.77,-4.28],[-2.217,-.037,-4.28])
  indoor('dataRun','bedPort','data',.009,[2.616,-.037,3.9],[2.616,.32,3.9])
  indoor('dataRun','livingPort','data',.009,[-2.186,-.037,3.91],[-2.186,-.037,2.774],[-2.186,.048,2.774],[-2.109,.048,2.774],[-2.109,.33,2.774])
  indoor('dataRun','roomPort','data',.009,[-2.166,-.037,3.91],[-2.166,-.037,2.82],[-2.166,.32,2.82])
  indoor('livingPort','tv','data',.0034,...tvLeads.data)
  // The building intercom and parking messages remain on the community network.
  wire('bell','security','data','below',.023,[0,-1.919,-10.91],[0,-1.919,-11.36],[-8.38,-1.919,-11.36],[-8.38,-1.919,-20])
  wire('security','comms','data','below',.022,[-8.34,-2.482,-18.97],[-1.1,-2.482,-18.97],[-1.1,-2.482,-6.46])
  wire('comms','entryBus','data','shaft',.021)
  indoor('entryBus','intercom','data',.008,[.82,2.61,-5.04],[.82,2.61,-4.36])
  wire('security','access','data','below',.019,[-8.28,-1.921,-18.72],[.057,-1.921,-18.72],[.057,-1.921,-10.866],[.057,1.809,-10.866])
  wire('camera','security','data','street',.026,[-36,-1.894,43],[-36,-1.894,-19.506],[-8.54,-1.894,-19.506])
  wire('security','gate','data','street',.023,[-8.465,-1.828,-19.036],[-35.78,-1.828,-19.036],[-35.78,-1.828,43],[-39,-1.828,43])
  wire('security','pa','data','street',.022,[-8.41,-1.824,-18.908],[-15,-1.824,-18.908],[-15,-1.824,17])
  // Storm and foul drains never share a vertex.
  wire('roofDrain','roofFoot','rain','shaft',.076)
  wire('roofFoot','stormMain','rain','below',.108,[15.91,-1.8,22])
  wire('garden','grate','rain','street',.038,[9,-.85,21],[12.65,-.915,21])
  wire('grate','rainGarden','rain','below',.086)
  wire('rainGarden','stormMain','rain','below',.1,[12.65,-1.62,22])
  wire('road','gully','rain','street',0)
  wire('gully','stormMain','rain','street',.105,[-21,-1.35,31.2],[30.5,-1.8,31.2])
  wire('ramp','trench','rain','street',0,[-39,-.29,40.4],[-39,-4.91,9.4])
  wire('trench','sump','rain','below',.115,[-35,-5.53,6.83])
  wire('sump','pumpOutlet','rain','below',.06,[-35.65,-5.9,9.6],[-35.65,.23,9.6])
  wire('pumpOutlet','break','rain','street',.072,[-33,.207,9.6],[-33,-1.45,9.6])
  wire('break','stormMain','rain','below',.12,[-33,-1.6,22])
  wire('stormMain','outfall','rain','street',.135)
  indoor('hob','hood','air',0)
  indoor('hood','flue','air',.085,[-4.17,2.5,-4.02],[-5.31,2.5,-4.02])
  wire('flue','roofVent','air','shaft',.16)
  indoor('ac','outdoor','air',.028,[-2.105,2.55,.9],[-2.105,2.55,4.264],[2.83,2.55,4.264],[2.83,.67,4.264])
  wire('fan','blower','air','below',.16)
  wire('blower','louvre','air','below',.15,[-29,-2.47,-11.1],[-22.55,-2.47,-11.1])
  wire('fire','sprinkler','fire','below',.065,[-13,-2.03,-24.8],[-17.4,-2.03,-24.8],[-17.4,-2.03,-7.55])
  // A dedicated detector loop. No shared node with the home network or the sprinkler pipe.
  indoor('alarm','alarmBus','alarm',.009,[.48,2.882,-3.18],[.48,2.882,-5.22])
  wire('alarmBus','alarmPanel','alarm','shaft',.018,[-1.55,3.018,-5.22],[-1.26,3.018,-5.22],[-1.26,3.018,-9.94])
  return {lines,byId,p,zone}
}
export function visibleLink(v:Frame,line:Connection){
  if(!(v.mask & CH[channels[line.kind]])) return false
  if(v.place==='flat') return line.reach==='room'
  if(v.place==='garage'||v.place==='drive') return line.reach==='below'||line.reach==='street'
  if(v.place==='sample') return false
  if(v.place==='tower')return line.reach==='room'||line.reach==='shaft'||line.reach==='roof'
  if(v.place==='core') return line.reach==='room'||line.reach==='shaft'
  return true
}
