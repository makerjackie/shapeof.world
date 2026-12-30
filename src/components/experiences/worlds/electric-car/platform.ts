import * as T from 'three'
import { alloy, Bench, CURRENT, RECOVERY, clamp, energyTrace, fade, light, side, surface, tau, tracer, up, type Point } from './fabrication'
import type { CarState } from './model'
import { thermalPaint } from './thermal'
import { sectionFaces } from './section'

type Finish = ReturnType<typeof alloy>
const sides = [-1,1]

/** 4 bays by 3 rows, nine prismatic cells in each. The two outside conductors
 * return to the contactors at the rear edge of the pack. */
function battery(f: Finish) {
  const tray = new Bench(), body = new Bench(), lid = new Bench(), marker = new Bench()
  const lift = new Bench(), bridges = new Bench()
  const cell = surface(0x406283,.59,.32), shoulder = surface(0x7c8994,.68,.39)
  const bus = surface(0xd47a47,.84,.27), edge = surface(0xc6d2d8,.73,.27)
  const tint = light(RECOVERY)
  shoulder.envMapIntensity=.82
  const colorCells=thermalPaint(cell,shoulder)
  tray.box(f.structure,[0,.162,0],[2.20,.03,1.419],.013)
  tray.box(f.graphite,[0,.18,0],[2.174,.019,1.397],.008)
  for (const s of sides) {
    tray.box(f.aluminium,[0,.233,.69*s],[2.194,.135,.04],.011)
    tray.box(f.steel,[0,.231,.712*s],[2.178,.016,.006],.002)
    tray.box(f.aluminium,[s*1.08,.233,0],[.04,.135,1.344],.008)
    tray.box(f.blue,[0,.191,s*.666],[2.116,.011,.015])
    for (let i=0;i<16;i++) {
      const x = (i-7.5)*.138
      tray.box(f.steel,[x,.222,.716*s],[.051,.118,.019],.005)
      tray.drum(f.chrome,[x,.242,.728*s],.009,.007,up,6)
      lid.drum(f.chrome,[x,.315,.689*s],.009,.004,undefined,6)
      lid.drum(f.graphite,[x,.317,.689*s],.004,.001,undefined,6)
    }
    for(let i=0;i<10;i++) lid.drum(f.chrome,[s*1.078,.315,(i-4.5)*.142],.008,.004,undefined,6)
  }
  // Cooling plate channels can be seen between the modules and under the loose row.
  for(let i=0;i<34;i++) tray.box(f.blue,[0,.19,(i-16.5)*.039],[2.12,.009,.026])
  for(let j=0;j<3;j++) {
    const z = (j-1)*.432
    for(let i=0;i<4;i++) {
      const selected=i===2&&j===2
      const inside=selected?lift:body
      const x = (i-1.5)*.493-.056
      inside.box(f.black,[x,.199,z],[.483,.016,.414],.005)
      for(const sign of sides) {
        inside.box(f.aluminium,[x+.229*sign,.246,z],[.015,.089,.408],.003)
        inside.box(f.structure,[x,.248,z+.197*sign],[.472,.093,.012],.003)
        inside.box(f.aluminium,[x,.266,z+.204*sign],[.449,.013,.006])
        for(const a of sides) inside.drum(f.chrome,[x+.227*a,.294,z+.188*sign],.005,.006,undefined,6)
      }
      for(let k=0;k<9;k++) {
        const u=x+(k-4)*.049
        inside.box(cell,[u,.245,z],[.047,.083,.381],.003)
        inside.box(shoulder,[u,.287,z],[.046,.004,.366],.002)
        inside.box(f.graphite,[u,.29,z],[.019,.003,.072],.001)
        inside.box(f.steel,[u,.292,z],[.012,.001,.053])
        for(const sign of sides) {
          const positive = (k+i+j)%2===0 ? sign===1 : sign===-1
          inside.box(positive?f.red:f.insulator,[u,.29,z+.126*sign],[.033,.005,.048])
          inside.drum(edge,[u,.297,z+.126*sign],.009,.012,undefined,8)
        }
        if(k<8) inside.box(bus,[u+.0245,.296,z+.126*((k+i)%2===0?1:-1)],[.067,.006,.026],.003)
      }
      // A small flex circuit along each row samples the cell voltages.
      inside.box(f.black,[x,.295,z-.064],[.465,.009,.017])
      for(let b=0;b<9;b++) inside.box(f.steel,[x+(b-4)*.049,.3,z-.064],[.011,.001,.012])
      if(!selected) marker.box(tint,[x,.296,z+.047],[.414,.003,.005])
      if(selected) for(let k=0;k<9;k++) {
        const u=x+(k-4)*.049
        // Cell shoulders, relief valves and their stamped crosses.
        inside.box(edge,[u,.291,z],[.015,.0026,.058],.001)
        for(const a of [-.36,.36]) inside.box(f.black,[u,.293,z],[.001,.0005,.029],0,[0,a,0])
        for(const sign of sides) inside.drum(f.steel,[u,.304,z+.126*sign],.004,.002,undefined,6)
      }
      if(i<3) (j===2&&i>0 ? bridges : body).box(bus,[x+.2465,.298,z+.126*(i%2===0?1:-1)],[.118,.005,.025],.002)
    }
  }
  const inside=body
  for(const s of sides) inside.box(f.steel,[-.056,.243,.216*s],[1.97,.104,.012])
  // Connect the rows in a serpentine string. The negative lead follows the outer rail.
  inside.wire(bus,[[.878,.298,-.558],[.948,.298,-.54],[.948,.298,-.156],[.878,.298,-.126]],.007,20)
  inside.wire(bus,[[-.992,.298,-.126],[-1.032,.298,-.094],[-1.032,.298,.275],[-.992,.298,.306]],.007,20)
  inside.wire(f.signal,[[-.992,.298,-.558],[-1.04,.297,-.59],[-1.035,.286,-.65],[.992,.277,-.65],[1.001,.265,.086]],.007,32)
  inside.wire(f.signal,[[.878,.298,.306],[.958,.29,.306],[1.018,.263,.168]],.008)
  for(let i=0;i<6;i++) {
    const z=(i-2.5)*.18
    inside.box(i===3 ? f.signal : f.black,[.998,.24,z],[.104,.077,.144],.008)
    inside.box(f.insulator,[.998,.281,z],[.09,.009,.115],.003)
    for (const s of sides) inside.drum(bus,[.999,.291,z+s*.033],.012,.012,undefined,10)
  }
  lid.box(f.steel,[0,.306,0],[2.192,.014,1.404],.007)
  lid.box(f.structure,[-.053,.315,0],[1.985,.009,1.307],.004)
  for(let i=0;i<16;i++) lid.box(f.steel,[(i-7.5)*.121-.055,.322,0],[.067,.01,1.22],.005)
  for(const s of sides) {
    lid.box(f.steel,[-.055,.324,.41*s],[1.94,.013,.035],.004)
    lid.box(f.black,[-.055,.324,.593*s],[1.96,.012,.012],.003)
  }
  lid.box(f.black,[.774,.329,.236],[.194,.004,.134])
  lid.box(f.signal,[.774,.332,.263],[.168,.003,.067])
  for (let i=0;i<15;i++) lid.box(f.aluminium,[.704+i*.01,.332,.208],[.002+(i%3)*.002,.003,.022])
  const root = tray.finish('pack','fixed')
  const cover = lid.finish('lid'), modules = inside.finish('modules','fixed',[cell,shoulder]), marks = marker.finish('sense')
  const row=lift.finish('Nine-cell module','fixed',[cell,shoulder]), links=bridges.finish('Removable bus links')
  root.add(cover,modules,marks,row,links)
  // The lid has its own finishes. Let it leave the sightline continuously
  // without changing the alpha of any other alloy part.
  const coverPaint:T.Material[]=[]
  cover.traverse(o=>{
    if(o instanceof T.Mesh) {
      const m=o.material=o.material.clone()
      m.transparent=true
      coverPaint.push(m)
    }
  })
  root.userData.evPart = 'pack'
  function update(open: number, live: number, full: boolean, reversed: boolean, time: number, pull:number) {
    cover.position.set(-.04*open,.13*open+.43*open*open,-1.19*fade(open,.15,1))
    cover.rotation.x = open * -.22
    cover.visible = open < .994
    if(cover.visible) for(const m of coverPaint) m.opacity=1-fade(open,.68,.994)
    modules.visible = row.visible = full || open > .012
    links.visible=modules.visible && pull<.997
    links.position.y=.19*fade(pull,0,.27)+.42*fade(pull,.18,.94)
    links.position.z=-.64*fade(pull,.085,1)
    row.position.y=.283*fade(pull,.12,1)
    marks.visible = modules.visible && live > .04
    tint.color.setHex(reversed ? RECOVERY : CURRENT).multiplyScalar(.32+live*(.66+.18*Math.cos(time*3)))
  }
  return {root,update,colorCells}
}

