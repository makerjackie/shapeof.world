import { Explain } from '~/components/experiences/world-ui'
import { useExperienceI18n } from '~/i18n/experience'

export function ModelNotes({ gpu, onClose }: { gpu: boolean; onClose(): void }) {
  const tx = useExperienceI18n()
  return <Explain title={tx('哪些是算出来的，哪些是示意')} closeLabel={tx('关闭')} onClose={onClose}>
    <h3>{tx('算出来的')}</h3>
    <p>{tx('火焰的形状、温度、空气、碳粒和火星的去向，都在你的设备上一格一格算出来。格子大约四厘米，所以很小的火舌会混得太快。')}</p>
    <p>{tx('风、盖子和水会改掉这些格子里的空气和热量，火焰自己作出反应。')}</p>
    <h3>{tx('示意的')}</h3>
    <p>{tx('木柴里面没有算。冒烟、起火、盖灭、浇凉的快慢是照资料里的先后顺序编排的，比真实快得多。')}</p>
    <p>{tx('“拿走碳粒”是个假想实验。蓝光调亮过。水滴、炭的明暗、树林和星空只为好看。')}</p>
    <p>{tx('切面上的读数是模拟值，不是实测。亮度还取决于视线穿过多厚的火焰。')}</p>
    {gpu && <p>{tx('现在用的是精细网格。它不画添上的木柴、盖子和水。')}</p>}
    <a href="https://github.com/Leonxlnx/procedural-fire/tree/95ab0a9003e20f1b0a5556ac14b401dfa0a37596" target="_blank" rel="noreferrer">Leon Lin · procedural-fire · MIT</a>
  </Explain>
}
