import type { ExperienceTextTranslator as Tx } from '~/i18n/experience'
import { flight } from './model'
import { actionAt, COUNT, type Moment } from './story'

function unfolding(tx: Tx, t: number) {
  const actions = {
    solar: tx('先展开太阳能板'),
    antenna: tx('转出天线'),
    forward: tx('放下前托架'),
    aft: tx('再放下后托架'),
    tower: tx('把镜子抬高'),
    flap: tx('打开平衡翼'),
    covers: tx('卷起保护罩'),
    portBoom: tx('先撑开半边伞'),
    starboardBoom: tx('撑开一个网球场'),
    layer1: tx('拉紧第一层膜'),
    layer2: tx('拉紧第二层膜'),
    layer3: tx('拉紧第三层膜'),
    layer4: tx('拉紧第四层膜'),
    layer5: tx('拉紧最后一层膜'),
    tripod: tx('架起副镜'),
    radiator: tx('打开散热器'),
    portWing: tx('合上一侧的镜子'),
    starboardWing: tx('另一侧也合上'),
    complete: tx('十八块拼成一面镜'),
  }
  return actions[actionAt(t)]
}

export function caption(tx: Tx, { step, t }: Moment) {
  const done = t === 1
  const day = flight(t).day
  const dayText = day === 0 ? tx('发射当天') : tx('发射后第 {n} 天').replace('{n}', String(day))
  const action = done ? tx('拖动分开整流罩') : tx('拖动合上整流罩')
  const dots = tx('已对齐 {n} 块').replace('{n}', String(Math.floor(t * COUNT)))
  switch (step) {
    case 'pack':
      return {
        title: tx('六米半的镜子，怎么塞进火箭？'),
        text: tx('火箭里留给韦布的空间，只有 4.57 米宽。'),
        hint: action + ' · ' + tx('装配示意'),
        action,
      }
    case 'unfold':
      return { title: unfolding(tx, t), text: tx('往右拖展开，往左拖折回。'), note: dayText, action: tx('展开进度') }
    case 'heat':
      return {
        title: done ? tx('一面煎蛋，一面冻空气') : tx('为什么要撑五层伞？'),
        text: done
          ? tx('热从层间散去。按地面气压，冷面能冻住氮和氧。')
          : tx('韦布看红外光。镜子太热，发出的红外光就会盖过微弱的星光。'),
        hint: t > 0.144 ? tx('层距放大 · 温度为模型极值') : tx('上拖拉开五层膜 · 层距放大'),
        action: tx('拉开遮阳膜'),
      }
    case 'wings':
      return {
        title: done ? tx('六米半，一块不少') : tx('把两翼转到正面'),
        text: done
          ? tx('十八块镜片拼齐了。它们看到的星星能重合吗？')
          : tx('发射时，两翼各折起三块镜片。拖动镜翼，先合一边，再合另一边。'),
        action: tx('合上镜翼'),
      }
    case 'focus':
      return {
        title: done ? tx('十八束光合成一点') : tx('一颗星，十八个像'),
        text: done
          ? tx('星像重合后，还得微调镜片的前后位置，让光波的波峰也对齐。')
          : tx('十八块镜片看同一颗星。顺时针拧一格，让一个星像归位。'),
        hint: done ? tx('反拧，拆开星光') : dots,
        action: tx('转动调焦环'),
        status: dots,
      }
    case 'infrared':
      return {
        title: t > 0.725 ? tx('原来藏着这么多星') : tx('尘柱后面有什么？'),
        text:
          t > 0.725
            ? tx('近红外光能穿过一部分尘埃。刚才看不见的星星露出来了。')
            : tx('向左拖，换用韦布的近红外相机看创生之柱。'),
        action: tx('移动两张照片的分界'),
      }
    case 'deep':
      if (t >= 0.676)
        return {
          title: tx('光走了131亿年'),
          text: tx('韦布离地球约 150 万公里。宇航员还去不了那里修它。'),
          hint: tx('距离按比例，大小放大'),
          action: tx('回到深场'),
        }
      if (t > 0)
        return {
          title: tx('光走了131亿年'),
          text: tx('这束光从那座星系出发时，太阳还没诞生。'),
          hint: tx('光路示意'),
          action: tx('追随星光'),
        }
      return {
        title: tx('这个红点有多远？'),
        text: tx('这是韦布的第一张深场照片。点一下圈里的红色星系。'),
        hint: tx('圈内放大'),
        action: tx('点亮红色星系'),
      }
  }
}