/** Side-impact rails, crash beams, paired wishbones, steering rack and coil-over
 * dampers. The knuckles stay at the centres of the four rotating discs. */
function frame(f: Finish) {
  const rack = new Bench(), posts = new Bench()
  for (const sign of sides) {
    const s = sign
    rack.box(f.structure,[0,.259,s*.756],[2.17,.149,.071],.014)
    rack.box(f.steel,[0,.318,s*.759],[2.18,.025,.084],.007)
    rack.box(f.black,[0,.232,s*.792],[2.13,.02,.003])
    for(let i=0;i<13;i++) {
      const x = (i-6)*.167
      rack.drum(f.chrome,[x,.334,s*.755],.011,.009,undefined,6)
      rack.drum(f.black,[x,.268,s*.793],.016,.002,up,12)
    }
    for(const end of sides) {
      const x = end*1.45
      rack.wire(f.structure,[[end*.97,.244,s*.754],[1.06*end,.25,s*.648],[1.18*end,.283,s*.466],
        [1.33*end,.338,s*.429],[1.93*end,.335,s*.429],[end*2.18,.365,s*.432]],.046,24,8)
      rack.bar(f.steel,[end*1.1,.237,s*.632],[end*1.53,.466,s*.4],.018)
      rack.box(f.graphite,[end*1.39,.352,s*.433],[.32,.089,.112],.022)
      rack.box(f.steel,[end*2.087,.36,s*.432],[.24,.112,.108],.012)
      for(let i=0;i<5;i++) rack.box(f.structure,[end*(2+i*.035),.36,s*.432],[.014,.119,.113],.004)
      for(const a of sides) {
        for(const h of [.224,.437]) {
          const inner = [x+a*(h>.3?.12:.194),h+.03,s*.428] as Point
          const outer = [x,h,s*.728] as Point
          posts.bar(f.aluminium,inner,outer,h>.3?.018:.022)
          posts.drum(f.graphite,inner,.032,.057,side,16)
          posts.drum(f.steel,inner,.013,.068,side,8)
        }
      }
      posts.bar(f.structure,[x,.206,s*.73],[x,.51,s*.73],.033)
      posts.drum(f.steel,[x,.36,s*.734],.079,.122,up,24)
      posts.drum(f.graphite,[x,.36,s*.773],.104,.021,up,24)
      posts.bar(f.black,[x,.234,s*.697],[x,.49,s*.64],.033)
      posts.bar(f.chrome,[x,.431,s*.65],[x,.733,s*.602],.018)
      const helix: Point[] = []
      for(let i=0;i<=90;i++) {
        const u=i/90, a = u*tau*6
        helix.push([x+.058*Math.cos(a),.406+u*.267,s*(.65-u*.042)+.058*Math.sin(a)])
      }
      posts.wire(f.copper,helix,.009,90,6)
      for (const h of [.396,.68]) posts.drum(f.graphite,[x,h,s*(h<.5?.649:.607)],.076,.02,[-s*.159,0,0])
      posts.drum(f.steel,[x,.704,s*.602],.078,.035)
      posts.drum(f.graphite,[x,.727,s*.602],.049,.026)
      posts.drum(f.chrome,[x,.744,s*.602],.024,.016,undefined,6)
      posts.bar(f.structure,[x,.694,s*.572],[x+.11,.375,s*.434],.04)
      posts.bar(f.structure,[x,.694,s*.572],[x-.15,.36,s*.434],.035)
      posts.wire(f.rubber,[[x+.16,.354,s*.45],[x+.16,.45,s*.626],[x+.14,.442,s*.736]],.007)
    }
    rack.box(f.aluminium,[s*2.2,.37,0],[.084,.136,1.31],.028)
    rack.box(f.structure,[s*2.208,.371,0],[.084,.027,1.306],.012)
    rack.box(f.structure,[s*1.97,.222,0],[.088,.051,.927],.011)
    rack.box(f.black,[s*1.095,.212,0],[.063,.079,1.269],.009)
    rack.bar(f.steel,[-1.332,.293,s*.29],[-1.337,.315,s*.728],.014)
    for(let i=0;i<8;i++) rack.drum(f.rubber,[-1.335,.298,s*(.315+i*.012)],.023,.008,up,12)
  }
  rack.drum(f.structure,[-1.332,.293,0],.035,.64,up)
  rack.drum(f.graphite,[-1.292,.318,.194],.054,.26,up)
  rack.bar(f.steel,[-1.326,.293,.363],[-.963,.739,.373],.017)
  const root=rack.finish('chassis','fixed')
  root.add(posts.finish('suspension','fixed'))
  root.userData.evPart = 'platform'
  return root
}

