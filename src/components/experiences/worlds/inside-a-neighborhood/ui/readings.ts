import { evening, liftMotion, type Journey } from '../journey'
import { area, areaMode, areaNames } from '../footprint'
import { carPose } from '../campus/drive'
import { strollAt, underfoot } from '../campus/gardenLoop'
import { loadFor } from '../routes'
import { RIDES } from './schedule'
import { bayDepth, circuit, cooling, loadRatio, rainRate, STORM_SECONDS, streetDepth, SUMP_L, waterWeight, watts, wireComparison, type Circuit, type Network } from '../model'
import { B1, floorY, type Appliance } from '../plan'
import { length } from '../links'
import { has } from '../tour'
import { entry } from './objects'
import { pct, litres, rate, kw, seconds, tracks, type UI, type Row, type Words } from './common'

export const networkMessage=({t}:Words,r:Network['reason'])=>({
  ok:t('视频可播放','Video ready'),power:t('路由器没电','Router off'),radio:t('无线已关','Radio off'),
  weak:t('无线太弱','Weak Wi-Fi'),ont:t('光猫没电','ONT off'),fiber:t('外网中断','No internet'),
})[r]
export function sealText(j:Journey,{t}:Words){
  return j.d.seal<=0?t('水封失效','Open trap'):j.d.seal<50/55?t('水封偏浅','Shallow seal'):j.d.pond>.1?t('地面积水','Water pooling'):t('水封完整','Sealed')
}
export function pullName(j:Journey,l:Words){
  const {t}=l
  if(j.scaleTool==='explode') return t('整户分解','Spread apart')
  if(j.scaleTool==='roof')return t('吊顶','Ceiling')
  const x=j.peel
  return x<.18?t('家具','Furniture'):x<.36?t('地板','Finish'):x<.52?t('找平层','Screed'):x<.68?t('吊顶','Ceiling'):
    x<.84?t('隔墙','Partitions'):x<.99?t('管线','Services'):t('结构','Structure')
}
export function meterText(j:Journey,l:Words){
  const {t}=l
  return {height:'2.60 m',wall:'300 mm',floor:'180 mm',area:area(areaMode(j.detail)).toFixed(2)+' m²',ruler:j.ruler.length<2?
    t('点选两端','Pick two points'):length(j.ruler[0],j.ruler[1]).toFixed(3)+' m'}[j.measure]
}
export function position({j,l}:UI) {
  const {t,floor}=l,p=j.progress
  if(j.ridingNow){
    const {leg,index,active}=j.riding!
    if(j.journeyLimit()<1 && p>=j.journeyLimit())return j.waitingForPump?t('待启泵','Waiting'):t('中断','Stopped')
    if(j.track==='homeCable'&&leg.reverse)return t('反向寻线','Upstream')
    if(has(j.track!,'packet','wired'))return leg.returning?t('返回','Reply'):t('请求','Request')
    return (index+1)+' / '+j.ride!.legs.length
  }
  if(j.activeFocus==='stroll')return strollAt(p).steps.toFixed(1)+' m'
  if(j.activePlace==='sample')return '1 m²'
  if(j.saved&&j.timed)return pct(p)
  switch(j.step){
    case 'lift':{
      const y=liftMotion(j.o.floor,p).liftY
      return y<B1+.06?'B1':y>=floorY(j.o.floor)-.02?floor(j.o.floor):(y-B1).toFixed(1)+' m'
    }
    case 'evening':return t(...RIDES[evening(p).state])
    case 'peel':return pullName(j,l)
    case 'weight':return Math.round(j.d.bathL)+' L'
    case 'measure':return meterText(j,l)
    case 'garden':return (j.rise*15).toFixed(1)+' m'
    case 'drive':return p>.996?t('已停好','Parked'):seconds(p*j.timeline)
    case 'air':return p<.28?t('厨房','Hood'):p<.8?t('排气道','Flue'):t('屋顶','Roof')
    default:return pct(p)
  }
}
export function circuitNames({t}:Words):Record<Circuit,string>{
  return {
    main:t('全户','Main'),light:t('照明','Lighting'),general:t('普通插座','Sockets'),cool:t('空调','AC'),
    bath:t('卫浴','Bathroom'),kitchen:t('厨房','Kitchen'),laundry:t('洗衣','Laundry'),
  }
}
function loadStop({j,l:{t}}:UI,k:Appliance) {
  switch(j.e.state[k]){
    case 'ready':return t('水温已达到 60 °C。温控器暂停加热，卫浴回路仍有电。用掉一些热水，加热元件就会再次工作。','The tank reached 60 °C. The thermostat paused heating. The bathroom circuit still has power. Drawing hot water restarts the heater.')
    case 'off':return t('电器的开关关着，支路仍有电。打开这台电器，看看回路负载怎样变化。','The appliance is switched off. Its circuit still has power. Turn the appliance on and watch the circuit load.')
    case 'grid':return j.o.grid?t('市电刚恢复，配电柜正在切换。','Mains power has returned. The board is switching over.'):
      t('小区停电了。这里的家用电器由市电供电。','The grid is down. Household appliances here depend on mains power.')
    case 'main':return t('户内总保护已经动作，这一户的所有分路都失去了电源。','The main protection has tripped. All the circuits in this flat have lost power.')
    case 'sockets':return t('普通插座分路已断开。观察一下，照明和空调分路还有电吗？','The socket circuit is off. Do the lighting and AC circuits still have power?')
    case 'branch':return t('这条分路因持续过载而断开。其他分路仍能独立工作。','A sustained overload tripped this circuit. Other circuits can still operate independently.')
    default:return ''
  }
}
export function tripWarning({j,l:{t}}:UI) {
  const {o,d}=j
  if(!j.e.feed.grid)return t('市电中断','No mains power')
  if(d.trip.main)return t('总保护动作','Main tripped')
  if(d.trip.bath&&d.trip.kitchen)return t('两条支路断开','Two tripped')
  if(d.trip.bath)return t('卫浴已断开','Bath tripped')
  if(d.trip.kitchen)return t('厨房已断开','Kitchen tripped')
  if(!o.sockets)return t('插座已断开','Sockets off')
  if(d.heat.bath>0||d.heat.kitchen>0||d.heat.main>0)return t('积热中','Heating')
  return t('正常','Normal')
}
export const powerLabel=({j,l:{t}}:UI)=>!j.o.grid?j.e.feed.backup?t('备用电源','Standby'):j.e.feed.emergency?t('应急电池','Battery'):t('电池耗尽','Battery empty'):
  j.d.restart<9?t('分批恢复','Restarting'):t('市电','Grid')

