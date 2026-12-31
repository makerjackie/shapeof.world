import { useExperienceI18n } from '~/i18n/experience'
import { letters } from './collection'
import { digit } from './Dials'
import { KNOBS } from './model'
import { personal, type Visit } from './story'

const formulas = {
  lorenz: ['ẋ = σ(y − x)', 'ẏ = x(ρ − z) − y', 'ż = xy − βz'],
  rossler: ['ẋ = −y − z', 'ẏ = x + ay', 'ż = b + z(x − c)'],
  chua: ['ẋ = α(y − x − g(x))', 'ẏ = x − y + z', 'ż = −βy'],
  thomas: ['ẋ = sin y − b₁x', 'ẏ = sin z − b₂y', 'ż = sin x − b₃z'],
  wang: ['ẋ = ax + yz', 'ẏ = bx − 0.4y − xz', 'ż = −dz − xy'],
}

export function Notes({ visit: { view, shape, rules, z } }: { visit: Visit }) {
  const tx = useExperienceI18n()
  const caption = {
    lorenz: tx('1963 年，洛伦兹用三个数描述受热流体的翻滚。一粒灰的位置，代表这三个数此刻的值。'),
    rossler: tx('勒斯勒只让两个变量在一处相乘。灰先绕成盘，再从一侧翻回来。'),
    chua: tx('蔡氏电路里有一只非线性电阻。这里的三个数来自两个电压和一个电流。'),
    thomas: tx('三个量首尾相接。原来的三项阻尼相等，转旋钮后可以各不相同。'),
    wang: tx('王增会和同事研究用几项就能得到四翼。这里的 d 调整第三个量衰减的快慢。'),
  }
  return <>
    <p>{caption[shape]}</p>
    {formulas[shape].map(f => <code key={f}>{f}</code>)}
    {shape === 'chua' && <code>g(x) = −5x/7 + ½(m₀ + 5/7)(|x + 1| − |x − 1|)</code>}
    <p>{KNOBS.map(k => letters[shape][k] + ' = ' + digit(rules[k])).join('　')}</p>
    {shape === 'lorenz' && <p>{tx('按开场的设定，许多不同的起点都会靠近同一只蝴蝶。它叫奇异吸引子。')}</p>}
    {view === 'one' && <p>{tx('每当 z 升到顶点，就看 x 在左还是在右。只记录你猜过的圈。')}</p>}
    {view === 'slice' && <p>{tx('玻璃只记录向上穿过的点。放大镜对准右边一支，沿原方程加密取样。两轴等比放大，倍率以玻璃上圆圈处的横向长度为准。')} z = {+z.toFixed(3)}</p>}
    {view === 'dial' && <p>{tx('左、中、右分别调 σ、ρ、β，刻度不等距。拧动时重新放开灰，先快进，再放慢。')}</p>}
    {personal(view) && <p>{tx('名字由方程和三个旋钮的位置决定。分享会带上方程和参数。')}</p>}
    <small>{tx('圆屋、光和放大的灰都是示意。轨迹现场计算，显示的粒数随设备而变。')}</small>
  </>
}
