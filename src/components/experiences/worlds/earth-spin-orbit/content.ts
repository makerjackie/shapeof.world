/** What the page says in each view. Chinese is the source; short fixed lines are translated in `experience-en-overrides`. */
import { swing, TILT } from './model'
import type { LatitudeId } from './places'

export type Line = { title: string; text: string }
type Stretch = 'near' | 'spring' | 'far' | 'autumn'
/** Which part of the year it is, from the Sun's longitude. */
export function stretchOf(lon: number): Stretch {
  if (Math.abs(swing(lon - 283)) < 25) return 'near'
  if (Math.abs(swing(lon - 103)) < 25) return 'far'
  return lon > 283 || lon < 103 ? 'spring' : 'autumn'
}

const NORTH: Record<Stretch, Line> = {
  near: { title: '离太阳最近，却在过冬天', text: '一月初，地球离太阳最近，比七月近五百万公里。可北京这时朝外歪着，阳光斜斜地照，白天也短。' },
  spring: { title: '太阳一天比一天高', text: '地轴一直朝同一边歪。地球绕到这一侧，北京就慢慢转向太阳，白天越来越长。' },
  far: { title: '离太阳最远，却是夏天', text: '七月初离得最远。可北京正朝太阳歪过去，阳光照得更直，白天有十五个小时。' },
  autumn: { title: '太阳一天比一天矮', text: '歪的方向没变，是地球绕到了另一侧。北京慢慢背过身去，白天越来越短。' },
}
const SOUTH: Record<Stretch, Line> = {
  near: { title: '一月，悉尼正在过夏天', text: '要是远近说了算，这时全世界都该热。可悉尼晒着，北京冻着。' },
  spring: { title: '悉尼入秋了', text: '同一个地球，同样的距离，两头的季节正好相反。北边白天变长，这边就变短。' },
  far: { title: '七月，悉尼正在过冬天', text: '这时候轮到南半球朝外歪。悉尼的太阳又低又短，北京正热。' },
  autumn: { title: '悉尼开春了', text: '地球绕到另一侧，南半球慢慢转向太阳，悉尼的白天越来越长。' },
}
/** Words for the year view: what the season is like here, or what the tilt has been changed into. */
export function yearLine(id: LatitudeId, lon: number, tilt: number): Line {
  if (tilt < 1.5) return {
    title: '四季没了',
    text: id === 'pole' ? '北极点的太阳一直贴着地平线打转，不升，也不落。'
      : id === 'singapore' ? '每天正午，太阳都从头顶过。这里本来就没什么四季，所以变化不大。'
        : '每天都像春分，中午的太阳总是一样高。曲线上剩下的这点起伏，才是离太阳远近造成的。',
  }
  if (tilt < TILT - 4) return { title: '四季变淡了', text: '歪得少，冬天和夏天就差得少。再扶一点，就彻底没有了。' }
  if (tilt >= 52) return { title: '躺着转', text: '天王星就是这么转的。这样一来，连北京都会有不天黑的夏天，和不天亮的冬天。' }
  if (tilt > TILT + 4) return { title: '四季更猛了', text: '歪得越多，夏天晒得越久，冬天黑得越长。' }
  if (id === 'pole') return lon < 180 ? { title: '北极点：半年白天', text: '它正朝太阳歪着，地球怎么转，太阳都不落山。要等到九月。' } : { title: '北极点：半年黑夜', text: '它正朝外歪着，地球怎么转，都照不到太阳。要等到三月。' }
  if (id === 'singapore') return { title: '一年到头差不多', text: '新加坡挨着赤道，地球往哪边歪，太阳都高高的，白天总是十二小时左右。' }
  return (id === 'sydney' ? SOUTH : NORTH)[stretchOf(lon)]
}

export type SkyDay = 'jun' | 'mar' | 'dec' | 'other'
export function skyLine(id: LatitudeId, day: SkyDay, dec: number): Line {
  if (id === 'pole') return dec > .9 ? { title: '太阳绕着你转，就是不下山', text: '影子像钟的指针一样扫一圈，长短几乎不变。' }
    : dec < -.9 ? { title: '整天都是夜里', text: '九月落下去的太阳，要到三月才回来。头顶不动的那颗，是北极星。' }
      : { title: '太阳贴着地平线转', text: '一年只有这几天，北极点能看到日出或日落。' }
  if (id === 'singapore') return { title: '太阳直直升起，直直落下', text: '挨着赤道，太阳不绕弯子，天黑得也特别快。' }
  if (id === 'sydney') return { title: '在悉尼，太阳往左走', text: '到了南半球，中午的太阳在北边。面朝它站着，它从右边升起，往左边落下。' }
  return day === 'jun' ? { title: '夏至，影子最短', text: '太阳绕了一大圈，正午几乎爬到头顶，影子缩成脚下一小团。' }
    : day === 'dec' ? { title: '冬至，影子最长', text: '太阳贴着南边低低走过。正午的影子，差不多是人的两倍长。' }
      : day === 'mar' ? { title: '这天，白天黑夜一样长', text: '太阳从正东升起，正西落下。全世界都是这样。' }
        : { title: '太阳今天走这条路', text: '一年里，它每天挪一点，总在夏至和冬至这两条弧线中间。' }
}
export const eightLine = (id: LatitudeId): Line => id === 'pole'
  ? { title: '半个 8 字，埋在地平线下', text: '三月升起，九月落下。在北极点，一年只天亮一次。' }
  : { title: '每天同一时刻拍一张，拍出一个 8', text: '上下这么长，是地轴歪出来的。左右的胖瘦，是太阳有时走快、有时走慢。' }
