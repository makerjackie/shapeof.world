import { Explain } from '~/components/experiences/world-ui'
import { partsShare, protonMassParts, weightSources } from './weight-model'

/** How the number on the scale was worked out, what was left out, and who says so. */
export function Facts({ en, onClose }: { en: boolean; onClose: () => void }) {
  const say = (zh: string, english: string) => en ? english : zh, share = (partsShare * 100).toFixed(1)
  const parts: [string, number][] = [
    [say('胶子场的能量', 'Energy of the gluon field'), protonMassParts.gluonEnergy], [say('夸克运动的能量', 'Energy of the moving quarks'), protonMassParts.quarkEnergy],
    [say('强力自带的量子效应', 'A quantum effect of the strong force'), protonMassParts.anomaly], [say('跟夸克质量有关的', 'Tied to the mass of quarks'), protonMassParts.quarkMass],
  ]
  return (
    <Explain title={say('0.67 公斤是怎么算的', 'Where 0.67 kg comes from')} closeLabel={say('关闭', 'Close')} onClose={onClose}>
      <div className="smw-facts">
        <p>{say(`按成年人身体的平均成分算：把每个质子、中子里的三颗夸克，还有所有电子，一颗颗单独称，再加起来，大约占体重的 ${share}%。60 公斤里，就是 0.67 公斤。`, `Take the average make-up of an adult body. Weigh the three quarks of every proton and neutron, and every electron, one at a time, and add them up. It comes to about ${share}% of the body: 0.67 kg out of 60.`)}</p>
        <p>{say('夸克和电子有质量，来自希格斯场，只是很小。重量也是真的：能量有多少，秤上就有多重。', 'Quarks and electrons do have mass, which they get from the Higgs field. It is just very small. And the weight is real: energy presses on a scale like anything else.')}</p>
        <h3>{say('一个质子的质量，分成四份', 'The mass of one proton, in four parts')}</h3>
        <ul>{parts.map(([name, percent]) => <li key={name}><i style={{ width: `${percent / 36 * 100}%` }} /><span>{name}</span><b>{percent}%</b></li>)}</ul>
        <p>{say('这是 2018 年用超级计算机算出来的，误差有几个百分点。最后一份是 9%，不是 1%，因为质子里还不断冒出成对的夸克，又很快消失，它们也算在里面。就算夸克的质量全变成零，质子也还剩九成以上。', 'A supercomputer result from 2018, good to within a few points. The last part is 9% and not 1% because pairs of quarks keep appearing and vanishing inside a proton, and they count too. If quarks had no mass at all, a proton would still keep more than nine tenths of its own.')}</p>
        <p>{say('真要把能量拿走，质子就散了，也没人能把夸克单独拿出来称。所以那一步只能设想。', 'Take the energy out for real and there is no proton any more, and nobody can put a single quark on a scale. That step can only be imagined.')}</p>
        <p className="smw-links">{weightSources.map(s => <a key={s.url} href={s.url} target="_blank" rel="noreferrer">{s.label}</a>)}</p>
      </div>
    </Explain>
  )
}
