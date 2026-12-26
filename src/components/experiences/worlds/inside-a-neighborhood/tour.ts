import { CH, type Place } from './plan'

export const tour = {
  home: {chapter:'home',title:'拆开一座小区',text:'地板下的这根线，能把你带到多远？'},
  floor: {chapter:'home',title:'掀开一块地板',text:'薄薄的木板下有弹性垫和找平层。再往下，才是托住整个房间的混凝土楼板。'},
  peel: {chapter:'home',title:'把家一层层拆开',text:'拖动滑块，让家具、隔墙和地板分开。再试试逐层移走它们，看看哪些墙还站着。'},
  measure: {chapter:'home',title:'层高去哪了？',text:'楼上地板到脚下相隔 3.10 米。扣掉楼板、装修和吊顶，客厅还剩 2.60 米。'},
  water: {chapter:'lines',title:'跟着一滴水',text:'打开花洒。从小区入口出发，看这滴水怎样爬上楼，又怎样从地漏回到地下。'},
  pressure: {chapter:'lines',title:'水怎么爬上高楼？',text:'水每升高一层，要克服约 30 千帕的高差。把花洒移到顶楼，试试只靠市政水压。'},
  trap: {chapter:'lines',title:'楼上洗澡，楼下听见',text:'这套房采用异层排水。水转弯、撞上管壁，声音能穿过楼下的吊顶。弯里的一段水还能挡住臭气。'},
  socket: {chapter:'lines',title:'插座里有三条路',text:'电器工作时，火线和零线形成回路。保护地线平时不承担工作电流。这里只看原理。'},
  power: {chapter:'lines',title:'插座没电，灯还亮着',text:'照明、插座和大功率电器分路供电。试试同时开热水器和吹风机，观察哪条支路先断开。'},
  packet: {chapter:'lines',title:'按下播放以后',text:'手机先发出请求。追到小区外，再跟着返回的视频数据回到沙发。光点按路线慢放。'},
  wifi: {chapter:'lines',title:'隔一堵墙，差多少？',text:'移动路由器，再换一种墙。手机能连上无线网络，也可能看不了视频。'},
  bell: {chapter:'lines',title:'谁在楼下按门铃？',text:'门口机把呼叫送进楼内的通信网。关掉家里的外网，再试一次。'},
  hall: {chapter:'building',title:'走出家门',text:'住户之间的走廊里，也藏着水表、电表和竖井。两端的楼梯把各层串起来。'},
  lift: {chapter:'building',title:'从车库回到家',text:'轮子带动绳索。轿厢上升时，旁边的对重正好往下。拖动时间条，看看两边各走了多远。'},
  air: {chapter:'building',title:'两股风，各往哪走？',text:'油烟沿专用排气道上屋顶。空调则用制冷剂把热量搬去室外，两台机器没有共用一根风管。'},
  garden: {chapter:'below',title:'花园下面停着车',text:'把脚下的花园连同覆土抬起。下面的顶板一面托着树和路，另一面挂着管道和灯。'},
  drive: {chapter:'below',title:'沿坡道开下去',text:'坡顶和坡底都留了缓坡。越过截水沟，跟着车道拐两次弯，停在电梯厅旁。'},
  ceiling: {chapter:'below',title:'抬头看车库',text:'宽扁的是风管，成束的电缆躺在桥架里。重力排水管还得一路留着坡。'},
  charge: {chapter:'below',title:'一辆车，几台空调？',text:'这里每个交流充电点按 7 千瓦算。它从车库配电柜取电，和家里的电表分开。'},
  weight: {chapter:'below',title:'一缸水有多重？',text:'往浴缸里注水。楼板把新增的重量传到剪力墙，再到地下的筏板、桩和土。'},
  foundation: {chapter:'below',title:'为什么楼不会陷下去？',text:'筏板把力摊开。桩身周围的土和桩端下面的土也会托住它。真实建筑仍会有沉降。'},
  plug: {chapter:'below',title:'现在拔掉塞子',text:'刚才压着楼板的水，一转眼进了排水管。沿支管走向立管，看看它最后从哪里离开。'},
  square: {chapter:'below',title:'一平方米下面有什么？',text:'选一块地面，沿边界向下切。客厅、卫生间、花坛和车位，下面藏的东西各不相同。'},
  evening: {chapter:'events',title:'晚上七点，一家人回家',text:'从车轮过沟到客厅亮灯，数一数这一路有多少系统在接力。随时暂停，打开透视。'},
  outage: {chapter:'events',title:'如果小区突然停电？',text:'窗灯亮着，花洒也开着。切断市电，看看哪些设备能继续工作。'},
  storm: {chapter:'events',title:'雨下大了',text:'屋顶、花园和坡道同时接雨。调大雨量，改变渗水和排水能力，看看哪里先积水。'},
  free: {chapter:'events',title:'再看一眼你住的地方',text:'把几套系统叠在一起，点一根管或一段电缆，沿着它去下一处。'},
} as const

export type StepId=keyof typeof tour
export type Chapter=typeof tour[StepId]['chapter']
export const order=Object.keys(tour) as StepId[]
export type Panel='info'|'explore'|'systems'|'lab'|'scale'|'index'|'text'|'section'|'time'|'trace'|''
export type Sample='living'|'bath'|'garden'|'parking'|'tower'
export const samples:Sample[]=['living','bath','garden','parking','tower']
export const starts:Partial<Record<StepId,Place>>={
  pressure:'tower',hall:'core',lift:'core',air:'tower',garden:'site',drive:'drive',ceiling:'garage',
  charge:'garage',weight:'tower',foundation:'footing',square:'sample',evening:'drive',outage:'site',storm:'site',free:'site',
}
export const masks:Partial<Record<StepId,number>>={
  water:CH.water,pressure:CH.water,trap:CH.water,socket:CH.power,power:CH.power,packet:CH.data,
  wifi:CH.data,bell:CH.data,air:CH.air,weight:CH.structure,foundation:CH.structure,plug:CH.water,free:CH.water|CH.power|CH.data,
}
export const duration:Partial<Record<StepId,number>>={
  floor:3.1,peel:5.8,measure:4.8,water:34,trap:7.5,socket:4.2,packet:27,bell:10,
  lift:28.3,garden:6.4,drive:27,ceiling:4.5,weight:12,plug:18,square:3.4,evening:90,
}
export const manual:StepId[]=['water','socket','pressure','power','packet','wifi','bell','charge','plug','outage','storm']
export const seconds:Partial<Record<StepId,number>>={power:10,storm:14,outage:14,weight:14,water:36,packet:30}
export const has=(a:string,...b:string[])=>b.includes(a)
