import { phones, partitionLoss, routerAt, type Wall } from '../model'
import { CH,type Router } from '../plan'
import { has } from '../tour'
import { Choice, Group, Points, Routes, Rows, Scale, See, Switch, type UI } from './common'
import { networkMessage } from './readings'

export function Connectivity(ui:UI) {
  const {j,l:{t}}=ui,{o,e,net}=j
  return <>
    <Switch label={t('外网光纤','Internet fibre')} on={o.fiber} toggle={()=>j.change('fiber',!o.fiber)}/>
    <Switch label={t('光猫供电','ONT power')} on={o.ont} note={e.ontPowered?'8 W':'0 W'} toggle={()=>j.change('ont',!o.ont)}/>
    <Switch label={t('路由器供电','Router power')} on={o.on.router} note={net.router?'20 W':'0 W'} toggle={()=>j.appliance('router')}/>
    <Switch label={t('无线信号','Wireless radio')} on={o.radio} toggle={()=>j.change('radio',!o.radio)}/>
    <Switch label={t('楼内通信网','Community link')} on={o.local} toggle={()=>j.change('local',!o.local)}/>
  </>
}
export function NetworkLab(ui:UI){
  const {j,l}=ui,{t,name,on}=l,{o,net,e}=j
  const wall={light:t('轻隔墙','Light'),brick:t('砖墙','Brick'),concrete:t('混凝土','Concrete')}
  const k=j.activeFocus
  const machine=has(k,'media','ont','router','switch','fibreDetail','ethernetDetail')
  const opened=j.detail==='open'||j.detail!=='case'&&k!=='media'
  const terminal=has(k,'livingPort','bedPort','roomPort')&&!j.ridingNow
  const local=has(k,'bell','intercom','gate','camera','security','pa','access','comms','entryBus')||has(j.track??'','call','answer','gate','broadcast')
  const ready=(v:boolean)=>v?t('可用','Ready'):t('断开','Offline')
  const homePoints=['phone','router','media','ont','switch','fibreDetail','ethernetDetail','isp']
  const wallPoints=['livingPort','roomPort','bedPort']
  const publicPoints=['bell','intercom','camera','security','gate','pa','access']
  if(local)return <>
    {has(k,'camera','security','pa')&&!j.ridingNow&&
      <Scale label={t('拉开外壳','Separate the case')} value={j.progress} change={x=>j.seek(x)}/>}
    <Rows rows={[[t('公共设备电源','Shared power'),on(e.feed.emergency)],
      [t('小区内网','Local link'),ready(net.lan)],[t('户内屏幕供电','Screen power'),on(e.feed.grid)],
      [t('楼内对讲','Intercom'),ready(net.intercom)]]}/>
    <p>{t('试试断开外网，再呼叫住户。小区的对讲、车辆信息和广播走独立的内部网络。停电时，这户的室内屏会先熄灭。','Disconnect the internet and ring the bell. Intercom calls, vehicle messages and announcements use a separate local network. In a blackout this flat’s screen loses power first.')}</p>
    <Switch label={t('外网光纤','Internet fibre')} on={o.fiber} toggle={()=>j.change('fiber',!o.fiber)}/>
    <Switch label={t('楼内通信网','Community link')} on={o.local} toggle={()=>j.change('local',!o.local)}/>
    <Switch label={t('市电','Grid')} on={o.grid} toggle={()=>j.toggleGrid()}/>
    <Routes {...ui} list={['call','answer','gate','broadcast']}/>
    <Points {...ui} list={publicPoints}/>
    <Points {...ui} label={t('回到家里','Inside the flat')} list={['phone','livingPort','media']}/>
  </>
  if(terminal)return <>
    <Scale label={t('拉开面板','Separate the faceplate')} value={j.progress} change={x=>j.seek(x)}/>
    <Group>
      <Choice pressed={j.progress<.22} onClick={()=>j.seek(0)}>{t('墙面','Faceplate')}</Choice>
      <Choice pressed={j.progress>=.22&&j.progress<.76} onClick={()=>j.seek(.47)}>{t('暗盒','Wall box')}</Choice>
      <Choice pressed={j.progress>=.76} onClick={()=>j.seek(1)}>{t('看触点','Contacts')}</Choice>
    </Group>
    <p>{k==='livingPort'?t('电视从插座取电，从网口接收视频。拉开部件只为看清构造，光点表示组装好时的信号。','Power comes from the outlet. Video arrives at the Ethernet jack. The separated view shows the signal as it would travel when assembled.'):
      t('这里预留了网线，房间里还没接终端。顺着它往回找，就能看见玄关里的交换机。','A cable is ready here, with no device plugged in. Follow it back to the switch at the entrance.')}</p>
    <Rows rows={[[t('交换机供电','Switch power'),on(e.switchPowered)],[t('电视有线网络','Wired TV link'),ready(net.wired)]]}/>
    <Points {...ui} list={[...wallPoints,'ethernetDetail','dataRun','switch']}/>
    <Routes {...ui} list={['wired','electric','packet']}/>
    <Connectivity {...ui}/>
  </>
  return <>
    <Rows rows={[[t('手机播放','Playback'),networkMessage(l,net.reason)],
      [t('接收电平','Received signal'),net.router&&o.radio?net.rf.dbm.toFixed(1)+' dBm':'—'],
      [t('有线电视网络','TV link'),net.wired?t('已连接','Online'):t('断开','Offline')],
      [t('楼内对讲','Intercom'),net.intercom?t('可用','Ready'):t('断开','Offline')]]}/>
    {machine&&<Group>
      <Choice pressed={opened} onClick={()=>{j.detail='open';j.touch()}}>{t('展开内部','Open up')}</Choice>
      <Choice pressed={!opened} onClick={()=>{j.detail='case';j.touch()}}>{t('看外观','Exterior')}</Choice>
    </Group>}
    {machine&&<Connectivity {...ui}/>}
    {k==='wifi'&&<See label={t('在户型图上放手机','Place the phone on the plan')} click={()=>{
      j.detail='probe';j.panel='';j.selected='';j.picked=undefined;j.mask=CH.data
      j.glass=false;j.cut=0;j.shown=true;j.changeView()
    }}/>}
    <See label={t('从手机发出请求','Request a video')} click={()=>j.trace('packet')}/>
    {k!=='wifi'&&<See label={t('在户型上比较信号','Compare coverage on the plan')} click={()=>{
      j.visit('flat','wifi');j.mask=CH.data;j.glass=false;j.panel='lab';j.touch()
    }}/>}
    {!machine&&<>
      <Group label={t('路由器位置','Router location')}>{(Object.keys(routerAt) as Router[]).map(x=>
        <Choice key={x} pressed={o.router===x} onClick={()=>j.change('router',x)}>{name(x)}</Choice>)}</Group>
      <Group label={t('手机位置','Phone location')}>{Object.keys(phones).map(x=>
        <Choice key={x} pressed={!o.probe&&o.phone===x} onClick={()=>j.change('phone',x)}>{name(x)}</Choice>)}</Group>
      <Group label={t('比较墙体衰减','Loss per wall')}>{(Object.keys(wall) as Wall[]).map(x=>
        <Choice key={x} pressed={o.wall===x} onClick={()=>j.change('wall',x)}>{wall[x]} <small>{partitionLoss[x]} dB</small></Choice>)}</Group>
      <Switch label={t('假设门洞也砌成墙','Fill doorways with wall')} on={o.fillOpenings} toggle={()=>j.change('fillOpenings',!o.fillOpenings)}/>
      {k==='wifi'&&<div className="nh-legend"><span>{t('弱','Weak')}</span><i/><span>{t('强','Strong')}</span></div>}
      <Rows rows={[[t('直线距离','Direct distance'),net.rf.distance.toFixed(2)+' m'],
        [t('穿墙和穿玻璃','Walls and panes'),(net.rf.crossed-net.rf.glass)+' + '+net.rf.glass],
        [t('同距离无遮挡','Without obstacles'),net.rf.base.toFixed(1)+' dBm'],
        [t('穿越损耗','Obstacle loss'),net.rf.penalty+' dB']]}/>
      <p>{t('色带表示离地 1.03 米处的信号，数值越负越弱。黄点标出穿越处。通常门洞按敞开处理，阳台玻璃按 5 dB 估算。','Colours show signal 1.03 m above the floor. More negative means weaker. Gold dots mark crossings. Doorways start open. Balcony glass costs 5 dB here.')}</p>
      <p>{t('这是 5.2 GHz 的简化比较。换墙只改变损耗假设，未计家具、反射、干扰和拥塞。低于 −81 dBm 时，本例手机会断开无线连接。','This simplified 5.2 GHz model changes only the assumed wall loss. It omits furniture, reflections, interference and congestion. The phone here disconnects below −81 dBm.')}</p>
    </>}
    {!machine&&<Connectivity {...ui}/>}
    <p>{t('能连上路由器，不能保证光猫和外网畅通。这里的门铃走独立的楼内通信网，断开外网仍可呼叫。','Wi-Fi alone cannot guarantee a working optical link. This fictional intercom uses a separate local network and can call without internet.')}</p>
    <Points {...ui} list={homePoints}/>
    <Points {...ui} label={t('拆开墙上的网口','Inside a wall jack')} list={wallPoints}/>
    <Routes {...ui} list={['packet','wired','call','answer','gate','broadcast']}/>
    <Points {...ui} label={t('小区内网','Community network')} list={publicPoints}/>
  </>
}
