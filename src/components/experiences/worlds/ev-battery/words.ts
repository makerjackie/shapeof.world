/** The short caption changes with the experiment. Longer assumptions and links live in the question cards. */
import type { Live } from './lab'
import { charging, powerAt, push, FULL_KW, type Thief } from './model'

export type Words = { title: string; text: string }
export type Page = Words & { source?: string; url?: string }

export function insideWords(l:Live): Words {
  const { deep, temp, pedal } = l
  if (deep < .15) return { title:'掀开车身', text:'拖动剖面，看看座椅下的电池包。' }
  if (deep < .36) return { title:'地板下有 4,224 节电芯', text:'每组 44 节并联，再把 96 组串起来。' }
  if (deep < .47) return { title:'抽出一节电芯', text:'直径 21 毫米，高 70 毫米。拖动滑杆切开外壳。' }
  if (deep < .77) return { title:'79 厘米，卷成 19 圈', text:'卷绕让两片电极在小小的圆筒里大面积相对。' }
  if (deep < .921) return { title:'五层约 0.2 毫米', text:'多孔的隔膜隔开电极，锂离子可以穿过孔里的电解液。' }
  if (pedal && push(FULL_KW,temp).held) return { title:'电压触及下限', text:'单节降到 2.5 伏，模型开始限功率。把电芯调暖再试。' }
  if (pedal) return { title:'功率跟上了', text:'橙色锂离子穿过隔膜，电子沿外电路流过电机。' }
  if (temp < 0) return { title:'冷电芯能给出多少功率？', text:'按住踏板请求 250 千瓦，留意电压曲线。' }
  return { title:'温度改变了电阻', text:'同样踩到底，暖电芯的电压降更小。' }
}

export function chargeWords(l:Live):Words {
  const result = charging(powerAt(l.power),l.chargingTemp,l.limit)
  if (!l.limit && l.metal > .14 && result.stuck <= .04) {
    return { title:'沉积物仍在', text:'减小电流后，这份样本保留已有沉积。重新选择析锂模型可换新样本。' }
  }
  if (!l.limit && result.stuck > .04) {
    return l.metal > .14
      ? { title:'石墨表面析出金属锂', text:'银色沉积物是放大的示意，部分锂可能失去活性。' }
      : { title:'锂来不及嵌入石墨', text:'在这个独立的电芯模型里，观察银色的金属锂。' }
  }
  if (!l.limit) return { title:'单独观察析锂', text:'独立的电芯模型不设限流。调高功率，观察石墨表面。' }
  if (l.chargeHeld && l.warmed && l.chargingTemp < 34.9) {
    return { title:'预热暂停在分享时刻', text:'继续预热，比较同一充电请求下的接收功率。' }
  }
  if (l.warmed && l.chargingTemp < 34.9) return { title:'给另一组电芯预热', text:'温度升高时，控制器逐步放宽功率限制。' }
  if (l.warmed) return { title:'预热后再充电', text:'比较同一充电请求下的实际功率。计时不含预热。' }
  return result.capped
    ? { title:'车限制了充电功率', text:'充电桩能给得更多，冷电池只能接收一部分。' }
    : { title:'冷车能充多快？', text:'电池在零下 10 度。把充电请求从 7 千瓦调到 160 千瓦。' }
}

export const thiefNames: Record<Thief,string> = { heat:'暖气', battery:'电池', air:'风阻', tyres:'轮胎' }
export const helpNames = { plug:'插电预热', seats:'座椅', pump:'热泵' } as const

export const nightPages: Page[] = [
  { title:'车厢先冷，电池慢一些', text:'假设停车前车厢 21°C、电池 20°C。关掉加热后，两者向室外温度靠近。整包电池的热容量更大，在这个模型里降温更慢。高温时从室外温度起算。', source:'停车时的电池温度模型（2024）', url:'https://www.mdpi.com/2032-6653/15/6/268' },
  { title:'停车消耗了多少电？', text:'这里忽略待机、主动保温和自放电，停车时电量不变。低温会减少暂时可用的能量，出发后加热车厢和电池也要用电。' },
  { title:'一辆虚构的车', text:'电池标称 76 千瓦时，整车约 2 吨。车灯、透视颜色和雪景辅助观察，不计入停车耗电。续航取满电出发、时速 100 公里的估算值。' },
]

export const thiefPages: Record<Thief,Page> = {
  heat: { title:'车厢供暖', text:'车内外温差越大，维持舒适温度就需要越多热量。每小时都在供暖，走得慢时，每公里分到的耗电更多。', source:'Steinstraeter 等（2021）：冬天的路测',url:'https://www.mdpi.com/2032-6653/12/3/115' },
  battery: { title:'电池自己也要加热', text:'低温下内阻增大，可用能量减少，制动回收也受限。这里还计入了加热电池用的电。' },
  air: { title:'冷空气密度更大', text:'同一气压下，零下 20°C 的空气密度比 25°C 高约 18%。高速行驶时，这部分风阻更显著。' },
  tyres: { title:'轮胎滚动阻力', text:'模型用气温近似滚动阻力的变化。胎压、轮胎材料和行驶后升温都会影响实际结果，这部分误差较大。', source:'Wang 等（2025）：低温下的轮胎',url:'https://pmc.ncbi.nlm.nih.gov/articles/PMC12749781/' },
}