function nose(f: Finish) {
  const a = new Bench()
  const housing = surface(0xd2d5d3,.71,.37)
  // Two axial fans behind a crossflow radiator, between the crash rails.
  a.box(f.black,[-2.042,.45,0],[.07,.407,.824],.022)
  for(let i=0;i<47;i++) {
    const z=(i-23)*.0167
    a.box(f.structure,[-2.082,.45,z],[.006,.348,.007])
    a.box(f.structure,[-2.004,.45,z],[.006,.348,.007])
  }
  for(let j=0;j<6;j++) a.box(f.steel,[-2.087,.302+j*.058,0],[.01,.007,.78])
  const fans:T.Group[]=[]
  for(const s of sides) {
    const fan = new Bench()
    a.box(f.aluminium,[-2.043,.452,s*.399],[.083,.398,.025],.009)
    a.ring(f.graphite,[-1.978,.45,s*.194],.174,.014,[0,Math.PI/2,0])
    for(let i=0;i<9;i++) {
      const angle=i*tau/9
      fan.box(f.structure,[0,.096*Math.cos(angle),.096*Math.sin(angle)],[.017,.143,.045],.008,[angle,.36,.04])
    }
    fan.drum(f.black,[0,0,0],.05,.062,side,28)
    fan.drum(f.steel,[.031,0,0],.019,.008,side,8)
    const b = fan.finish('fan','fixed')
    b.position.set(-1.977,.45,s*.194)
    fans.push(b)
  }
  // The DC/DC converter and the on-board AC charger sit under the cowl.
  a.box(f.structure,[-1.49,.376,0],[.581,.101,.696],.023)
  a.box(housing,[-1.422,.506,-.102],[.412,.186,.436],.017)
  a.box(f.blue,[-1.422,.585,-.102],[.418,.009,.444],.004)
  a.box(f.aluminium,[-1.422,.607,-.102],[.429,.036,.458],.012)
  for(let i=0;i<18;i++) a.box(f.steel,[-1.422,.635,-.102+(i-8.5)*.021],[.371,.021,.009],.004)
  for (const s of sides) for(let j=0;j<4;j++)
    a.drum(f.chrome,[-1.422+s*.199,.629,-.102+(j-1.5)*.132],.008,.009,undefined,6)
  a.box(f.rubber,[-1.438,.492,.256],[.326,.161,.168],.009)
  a.box(f.black,[-1.438,.576,.256],[.34,.025,.182],.004)
  for(const s of sides) {
    a.drum(s<0?f.red:f.aluminium,[-1.438+s*.129,.596,.285],.018,.022)
    // The low-voltage leads descend into a sealed terminal block.
    const postX=-1.39+s*.17
    a.wire(f.rubber,[[-1.438+s*.129,.597,.285],[-1.438+s*.153,.582,.333],[postX,.494,.361],[postX,.424,.347]],.009,21,9)
    a.box(f.graphite,[postX,.414,.347],[.069,.056,.058],.007)
    a.drum(f.rubber,[postX,.443,.347],.016,.025,undefined,14)
    // A disconnect, a strain relief and two moulded plugs at the pack wall.
    a.box(f.structure,[-1.098,.239,s*.086],[.04,.091,.079],.009)
    a.drum(f.graphite,[-1.124,.249,s*.086],.031,.053,side,10)
    a.drum(f.signal,[-1.157,.249,s*.086],.026,.032,side,14)
    for(let i=0;i<4;i++) a.drum(f.rubber,[-1.134-i*.006,.249,s*.086],.028,.0025,side,16)
    a.wire(f.signal,[[-1.147,.249,s*.086],[-1.19,.257,s*.086],[-1.191,.324,s*.086],[-1.177,.502,s*.086],[-1.227,.538,s*.086]],.016,28,10)
    a.drum(f.black,[-1.222,.536,s*.086],.026,.052,side,10)
  }
  a.drum(housing,[-1.759,.45,-.178],.108,.22,up,32)
  for(let i=0;i<6;i++) a.drum(f.graphite,[-1.759,.45,-.267+i*.036],.112,.008,up,24)
  a.drum(f.graphite,[-1.759,.45,-.043],.089,.056,up)
  a.wire(f.signal,[[-1.619,.512,-.216],[-1.702,.565,-.134],[-1.767,.489,-.038]],.013)
  a.box(surface(0xbfc1bf,.07,.61),[-1.769,.463,.218],[.195,.198,.216],.046,undefined,2)
  a.box(f.blue,[-1.769,.475,.218],[.2,.017,.222],.008)
  a.drum(f.insulator,[-1.77,.58,.218],.055,.04,undefined,28)
  a.drum(f.signal,[-1.77,.6,.218],.029,.003)
  a.wire(f.rubber,[[-1.77,.415,.284],[-1.841,.423,.39],[-1.992,.447,.383]],.017)
  const root = a.finish('front','fixed')
  root.userData.evPart = 'cooling'
  root.add(...fans)
  return {root,fans}
}

