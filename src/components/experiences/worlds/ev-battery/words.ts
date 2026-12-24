/** What is said in each view. English is in the dictionary. */
import { type Thief, type Way } from './model'

export type Words = { title: string; text: string }
export type Page = Words & { source?: string; url?: string }

/** The night, by how cold it is. */
export function nightWords(temp: number): Words {
  return temp >= 17 ? { title: '不冷不热，跑得最远', text: '暖气不用开，电池也舒服。这台车充满能跑五百多公里。' }
    : temp >= 6 ? { title: '有点凉，开始开暖气了', text: '汽油车的暖气是发动机烧剩的热，白捡的。电动车没有这份热，暖气也得吃电。' }
      : temp >= -4 ? { title: '快结冰了', text: '前挡风开始起霜，电池里的液体也开始变稠。' }
        : temp >= -13 ? { title: '电池冻得迈不开腿', text: '里面的锂离子还在，只是挪不动了。车先花一份电，把电池自己烘热。' }
          : { title: '电没有少，是冻得出不来', text: '在外面冻一夜，电几乎没丢。只是冷的时候倒不出来，还得分一大份去暖车里的人。' }
}

export const milesWords: Record<Way, Words> = {
  fast: { title: '少掉的 {n} 公里，去哪了？', text: '亮着的开得到，虚线开不到了。点一段看看。' },
  city: { title: '堵在城里，少了 {n} 公里', text: '开得慢，路上待得久，暖气就得一直开着。' },
}
export const mildWords: Words = { title: '这个天气，一路开到底', text: '把温度往下拖，看路是怎么一段一段被拿走的。' }
export const thiefNames: Record<Thief, string> = { heat: '暖气', battery: '电池', air: '空气', tyres: '轮胎' }
export const thiefPages: Record<Thief, Page> = {
  heat: { title: '暖气拿走的', text: '汽油车有一颗发烫的发动机，冬天的暖气是白捡的。电机很省，没多少热可以捡，每一口暖风都得从电池里掏。', source: 'Steinstraeter 等（2021）：冬天的路测', url: 'https://www.mdpi.com/2032-6653/12/3/115' },
  battery: { title: '电池扣下的', text: '液体变稠，锂离子挪不动，电压早早掉到底，车只好当它没电了。剩下的那些，天暖了还在。冷电池也不敢收刹车时发的电，又少一截。', source: 'Steinstraeter 等（2021）：冬天的路测', url: 'https://www.mdpi.com/2032-6653/12/3/115' },
  air: { title: '冷空气更厚', text: '零下 20 度的空气，比 25 度时重 18%。开得越快，推开它越费劲。所以它在高速上拿得多，在城里几乎不拿。' },
  tyres: { title: '轮胎冻硬了', text: '橡胶一冷就变硬，每滚一圈都要多揉它一下。开上一阵子，它自己会热起来。', source: 'Wang 等（2025）：低温下的轮胎', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC12749781/' },
}
export const helpNames = { plug: '插着枪热车', seats: '座椅加热', pump: '热泵空调' } as const
export const milesPages: Page[] = [
  { title: '真车也少这么多吗？', text: '美国汽车协会把 5 台电动车关进零下 7 度的房间，开着暖气跑，平均少跑 41%。不开暖气，只少 12%。这台虚构的车就是照着它调的。', source: 'AAA：电动车续航测试（2019）', url: 'https://www.aaa.com/AAA/common/AAR/files/AAA-Electric-Vehicle-Range-Testing-Report.pdf' },
  { title: '在真的冰天雪地里呢？', text: '2025 年冬天，32 台电动车在零下 25 到零下 10 度里开到没电，平均只跑出标称的 42%。标称里程本来就写得偏多，所以看上去更惨。', source: '汽车之家冬季测试（36 氪）', url: 'https://eu.36kr.com/zh/p/3617975386653955' },
  { title: '磷酸铁锂是不是更怕冷？', text: '光看电芯，是的。可装上车以后，差别就没了：同一场测试里，磷酸铁锂的车跑出标称的 42.0%，三元锂的是 41.6%。', source: '汽车之家冬季测试（36 氪）', url: 'https://eu.36kr.com/zh/p/3617975386653955' },
  { title: '汽油车冬天就不费吗？', text: '也费，只是少一些。零下 7 度时，混动车每升油少跑 23%，电动车少跑 39%。', source: 'AAA：电动车和混动车（2026）', url: 'https://newsroom.aaa.com/wp-content/uploads/2026/04/Research-Report_EV-vs-Hybrid-Efficiency_17-Apr-26_FINAL_HQ-2-1.pdf' },
]

/** The dive, by how far in. */
export function insideWords(deep: number, temp: number, pedal: boolean, held: boolean): Words {
  if (deep < 0.2) return { title: '掀开车壳', text: '人坐在电池上面。整块地板都是它。' }
  if (deep < 0.42) return { title: '地板下面，4224 节电池', text: '每一节都比五号电池大一圈，紧紧挨着站好。抽一节出来看看。' }
  if (deep < 0.72) return { title: '里面是一卷薄片', text: '一条 79 厘米长的薄片，卷了十九圈。摊开来卷上去，为的是让两边挨得又近，地方又大。' }
  if (deep < 0.9) return { title: '五层，加起来两张纸那么厚', text: '左边是石墨，右边是装锂的正极，当中隔着一层全是小孔的薄膜。' }
  if (pedal && held) return { title: '踩到底，它也给不出来', text: '你要 250 千瓦，它只拿得出 {n}。再多要，电压就掉过红线，车只好自己收着点。' }
  if (pedal) return { title: '一脚下去，全都动起来', text: '要多少电，就得有多少锂离子赶路。松开脚，它们就慢下来。' }
  if (temp < 0) return { title: '冻得走不动', text: '液体变稠了，锂离子还裹着一身液体，进门前得先脱掉。越冷，脱得越慢。' }
  return { title: '锂走里面，电子走外面', text: '橙色的锂离子穿过液体搬家。电子过不去，只能从外面的线绕一圈，顺路推了一把轮子。' }
}
export const insidePages: Page[] = [
  { title: '开完一整箱电，搬了多少锂？', text: '5.5 公斤。它们从石墨那边挪到对面，每一颗只走了一根头发丝那么远。充电的时候，再原路搬回去。' },
  { title: '绕了一圈的电子有多重？', text: '全部加起来四毫克半，也就是一两粒芝麻。就靠这么点东西，把两吨重的车推出去五百公里。' },
  { title: '为什么用石墨？', text: '石墨是一层一层的，像一摞扑克牌，锂正好躲在牌缝里，六个碳原子管一个锂。给这种电池打下底子的三个人，拿了 2019 年的诺贝尔化学奖。', source: '诺贝尔奖：2019 年化学奖', url: 'https://www.nobelprize.org/prizes/chemistry/2019/popular-information/' },
  { title: '这里画的，哪些是真的？', text: '每一层的厚度是真尺寸。最后这一幕里，原子的大小和远近是示意，真的要小得多、密得多。锂离子走多快、电压掉多少，跟着温度和油门现算。' },
]

export function chargeWords(stuck: number, warmed: boolean, metal: number, power: number): Words {
  if (stuck > 0.04 && metal > 0.3) return { title: '进不去的锂，结成了金属霜', text: '锂离子来得太快，石墨的门又冻得开不利索，只好堆在门口变成金属。结了霜的锂，有一些再也回不来，电池就少一点。' }
  if (stuck > 0.04) return { title: '门口堵住了', text: '冷的时候，锂离子钻进石墨特别慢。后面的还在往里冲。' }
  if (warmed) return { title: '先捂热，门就开了', text: '同样是快充，电池热起来以后，锂离子一个个钻进石墨，不堵也不结霜。' }
  if (power < 0.12) return { title: '慢慢充，不着急', text: '来一个，进一个。家里的慢充，一个晚上刚刚好。' }
  return { title: '充电，就是把锂搬回来', text: '锂离子穿过薄膜，钻回石墨的夹层里。往右拖，充快一点。' }
}
export const chargePages: Page[] = [
  { title: '真车会这样吗？', text: '不会让你这样。车上的电脑知道电池多冷，会先给它加热，再慢慢放开电流，所以冬天快充总要等一会儿。这里把这道保护关掉了，好让你看见它在防什么。', source: 'Yang 等（2018）：先加热再快充', url: 'https://www.pnas.org/doi/10.1073/pnas.1807115115' },
  { title: '霜长大了会怎样？', text: '有些会断在半路，再也接不上电，电池装的电就少了。一直长下去，还可能扎穿中间那层薄膜，两边碰在一起，短路。', source: 'Chen 等（2025）：低温下的析锂', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC12051203/' },
  { title: '冬天开电动车，怎么省一点？', text: '出门前插着充电枪，把车和电池先热好，用的是墙上的电。上路后多用座椅加热，暖风调低一点。能停进车库，就别停在外面过夜。', source: '美国落基山国家实验室（2026）', url: 'https://docs.nlr.gov/docs/fy26osti/99618.pdf' },
]