export const milesPages:Page[] = [
  { title:'真车也少这么多吗？', text:'美国汽车协会测试了 5 辆电动车。在约零下 7 度的试验里，开暖气平均少跑 41%，关暖气少跑 12%。具体车型差异很大。',source:'AAA：电动车续航测试（2019）',url:'https://newsroom.aaa.com/wp-content/uploads/2019/06/AAA-Electric-Vehicle-Range-Testing-Report.pdf' },
  { title:'彩色虚线怎么算？', text:'把同一路况下 25°C 的满电续航当作终点。依次加入供暖、电池、风阻、轮胎四个因素，取所有顺序的平均影响。公里数四舍五入后可能相差 1 公里。' },
  { title:'插电预热也要用电', text:'这里用外接电把冷电池升到 20°C，车厢升到设定温度。预热电量另计。市区按平均时速 30 公里估算，高速按 100 公里估算。' },
]

export const heatPages:Page[] = [
  { title:'热泵从哪里取热？', text:'制冷剂在车外换热器吸热，压缩机消耗电能让它升温。它在车内放热，经膨胀阀降压，再回到车外。蓝色代表冷侧，橙色代表热侧。' },
  { title:'为什么特别冷时省得少？', text:'同样用一度电，热泵在寒冷环境下能搬进车内的热量通常更少。这辆虚构的车还考虑了辅助电加热，效果随车型和工况改变。',source:'热泵与电阻供暖对比试验（2026）',url:'https://www.mdpi.com/2032-6653/17/4/168' },
  { title:'保持同样的比较条件', text:'保持车厢 21°C，比较电阻供暖和热泵。选择座椅加热时，车厢目标改为 16°C，并额外计入 120 瓦。页面显示稳态功率，续航还计入冷启动。' },
]

export const insidePages: Page[] = [
  { title:'一节电芯的厚度', text:'铜箔、石墨、隔膜、正极涂层和铝箔合计 200.8 微米。真实卷绕时，两面都有涂层，画面取其中一对电极。', source:'Chen 等的 21700 电芯参数（2020）',url:'https://iopscience.iop.org/article/10.1149/1945-7111/ab9050' },
  { title:'锂移动多远？', text:'从石墨涂层中间到正极涂层中间，约 92 微米。按额定容量换算，整包充放一次涉及约 5.5 千克锂。' },
  { title:'如何看放大图？', text:'离子、电子和孔隙按示意放大。单节电压按 60% 电量估算，2.5 伏是本模型的下限。以下温度和功率都用于观察原理。' },
]

export const recoveryPages: Page[] = [
  { title:'车轮的功率去了哪里？', text:'固定制动请求，取车轮制动功率最大的时刻。电机经逆变器给电池充电。接收受限时，刹车盘补上更多制动力。灰色部分是转换损耗和由回收供给的辅助用电。' },
  { title:'冷电池和近满电有什么不同？', text:'低温时，锂离子进入石墨更慢。近满电时，电芯电压余量更小。过热也会限流。把此刻的电机上限乘以下面两个比例，得到车轮发电制动的上限。轻踩时可能用不到这个上限。', source:'车辆手册中的回收限制', url:'https://www.tesla.com/ownersmanual/modely/en_us/GUID-3DFFB071-C0F6-474D-8A45-17BE1A006365.html' },
  { title:'看瞬间，也看整段路', text:'滑杆设定 75.1 千瓦时电池的起点。Wh 累计全程储入的能量，先求差再四舍五入。kW 和 A 显示制动峰值时的功率和充入电流。车轮慢放 20 倍，盘面越亮，摩擦制动占比越高。' },
  { title:'电流为零，为什么还有橙色粒子？', text:'橙色粒子示意锂离子。电量越高，留在石墨里的越多。蓝色光点只显示回充时的电子流。没有充入电流时，蓝点熄灭，电极中仍有锂。粒子数量与速度都不按比例。' },
]

export const chargePages: Page[] = [
  { title:'为什么冷车充得慢？', text:'电池管理系统通常会按温度、电压和电量调节功率。这里借一类厚电极电芯的数据估算，零度以下是外推值，不是车辆充电参数。',source:'Yang 等（2018）：先加热再快充',url:'https://pmc.ncbi.nlm.nih.gov/articles/PMC6048525/' },
  { title:'析锂会怎样？', text:'充电时锂离子要嵌入石墨。低温或电流过大时，部分锂可能沉积成金属，造成容量损失。模型放大了这些沉积物，不预测损伤程度。',source:'Chen 等（2025）：低温下的析锂',url:'https://pmc.ncbi.nlm.nih.gov/articles/PMC12051203/' },
  { title:'时间怎么估算？', text:'把 76 千瓦时的 70% 除以当前功率，得到 10% 到 80% 的恒功率时间。实际充电曲线会变化。预热比较使用新样本，不表示升温能修复受损电芯。' },
]