export function createPlatform() {
  const f=alloy(), root=new T.Group(), pack=battery(f), rails=frame(f), front=nose(f)
  const section=sectionFaces()
  root.add(section.root)
  const high = new Bench(), cooling=new Bench()
  const power:ReturnType<typeof tracer>[]=[], hoses:ReturnType<typeof tracer>[]=[]
  for (let i=0;i<2;i++) {
    const z=.097+i*.048
    const dc:Point[]=[[1.019,.277,z],[1.052,.35,z],[1.047,.427,z],[1.065,.46,z],[1.108,.465,z]]
    high.wire(f.signal,dc,.016,18,12)
    high.drum(f.black,[1.029,.334,z],.022,.021,undefined,12)
    high.drum(f.black,[1.089,.465,z],.021,.012,side,10)
    power.push(tracer(dc,.021,CURRENT,1.7))
    // Opposite sides of the tray carry supply and return. The front tee
    // also sends coolant into the cold plate under the 108 cells.
    const sign=i?1:-1,zz=sign*.66
    const pipe:Point[]=[
      [-2.008,.577,sign*.394],[-1.934,.578,sign*.459],[-1.745,.493,sign*.504],
      [-1.371,.448,sign*.507],[-1.166,.408,sign*.541],[-1.012,.357,zz],
      [-.814,.354,zz],[.82,.354,zz],[1.018,.355,sign*.648],[1.124,.365,sign*.517],
      [1.147,.413,sign*.372],[1.15,.436,sign*.268],[1.171,.436,sign*.122],
    ]
    const plate:Point[]=[
      [-1.052,.196,sign*.626],[-1.113,.239,sign*.598],[-1.152,.31,sign*.558],
      [-1.168,.408,sign*.541],
    ]
    const jacket:Point[]=[
      [1.503,.433,sign*.094],[1.566,.437,sign*.118],[1.608,.432,sign*.098],[1.654,.423,sign*.067],
    ]
    const hose=i?f.structure:f.insulator
    cooling.wire(hose,pipe,.0155,94,9)
    cooling.wire(hose,plate,.013,24,9)
    cooling.wire(hose,jacket,.011,18,8)
    cooling.drum(f.graphite,[-1.068,.204,sign*.62],.021,.049,side,12)
    cooling.drum(f.structure,[-1.17,.414,sign*.54],.024,.047,side,12)
    cooling.drum(f.black,[1.143,.436,sign*.22],.024,.045,up,14)
    for(const x of [-.79,-.23,.31,.84]) cooling.drum(f.steel,[x,.354,zz],.019,.022,side,12)
    hoses.push(tracer(i?[...pipe].reverse():pipe,.0175,i?CURRENT:RECOVERY,11))
    hoses.push(tracer(i?plate:[...plate].reverse(),.015,i?CURRENT:RECOVERY,3))
  }
  // Widen the moving marks over the real hoses, clear of both suspension
  // towers. They show the direction of flow, not the speed of the liquid.
  const waterPath=(side:number):Point[]=>[
    [-2.026,.645,side*.393],[-1.917,.637,side*.483],[-1.704,.591,side*.515],
    [-1.351,.524,side*.513],[-1.15,.463,side*.567],[-.993,.416,side*.653],
    [-.764,.41,side*.656],[.76,.41,side*.656],[1.01,.415,side*.646],
    [1.136,.447,side*.51],[1.162,.558,side*.331],[1.271,.586,side*.172],
    [1.45,.595,side*.139],[1.62,.568,side*.106],[1.704,.497,side*.067],
  ]
  const supply=energyTrace(waterPath(-1),.064,9)
  const returnLine=energyTrace(waterPath(1).reverse(),.064,9)
  root.add(supply.mesh,returnLine.mesh)

  const lines=high.finish('dc','fixed'), circuit=cooling.finish('cooling','fixed')
  lines.userData.evPart='inverter'
  circuit.userData.evPart='cooling'
  root.add(rails,pack.root,front.root,lines,circuit,...power.map(t=>t.mesh),...hoses.map(t=>t.mesh))
  // Float the direction marks clear of the pack and shock towers.
  const paths:Point[][]=[
    [[-.87,.383,.21],[.64,.383,.21],[.956,.433,.221],[1.15,.596,.126],[1.32,.591,.112]],
    [[1.326,.591,.119],[1.48,.582,.166],[1.643,.538,.12],[1.72,.513,.018]],
    [[1.684,.499,-.081],[1.675,.497,-.161],[1.48,.494,-.247],[1.45,.466,-.404],[1.45,.43,-.728]],
    [[1.647,.491,.119],[1.531,.467,.2],[1.45,.437,.39],[1.45,.43,.728]],
  ]
  // At the fork, move shorter marks onto the separate half-shafts so
  // three large arrowheads cannot coincide over the differential.
  const flux = paths.map((path,i)=>energyTrace(path,[.068,.034,.043,.043][i],[5,1,2,2][i]))
  // The descent is observed through the opposite side. Keep the long
  // segment over the exposed cells instead of under the remaining carpet.
  const nearBus=energyTrace(paths[0].map(([x,y,z]):Point=>[x,y,x<1.1?-z:z]),.068,5)
  nearBus.mesh.name='Recovery to cells'
  root.add(...flux.map(t=>t.mesh),nearBus.mesh)
  let phase=0,fan=0,water=0
  function update(s:CarState,dt:number,time:number,open:number,energy:number,thermal:number,showCells:boolean,pull:number,map=0,recovery?:number) {
    const descent=recovery!==undefined
    const reversed=s.dcKW<0 || s.charging
    const live=clamp(Math.sqrt(Math.abs(s.dcKW)/100))
    pack.colorCells(s.packC,map)
    pack.update(open,recovery??clamp(live+energy*.25+(s.charging? .5:0)),showCells,reversed,time,pull)
    // Below the auxiliary load the pack receives no net recovered energy.
    const on=live>.015 && (!reversed||s.power<-.05)
    if(!descent&&on)phase+=dt*(.82+1.28*live)*(reversed?-1:1)
    // No history from a previous playback survives a seek. The travelling
    // ticks show direction, their intensity follows accepted power.
    const offset=descent?-1.36*s.elapsed:phase
    const signal=recovery??(on?energy:0)
    const color=reversed?RECOVERY:CURRENT
    for(const t of power)t.set(offset,recovery??(on?.35+.5*live:0),color)
    for(const [i,t] of flux.entries())t.set(offset,descent&&i===0?0:signal,reversed)
    nearBus.set(offset,recovery??0,true)
    water+=dt*(.75+2.8*s.cooling)
    const flow=thermal*clamp(s.cooling*12)
    for(const t of hoses)t.set(water,flow*.49)
    supply.set(water,flow,false,RECOVERY,thermal*.86)
    returnLine.set(water,flow,false,CURRENT,thermal*.86)
    if(!descent)fan+=dt*(s.cooling*24+s.speed*.21)
    for(const f of front.fans)f.rotation.x=descent?s.distance*.21:fan
    return offset
  }
  return {root,pack:pack.root,rails,front:front.root,section,update}
}
