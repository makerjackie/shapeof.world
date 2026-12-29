import { CaretRight } from '@phosphor-icons/react'
import type { ExperienceTextTranslator } from '~/i18n/experience'
import type { Visit } from './visits'

export function Itinerary({ tx, choose }: { tx: ExperienceTextTranslator; choose: (visit: Visit) => void }) {
  const rows: [Visit, string, string][] = [
    ['birth', tx('我出生那晚'), tx('选个日期和地点，回到那晚九点。')],
    ['sydney', tx('悉尼'), tx('去南半球找猎户座。')],
    ['tromso', tx('特罗姆瑟'), tx('十二月，正午的极夜。')],
    ['padua', tx('帕多瓦'), tx('1610 年，和伽利略一起看木星。')],
    ['quito', tx('基多'), tx('到赤道附近看星星升起。')],
  ]
  return (
    <div className="night-trips">
      {rows.map(([id, name, hint]) => (
        <button type="button" key={id} data-visit={id} onClick={() => choose(id)}>
          <span>{name}<small>{hint}</small></span>
          <CaretRight aria-hidden="true" />
        </button>
      ))}
    </div>
  )
}

export function visitLine(id: Visit, tx: ExperienceTextTranslator) {
  switch (id) {
    case 'birth':
      return tx('这是你出生那晚，头顶的天')
    case 'sydney':
      return tx('到了悉尼，猎户座倒过来了。')
    case 'tromso':
      return tx('正午了。今天太阳不会升起。')
    case 'padua':
      return tx('这就是伽利略那晚看的木星。')
    case 'quito':
      return tx('赤道附近，星星几乎直上直下。')
  }
}