export function readings(ui:UI):Row[]{
  const {j,l}=ui,{o,d,e,w,net}=j,{t,floor}=l,r=d.rain
  const power:Row=[t('户内功率','Home load'),kw(e.watts)]
  const water:Row=[t('花洒','Shower'),rate(w.flows.shower)]
  const flow:Row=[w.total?t('终端动压','Pressure'):t('终端静压','Static pressure'),Math.round(w.pressure)+' kPa','#96dfff']
  const load:Row=[t('新增重力','Added force'),waterWeight(d.bathL,o.furniture).toFixed(2)+' kN']
  const rf:Row=[t('手机信号','Signal'),net.router&&o.radio?net.rf.dbm.toFixed(1)+' dBm':'—','#c7b7ff']
  const pump:Row=[t('集水坑','Sump'),pct(r.sump/SUMP_L)]
  const identity:Row=[t('楼层','Floor'),floor(o.floor)]
  const k=j.activeFocus
  if(k==='light'||j.track==='pathLight')return [[t('路灯','Path lights'),l.on(j.parkLights)],[t('户内','Home lights'),l.on(e.powered.lights)],
    [t('应急灯','Emergency'),l.on(e.feed.emergency)]]
  if(k==='outdoor'||j.track==='cooling'){
    const a=cooling(e.powered.ac)
    return [[t('从室内吸热','Indoor heat'),kw(a.indoor)],[t('用电','Input'),kw(a.work)],[t('向室外放热','Heat out'),kw(a.outdoor)]]
  }
  if(j.ridingNow){
    if(has(j.track!,'standby','dewatering'))return [[t('当前电源','Supply'),powerLabel(ui)],
      [t('应急照明','Emergency lights'),l.on(e.feed.emergency)],[t('泵电源','Pump supply'),l.on(e.feed.drainPower)]]
    if(j.track==='report'||j.track==='fire')return [[t('报警信号','Alarm'),l.on(j.alarmOn)],[t('喷头出水','Spray'),l.on(j.spraying)]]
    if(j.track==='wired')return [[t('有线网络','Wired link'),net.wired?t('已连接','Online'):t('断开','Offline')],[t('电视','TV'),e.powered.tv?'120 W':'0 W']]
    if(j.track==='packet')return [rf,[t('连接','Link'),networkMessage(l,net.reason)]]
    if(j.track==='answer')return [[t('室内屏','Home screen'),l.on(e.feed.grid)],[t('应答','Reply'),!net.intercom?t('中断','Offline'):j.entryReply?t('已送达','Delivered'):t('传输中','Sending')]]
    if(j.track==='call')return [[t('对讲','Intercom'),!net.intercom?t('已中断','Offline'):j.progress>.92?t('已响铃','Ringing'):t('呼叫中','Calling')]]
    if(j.track==='water'||j.track==='hot')return [water,[t('出口水温','Water'),w.outletTemp.toFixed(1)+' °C']]
    if(j.track==='waste')return [[t('浴缸剩余','Water left'),litres(d.bathL)],[t('排出','Draining'),w.bathDrain.toFixed(2)+' L/s']]
    if(j.track==='pumpFeed')return [[t('电机供电','Motor power'),l.on(e.feed.pump)],[t('叶轮转动','Spinning'),l.on(j.boosterRunning)],water]
    if(j.track==='flush')return [[t('水箱','Cistern'),litres(d.cistern)],[t('补水','Refill'),rate(w.flows.toilet)]]
    if(j.track==='laundry')return [[t('进水','Fill'),rate(w.flows.washer)],[t('洗衣机','Washer'),(e.powered.washer?watts.washer:0)+' W']]
    if(j.track==='washbasin'||j.track==='sink')return [[t('龙头','Tap'),rate(j.track==='sink'?w.flows.sink:w.flows.basin)],flow]
    if(j.track==='bath')return [[t('浴缸水量','Bath water'),litres(d.bathL)],[t('进水','Filling'),rate(w.flows.tub)]]
    const device=j.track==='homeCable'?'tv':loadFor(j.track)
    if(device)return [[k===j.ride?.ids.at(-1)?t('设备功率','Appliance'):l.name(device),(e.powered[device]?watts[device]:0)+' W'],power,[t('电表增量','Meter gain'),d.kwh.toFixed(4)+' kWh']]
    if(j.track==='gate'||j.track==='broadcast')return [[t('小区内网','Local link'),net.lan?t('已连接','Online'):t('断开','Offline')],
      [j.track==='gate'?t('道闸','Barrier'):t('广播','Speaker'),!net.lan?t('离线','Offline'):(j.track==='gate'?j.progress<.934:!j.broadcasting)?t('等待消息','Waiting'):j.track==='gate'?j.progress>=.999?t('已抬起','Raised'):t('抬杆','Lifting'):t('播报','Playing')]]
    if(has(j.track!,'roof','road','garden','ramp'))return [[t('雨强','Rain'),rainRate(o,r)+' mm/h'],pump]
    return []
  }
  if(k==='stroll'){
    const {bay,occupied,distance,column,aisle}=underfoot(j.progress)
    const kind=column?t('柱子','Column'):bay?t('车位 ','Bay ')+String(bay.index).padStart(3,'0'):aisle?t('行车道','Aisle'):t('车位间隙','Bay edge')
    return [[t('正下方','Below'),kind],bay&&!column?[t('车位状态','In bay'),occupied?t('有车','Parked'):t('空位','Empty')]:
      [t('距柱心','To column'),distance.toFixed(1)+' m']]
  }
  if(j.activePlace==='sample')return [[t('取样面积','Area'),'1 m²'],[t('层间拉开','Separation'),pct(j.progress)]]
  if(k==='wifi')return [rf,[t('穿越损耗','Obstacle loss'),net.rf.penalty+' dB'],[t('连接','Link'),networkMessage(l,net.reason)]]
  if(j.saved&&k!=='measure'&&k!=='socket'&&k!=='trap'){
    if(k==='gauge'){
      const m=wireComparison(o.areaRatio,o.currentRatio)
      return [[t('截面积','Area'),o.areaRatio.toFixed(2)+' ×'],[t('电流','Current'),o.currentRatio.toFixed(2)+' ×'],[t('发热功率','Heat loss'),m.loss.toFixed(2)+' ×']]
    }
    if(has(k,'cells','emergencyBus','transfer','genset','sumpPower','safeLight'))return [[t('当前电源','Supply'),powerLabel(ui)],
      [t('应急照明','Emergency lights'),l.on(e.feed.emergency)],[t('泵电源','Pump supply'),l.on(e.feed.drainPower)]]
    if(has(k,'ev','charger'))return [[t('充电功率','EV load'),e.evKW+' kW']]
    if(has(k,'sump','sumpWide'))return [pump,[t('最低点积水','Low spot'),bayDepth(r).toFixed(1)+' mm']]
    if(has(k,'alarm','alarmPanel','sprinkler','alarmBus','fire'))return [[t('报警信号','Alarm'),l.on(j.alarmOn)],[t('喷头出水','Spray'),l.on(j.spraying)]]
    if(has(k,'livingPort','bedPort','roomPort'))return [[t('铜线对数','Wire pairs'),'4'],[t('连接设备','Device'),k==='livingPort'?t('电视','TV'):t('预留','Spare')]]
    if(has(k,'camera','gate','pa','security','access'))return [[t('公共供电','Power'),powerLabel(ui)],[t('小区内网','Local link'),net.lan?t('已连接','Online'):t('断开','Offline')]]
    if(has(k,'ont','router','phone','media','fibreDetail'))return [rf,[t('视频','Video'),networkMessage(l,net.reason)]]
    if(k==='envelope')return [[t('外墙厚','Exterior'),'300 mm'],[t('中空玻璃','Glazing'),'22 mm']]
    if(k==='pump'||k==='pumpMotor')return [[t('水泵供电','Pump power'),l.on(e.feed.pump)],[t('罐内余量','Stored water'),litres(d.reserve)],water]
    if(has(k,'meter','valve'))return [[t('总流量','Total flow'),rate(w.total)],[t('本次用水','Water used'),litres(d.used)]]
    if(has(k,'heater','mixer'))return [[t('储水','Tank'),d.hot.toFixed(1)+' °C'],water]
    if(has(k,'main','meterPower'))return [power,[t('支路状态','Circuits'),tripWarning(ui)]]
    if(has(k,'lift','machine','shaft'))return [identity]
    return []
  }
  switch(j.step){
    case 'floor':return [[t('木地板','Wood'),'14 mm'],[t('装修共计','Above slab'),'60 mm']]
    case 'measure':return j.measure==='area'?[[t(...areaNames[areaMode(j.detail)]),meterText(j,l)]]:j.measure==='height'?[[t('客厅净高','Clear height'),'2.60 m'],[t('吊顶上方','Ceiling void'),'320 mm']]:
      [[t('测量','Measurement'),meterText(j,l)]]
    case 'water':return [identity,water]
    case 'pressure':return [identity,flow,water]
    case 'trap':return [[t('水封','Water seal'),Math.round(d.seal*55)+' mm'],[t('地面积水','Pooling'),litres(d.pond)]]
    case 'power':return [power,[t('支路状态','Circuits'),tripWarning(ui),j.thermalTrip?'#ff9d80':undefined]]
    case 'bell':return [[t('楼内对讲','Intercom'),net.intercom?t('可用','Ready'):t('离线','Offline')]]
    case 'hall':return [identity,[t('每层','Flats per floor'),'2']]
    case 'lift':return [[t('目的地','Destination'),floor(o.floor)],[t('已上升','Rise'),(liftMotion(o.floor,j.progress).liftY-B1).toFixed(2)+' m']]
    case 'drive':{
      const {y,pitch}=carPose(j.drive)
      return [[t('地面高差','Level'),y.toFixed(2)+' m'],[t('坡度','Grade'),(Math.tan(pitch)*100).toFixed(1)+'%']]
    }
    case 'garden':return [[t('车位','Bays'),'186'],[t('顶板厚度','Deck'),'350 mm']]
    case 'charge':return [[t('充电中','Cars'),String(e.feed.charge?o.evs:0)],[t('充电功率','EV load'),e.evKW+' kW'],[t('相当于空调','Air conditioners'),(e.evKW/1.25).toFixed(1)]]
    case 'weight':case 'foundation':case 'plug':return [[t('浴缸水量','Bath'),litres(d.bathL)],load]
    case 'evening':{
      const {lift,drive,state}=evening(j.progress)
      const y=lift.liftY
      const liftLabel=y<B1+.05?'B1':y>=floorY(12)-.02?floor(12):(y-B1).toFixed(1)+' m ↑'
      return state<6?[[t('车辆充电','EV load'),e.evKW+' kW'],
        state===0?[t('行车进度','Drive'),pct(drive)]:[t('电梯','Lift'),liftLabel]]:[power,water]
    }
    case 'outage':return [[t('公共供电','Supply'),powerLabel(ui)],power,[t('花洒','Shower'),w.total?rate(w.flows.shower):t('停水','Dry')]]
    case 'storm':{
      const street:Row=[t('路面积水','Street'),streetDepth(r).toFixed(1)+' mm']
      if(j.activePlace==='garage'||r.fall>0&&!rainRate(o,r))
        return [street,[t('坡底积水','Ramp foot'),bayDepth(r).toFixed(1)+' mm'],pump]
      return [[t('雨强','Rain'),rainRate(o,r)+' mm/h'],street,pump]
    }
    default:return []
  }
}
export function headline(ui:UI,base:{title:string,text:string},kicker:string){
  const {j,l}=ui,{t,name}=l
  if(j.activeFocus==='stroll')return j.activePlace==='site'?
    {kicker:t('雨水花园','Rain garden'),title:t('你正走过谁的车顶？','What’s under the path?'),text:t('走一圈，看看脚下的车位号怎么变。随时切到地下，散步的位置不会变。','Watch the bay numbers change. Switch below ground at any point to see exactly where you are.') }:
    {kicker:t('地下车库 · B1','Garage · B1'),title:t('把脚步投到地下','Follow your steps below'),text:t('白圈是脚下的位置，虚线是花园小路的投影。地面和车库地坪相差约 5.2 米。','The ring marks your position. The dashed loop projects the garden path onto the garage floor, about 5.2 m below.') }
  if(j.placingPhone)return {kicker:'Wi-Fi · 5.2 GHz',title:t('点一下，移动手机','Tap to move the phone'),
    text:j.detail==='probeMiss'?t('这里靠墙或在户外。请点房间或阳台内侧。','Too close to a wall or outside. Tap inside a room or on the balcony.'):
      t('在房间或阳台里多点几次。黄点标出信号穿过的墙和玻璃。','Try a few spots in the rooms or on the balcony. Gold dots mark each wall or pane crossed.')}
  if(j.choosing)return {kicker:t('一平方米','One square metre'),title:t('点选一块地面','Pick a patch'),text:t('点一下模型，查看相应区域附近的典型剖面。','Tap a region to see a nearby representative section.')}
  if(j.ridingNow){
    const {leg,active}=j.riding!
    const node=entry(j.activeFocus!=='follow'?j.activeFocus:active,l.en)
    const blocked=j.journeyLimit()<1&&j.progress>=j.journeyLimit()
    let text=node.text
    if(blocked)text=j.track==='packet'?networkMessage(l,j.net.reason)+t('。改变网络条件，再播放。','. Change the connection, then play again.'):
      t('这里没有可用的动力或连接。改变条件后再继续。','No power, flow or connection here. Change the conditions to continue.')
    if(blocked&&j.track==='pathLight')text=!j.o.grid?
      t('小区停电了。这里的路灯没有备用供电，车库应急灯用的是另一条支路。','The grid is down. These path lights have no backup. Emergency lights in the garage are on another circuit.'):
      !j.e.feed.grid?t('市电刚恢复，配电柜正在切换。','Mains power has returned. The board is switching over.'):
      t('天还亮着。配电柜有电，路灯支路的开关还没接通。','It’s still light outside. The board has power but the path lights are switched off.')
    if(!blocked&&j.track==='sink'&&j.progress>=.999)text=t('洗菜水已经排出小区。菜叶走另一条路，打开「沿线探索」去找它。','The water has left the site. Where do the scraps go? Open Route controls to find out.')
    if(!blocked&&j.track==='call'&&j.progress>.959)text=t('屏幕亮了。打开「沿线探索」，把住户的应答送回单元门。','The screen is on. Open Route controls to send a reply downstairs.')
    if(!blocked&&j.track==='answer'&&active==='intercom')text=t('住户按下应答键，回话信号从室内屏送往楼下，全程走小区内网。','The resident answers. The indoor screen sends a reply downstairs over the local network.')
    if(!blocked&&j.entryReply)text=t('对勾亮起，表示应答已送到。通行权限由门禁系统另行核对。','The check mark confirms receipt. The access system checks permission separately.')
    if(!blocked&&j.track==='homeCable'&&leg.reverse)text=t('现在逆着电缆找电源。亮点是我们观察的位置。电机消耗电能，供电来自地下配电柜。','Trace the cable upstream. The dot marks our position. The motor draws power from the switchboard below ground.')
    if(!blocked&&j.track==='homeCable'&&!leg.reverse&&active==='panel')text=t('在这里换一根电缆。沿住宅支路上楼，经过这户人家的电表，最后到达电视。','Change cables at the board. The residential feeder goes up the tower to the home meter, then on to the TV.')
    if(!blocked&&j.track==='water'&&j.progress>=.999&&j.ride?.ids.includes('pump'))text=t('水离开了小区，刚才的泵靠什么转动？打开「沿线探索」，顺着它的电缆找回客厅。','The water has left the site. What drove the pump? Open Route controls and trace the cable back to the living room.')
    if(!blocked&&j.track==='pumpFeed'&&active==='pumpMotor')text=j.boosterRunning?
      t('电机带动叶轮。打开「沿线探索」，从这根电缆找回客厅。','The motor drives the impeller. Open Route controls to trace this cable home.'):
      t('这里已经通电。有增压需求或需要补水时，电机才转。试着打开高层的花洒。','Power is available. The motor runs on demand or to refill the vessel. Try a shower on an upper floor.')
    if(blocked&&j.track==='pumpFeed')text=j.o.grid?t('市电恢复了，增压泵还在等候分批启动。','The grid is back. Boosters wait for their turn to restart.'):
      t('这里的备用电源带应急照明和排水泵，生活增压泵仍要等市电。','Backup power covers emergency lighting and drainage here. The domestic booster needs the grid.')
    if(blocked&&j.track==='flush')text=t('水箱不足 4 升。这次没有水冲出去，先让水箱补水。','Less than 4 L remains. No flush took place. Let the cistern refill first.')
    if(blocked&&j.track==='bath'&&active==='mixer')text=j.d.bathL>=180?t('浴缸已满。拔掉塞子，看看水流到哪里。','The bath is full. Pull the plug and follow the water.'):t('浴缸没有进水。打开龙头再试。','There is no flow into the bath. Open the tap.')
    if(blocked&&active==='coldTee')text=j.track==='laundry'&&!j.e.powered.washer?
      t('洗衣机断电，进水阀关上了。洗手盆的龙头还能用吗？','The unpowered washer closes its inlet. Will the basin tap still work?'):
      t('这个用水点关着，水停在分支处。打开它，再按播放。','The outlet is closed. Water stops at the branch. Open it, then press play.')
    const device=j.track==='homeCable'?'tv':loadFor(j.track)
    if(blocked&&device)text=loadStop(ui,device)
    if(blocked&&has(j.track!,'call','answer','gate','broadcast'))text=j.net.lan?t('公共网络还能工作，但家里的对讲屏没有电。','The local network works, but the screen in this home has no power.'):t('这里需要独立的小区内网和公共设备供电。家里的宽带不能代替它们。','This route needs the local network and shared power. Home broadband cannot replace them.')
    if(blocked&&j.track==='standby')text=t('电池耗尽了。市电或备用机恢复后，这盏灯才能再亮起来。','The battery is spent. The light needs the grid or generator to return.')
    if(blocked&&j.track==='dewatering')text=t('泵不从应急照明电池取电。等市电或备用机接手，再沿这条路看看。','The lighting battery cannot run this pump. Follow the route again once the grid or generator takes over.')
    if(blocked&&j.track==='report')text=t('信号源或报警设备电源不可用。示例信号停在探测器。','No signal or controller power. The example stops at the detector.')
    if(blocked&&j.track==='fire')text=t('这个闭式喷头没有受热开启，消防管道内的水留在原处。','This closed sprinkler has not been opened by heat, so water stays in its pipe.')
    if(blocked&&j.track==='wired')text=t('视频要经过有电的电视、交换机、路由器和光猫。关闭 Wi-Fi 不会切断这条线。','The TV, switch, router and optical terminal all need power. The Wi-Fi radio can be off.')
    if(!blocked&&j.track==='wired'&&j.progress>.985)text=t('电视收到了视频。即使关掉无线信号，这条有线连接仍然可以工作。','The picture arrived over a cable. This link still works when the Wi-Fi radio is off.')
    if(blocked&&active==='vessel')text=t('水泵停了，罐里剩下的压力也送不到这一层。比较低层的市政直供条件。','The pump has stopped, and stored pressure is too low for this floor. Compare a low floor on direct mains supply.')
    if(blocked&&active==='valve'&&j.o.valveClosed)text=t('入户阀已经关闭。打开进水阀，再按播放。','The inlet is closed. Open it and press play.')
    if(blocked&&j.track==='waste')text=j.bathInitial<=0?t('浴缸现在是空的。先加些水，再拔掉塞子。','The bath is empty. Add some water and pull the plug again.'):
      t('排水口堵住了。调低堵塞程度，再按播放。','The drain is blocked. Reduce the blockage and press play.')
    if(blocked&&j.track==='ramp'&&active==='sump')text=j.waitingForPump?
      t('水先在坑里汇集，升到启动水位后，水泵才把它提升到地面。','Water collects here. The pump will start once the float reaches its on level.'):
      t('检查水泵供电、可用台数和来水。没有实际抽排，水不会自己爬上去。','Check the pump supply, available pumps and inflow. Water needs a working pump and enough depth to rise.')
    if(blocked&&has(j.track!,'roof','garden','road','ramp')&&!j.progress)text=t('没有新的降雨。调高雨强或重新开始这场雨。','No new rain is falling. Raise the intensity or restart the storm.')
    if(!blocked&&j.track==='packet'&&j.progress>.98)text=t('画面回来了。真正的播放会一边缓存，一边连续请求后续数据。','The picture is back. A real player buffers video and keeps requesting more data.')
    let route=t(...tracks[j.track!])
    if(has(j.track!,'packet','wired'))route+=' · '+(leg.returning?t('返回','Reply'):t('请求','Request'))
    if(device&&j.activeFocus===j.ride?.ids.at(-1)){
      const branch=circuit[device],ratio=pct(loadRatio(j.e,branch))
      route=circuitNames(l)[branch]+t('回路 · 负载 '+ratio,' · '+ratio+' circuit load')
    }
    return {kicker:route,
      title:blocked&&device&&j.e.state[device]==='ready'?t('热水器还在用电吗？','Is the heater drawing power?'):
        blocked&&device&&j.e.state[device]==='off'?l.name(device)+t('已关闭',' is off'):
        j.track==='pathLight'&&j.activeFocus==='light'?(blocked?
          t('路灯为什么灭了？','Why are the lights off?'):t('谁在开关路灯？','Who turns these on?')):
        blocked&&j.track==='standby'?t('应急电池耗尽了','Battery exhausted'):
        blocked&&j.track==='dewatering'?t('排水泵正在等电','The pump has no power'):
        blocked&&!j.waitingForPump?t('停在了','Stopped at ')+node.title:node.title,text}
  }
  if(j.activePlace==='sample')return {kicker:j.samplePoint?t('附近的典型剖面','Nearby typical section'):t('垂直剖面','Vertical section'),title:name(j.sample)+t('下的 1 平方米',' · 1 m²'),text:sampleCaptions(j,l)}
  if(j.measure==='wall'&&j.activeFocus==='measure')return {kicker,...entry('envelope',l.en)}
  if(j.activeFocus==='measure'&&j.measure==='area')return {kicker,title:t('面积，量到哪儿？','Where do you measure?'),
    text:t('换一条边界，看看墙、门洞和阳台怎样改变读数。这里只比较几何面积。','Change the boundary and watch how walls, openings and the balcony affect the result. The figures are for this model only.')}
  if(!j.saved&&j.step==='storm'&&j.paused&&j.d.rain.duration>=STORM_SECONDS)return {kicker,title:t('雨停时，水在哪里？','Where did the rain go?'),
    text:t('比较路面和坡底的水深。按继续，看看积水会不会退去。','Compare the road and the foot of the ramp. Resume to see whether the water drains away.')}
  if(!j.saved&&j.step==='storm'&&j.d.rain.fall>0&&!rainRate(j.o,j.d.rain))return {kicker,title:t('雨停了，水还在走','After the rain'),
    text:t('雨滴停下了，低处的积水还要一点点排走。看看水泵什么时候停。','The low spots may still be draining. Watch for the moment the pumps switch off.')}
  if(!j.saved&&j.step==='storm'&&j.location==='garage')return {kicker,title:t('坡底开始积水了吗？','Will the ramp flood?'),text:entry('sump',l.en).text}
  if(j.wholeEvening)return {kicker:base.title,title:t(...RIDES[evening(j.progress).state]),text:t('水、电和数据沿不同路径进楼。拖动时间，看车库和家里哪些支路在工作。','Water, electricity and data take different routes. Scrub through the evening to see which branches are active in the garage and the flat.')}
  if(j.saved||j.location&&j.focus!=='bell'&&!has(j.step,'outage','storm')){
    const using=j.activeFocus
    if(using==='rebar'&&j.detail==='tie'&&!j.detached)return {
      kicker:t('剪力墙','Shear wall'),title:t('绑丝有多大用？','What does the tie do?'),
      text:t('细铁丝在浇筑时固定钢筋的位置。混凝土硬化后，钢筋表面的肋纹帮助它们一起受力。','The wire holds the bars in place during the pour. Once the concrete hardens, the ribs help transfer force between the steel and the concrete.')}
    if(using==='rebar'&&j.detail==='barTower'&&!j.detached)return {
      kicker:t('剪力墙','Shear wall'),title:t('找到刚才那层楼','Find the same floor'),
      text:t('橙色楼板在第 '+j.o.floor+' 层。标记对准了刚才的墙身和楼板相接处。剪力墙一层层连到楼底的筏板。','The orange slab is on level '+j.o.floor+'. The marker shows where it meets the wall. That wall continues down to the raft.')}
    if(using==='sumpWide')return {kicker,title:t('雨落在坡道上','Rain on the ramp'),text:entry('sump',l.en).text}
    if(using==='plant')return {kicker,title:t('地下机房','Plant rooms'),text:t('增压泵、变压器、通信设备和备用电源各在不同房间。','Pumps, transformers, communications and backup power occupy separate rooms.')}
    if(using==='fibreDetail')return {kicker,...entry('fibreDetail',l.en)}
    if(using==='ceiling')return {kicker,...entry('fan',l.en)}
    if(using==='measure')return {kicker,...base}
    return {kicker:t('自由观察','Explore'),...entry(using,l.en)}
  }
  if(j.step==='evening')return {kicker:base.title,title:t(...RIDES[evening(j.progress).state]),text:base.text}
  if(j.step==='pressure'&&j.shown&&!j.w.total&&j.o.open.shower)return {kicker,title:t('水压不够了','Too high for the mains'),
    text:t('入口的压力抵不过这段高差。打开分区增压，看水能不能到达花洒。','The rise consumes the available pressure. Turn on the zone pumps to see if water reaches the shower.')}
  if(j.step==='power' && j.thermalTrip)return {kicker,title:tripWarning(ui),
    text:j.d.trip.main?t('总保护断开后，家里各支路都停止供电。','When the main device trips, all home circuits lose power.'):
    t('这条支路因过载积热而断开。看看其他支路，照明可以继续工作。','The overloaded branch has tripped. The lighting circuit can still work.')}
  if(j.step==='outage'&&!j.o.grid)return {kicker,title:t('整个小区停电了','A blackout'),
    text:!j.e.feed.emergency?t('备用机不可用，示例电池也已耗尽。低层仍可使用市政水压。','Standby power is unavailable and the battery is depleted. Lower floors still have mains water pressure.'):
      t('应急灯先用电池。备用机只带部分公共设备。即使罐里还有水，剩余压力也未必顶得上高楼。','Batteries take the lights first. Standby serves selected loads. Even with water left in the tank, pressure may be too low for upper floors.')}
  if(j.step==='outage'&&j.shown&&j.o.grid)return {kicker,title:j.d.restart<9?t('陆续来电了','Restarting in stages'):t('市电恢复了','Mains power is back'),
    text:t('水泵、电梯、网络和充电设施分批恢复。带压水罐还要再充一会。','Pumps, lifts, the network and chargers restart in stages. The pressure tank needs time to recharge.')}
  return {kicker,...base}
}
function sampleCaptions(j:Journey,{t}:Words){
  return {
    living:t('拉开木板、弹性垫、找平层和楼板。层间距为观察而放大。','Separate the boards, mat, screed and slab. Gaps are enlarged for clarity.'),
    bath:t('瓷砖朝地漏倾斜。下面一层连续的防水材料，挡住从砖缝渗下去的水。','Tiles slope to the drain. A continuous membrane catches water that seeps through the joints.'),
    garden:t('土下面依次有过滤、排水、防水和承重构造。穿过顶板，下面就能停车。','Filter, drain and waterproof layers sit on the structural deck over the parked cars.'),
    parking:t('车轮下是耐磨面层、底板和防水构造。普通车位下没有主塔那么厚的筏板。','A wearing surface, slab and waterproofing lie under the wheels. This bay has no thick tower raft.'),
    tower:t('主塔下面，墙底的力传入厚筏板，再分给桩和土。这里只取桩顶一段。','The thick raft transfers wall loads into piles and soil. Only the pile head is shown here.'),
  }[j.sample]
}
