import { useExperienceI18n } from '~/i18n/experience'
import type { Atlas, Origin } from './atlas-file'
import { useWords } from './english'
import { ORIGIN_TINT } from './paint'

const OPENSTAX = 'https://openstax.org/books/anatomy-and-physiology-2e/pages/1-introduction'
/** Who made what, in plain words. The full list of changes is in SOURCE.md and in the field notes. */
const SOURCES = [
  { title: '他的身体', text: 'BodyParts3D 4.0，日本生命科学数据库中心。以一位成年男性的磁共振扫描为底，再按解剖图修订。肺换成了人类参考图谱里另一位男性的肺，放进这副胸腔。', url: 'https://dbarchive.biosciencedbc.jp/en/bodyparts3d/desc.html' },
  { title: '她的皮肤和内脏', text: '人类参考图谱 HRA 女性身体 1.10 版，由美国国立卫生研究院资助的 HuBMAP 项目发布，以可视人女性的数据为底建成。', url: 'https://lod.humanatlas.io/ref-organ/united-female/latest' },
  { title: '她的骨头', text: 'BoneHub 从可视人女性的 CT 里分出来的骨头。她去世时 59 岁，遗体捐给了科学。原来是躺着的，这里转成站姿；右臂没扫全，用左臂镜像补上。', url: 'https://huggingface.co/datasets/BoneHub/visible-human-3d-models' },
  { title: '她的肌肉和四肢血管', text: '我们没找到能自由使用的完整女性数据。这里借用男性的，按她的骨头、皮肤和内脏调整过。看位置可以，别用来比较大小。', url: 'https://doi.org/10.1093/nar/gkn613' },
  { title: '文字里的数字', text: '查自 OpenStax《解剖学与生理学》第 2 版：第 5、7、8、10、11、13、14、18 到 23、25、27、28 章。只有大脑皮层的面积用了更准的实测：Van Essen 等，2012。', url: OPENSTAX },
  { title: '许可和署名', text: 'BodyParts3D，© The Database Center for Life Science。Human Reference Atlas 女性和男性 1.10 版，Kristen Browne、Heidi Schlehlein，HuBMAP。BoneHub，Visible Human 3D Bone Models。三套都按 CC BY 4.0 使用，都改动过：转了姿势，调整了形状，上了颜色。全部摊开的排法来自 ashemag/human-atlas，MIT 许可。', url: 'https://creativecommons.org/licenses/by/4.0/', link: '查看许可' },
] as const
const ORIGIN_NAME: Record<Origin, string> = { own: '这副身体自己的数据', moved: '自己的数据，转过姿势', mirrored: '用另一侧镜像补上', bent: '借自另一个人，按身形调整', drawn: '本页画的：衣服、头发、眉毛' }
export function SourceList({ audit, onAudit, counts, bodies }: { audit: boolean; onAudit: () => void; counts: Record<Origin, number>; bodies: readonly Atlas[] }) {
  const tx = useWords(useExperienceI18n())
  return <div className="ha-sources">
    <button type="button" className="ha-switch" aria-pressed={audit} onClick={onAudit}><i aria-hidden="true" />{tx('在身体上标出借来的部分')}</button>
    {audit && bodies.length > 0 && <ul className="ha-legend">{(Object.keys(ORIGIN_NAME) as Origin[]).map((o, i) => counts[o] > 0 && <li key={o}><i style={{ background: ORIGIN_TINT[i] }} />{tx(ORIGIN_NAME[o])}<small>{counts[o]}</small></li>)}</ul>}
    {SOURCES.map(s => <section key={s.title}><h4>{tx(s.title)}</h4><p>{tx(s.text)}</p><a href={s.url} target="_blank" rel="noreferrer">{tx('link' in s ? s.link : '查看来源')}</a></section>)}
    <section><h4>{tx('没有画的')}</h4><p>{tx('多数脸部肌肉、腹直肌和腹部深层的肌肉、甲状腺、四肢的神经、网膜和女性的尿道。颜色和纹理是画上去的，血管里的光、心跳和呼吸是示意。')}</p></section>
    <section><h4>{tx('怎么看待它')}</h4><p>{tx('这是两副参照模型，不代表所有人，也不能用来看病。每个人的身体都有些不一样。')}</p></section>
  </div>
}
