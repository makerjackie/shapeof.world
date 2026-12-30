import { useCallback, useEffect, useRef, useState } from 'react'
import {
  ArrowCounterClockwise,
  Footprints,
  Info,
  Path,
  Spiral,
  Tree,
  UsersThree,
  Waves,
  Wind,
} from '@phosphor-icons/react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { useIncomingShareState, useShareableState, useShareCapture } from '~/components/experiences/useShareableState'
import {
  Card,
  Hint,
  StepBar,
  Tabs,
  Tool,
  Tools,
  WorldStage,
  WorldTitle,
  type Step,
} from '~/components/experiences/world-kit'
import { useExperienceI18n } from '~/i18n/experience'
import { result, THRESHOLDS, TRIALS, type Quorum } from './decision'
import { shots, timing, type Shot } from './model'
import { meeting, readView, share, type View } from './progress'
import { Orchard } from './scene'
import { Sound } from './sound'
import { LITRES } from './walk'
import './styles/swarm.css'

const icons = [Tree, Wind, Footprints, Path, Spiral, UsersThree, Waves]
const seconds = [6, 13, 6, 7, 7, 11, 19]

function Notes({ shot, close }: { shot: Shot; close: () => void }) {
  const tx = useExperienceI18n()
  const explain = {
    cluster: tx('一万只是这群蜂的大致数量。这里可以拨开表层看里面，遇到真蜂群请保持距离。'),
    scout: tx('侦察蜂会飞出很远去找住处。这段路缩短了，蜜蜂也放大了。'),
    measure: tx('这是树洞剖面。走过内壁有助于估计大小，暖光帮你记住走过的地方。升数是这个模型的容积。'),
    dance: tx('树和太阳只表示方位。看直跑偏离正上方多少，出发时就偏离太阳方向多少。每一趟都略有不同。'),
    vote: tx(
      '研究者用漆点认出侦察蜂。这里用两种颜色标出它们看过的洞，每次对调两个洞口的大小。舞蹈会衰减，另一边的蜂也会发信号让舞者停下。',
    ),
    quorum: tx(
      '同一个树洞内外同时有约二三十只侦察蜂，就可能有蜂回去鸣管，催同伴预热。这时可能还有蜂在为别处跳舞。换个门槛，比较同一批模拟的快慢和误选次数。等待和预热都加快了。',
    ),
    flight: tx('实际起飞约需一分钟。这里把时间缩短、蜜蜂放大了，短影标出快飞带路的侦察蜂。'),
  }
  return (
    <Card title={tx('画面里的细节')} onClose={close} closeLabel={tx('关闭')}>
      <p>{explain[shot]}</p>
      <p>{tx('背景是电脑生成的。')}</p>
    </Card>
  )
}

function QuorumStory({ view, choose }: { view: View; choose: (n: Quorum) => void }) {
  const tx = useExperienceI18n(),
    { need, time } = view
  const { count, home, heat } = meeting(need, time)
  const stats = result(need)
  const rank = THRESHOLDS.filter((n) => result(n).seconds < stats.seconds).length
  const phrase = [tx('等得最短'), tx('多等一会儿'), tx('等得更久'), tx('等得最久')][rank]
  const sentence = tx('{wait}，{trials} 次模拟里选错了 {errors} 次。')
    .replace('{wait}', phrase)
    .replace('{trials}', String(TRIALS))
    .replace('{errors}', String(stats.errors))
  const title =
    heat > 0
      ? tx('笛声响，蜂团热起来了')
      : home > 0.1
        ? tx('回蜂团报信')
        : count === need
          ? tx('够数了')
          : count === 1
            ? tx('洞口来了第一只蜂')
            : tx('洞口内外有 {n} 只蜂').replace('{n}', String(count))
  return (
    <WorldTitle
      title={title}
      text={sentence}
      more={
        <Tabs
          label={tx('凑够几只才出发')}
          value={String(need)}
          tabs={THRESHOLDS.map((n) => ({ id: String(n), label: n + ' ' + tx('只') }))}
          onChange={(n) => choose(Number(n) as Quorum)}
        />
      }
    />
  )
}

function Story({ view, choose }: { view: View; choose: (n: Quorum) => void }) {
  const tx = useExperienceI18n()
  const { shot, site, time: t } = view
  switch (shot) {
    case 'cluster':
      return (
        <>
          <WorldTitle
            opening
            title={
              <>
                {tx('一万只蜂要搬家，')}
                <br />
                {tx('谁说了算？')}
              </>
            }
            text={tx('几百只侦察蜂已经出去找树洞了。')}
          />
          <Hint>{tx('轻轻拨开它们')}</Hint>
        </>
      )
    case 'scout':
      return (
        <>
          <WorldTitle
            title={tx('跟着她去看房')}
            text={t < 10.7 ? tx('左右滑，带她穿过果园。') : tx('老橡树上有个小洞。')}
          />
          <Hint>{tx('蜜蜂放大了')}</Hint>
        </>
      )
    case 'measure':
      return view.revealed ? (
        <WorldTitle
          key="cavity"
          title={tx('这里能装下约 {n} 升').replace('{n}', String(LITRES))}
          text={tx('侦察蜂偏爱离地高、洞口小而朝南的树洞。')}
        />
      ) : (
        <WorldTitle title={tx('树洞里有多大？')} text={tx('拖着她沿洞壁走一圈。')} />
      )
    case 'dance':
      return (
        <>
          <WorldTitle
            title={tx('拖动树，看它怎么跳')}
            text={tx('向上直跑，就朝太阳飞。摇得越久，树洞越远。')}
            more={
              <dl className="bs-facts">
                <div>
                  <dt>{tx('树洞距离')}</dt>
                  <dd>
                    {site.metres} {tx('米')}
                  </dd>
                </div>
                <div>
                  <dt>{tx('摇摆时长')}</dt>
                  <dd>
                    {tx('约')} {timing(site.metres).waggle.toFixed(1)} {tx('秒')}
                  </dd>
                </div>
              </dl>
            }
          />
          <Hint>{tx('蜜蜂放大了')}</Hint>
        </>
      )
    case 'vote':
      return <WorldTitle title={tx('哪个洞让她跳得更久？')} text={tx('点树洞，对调洞口大小。看哪种漆点慢慢多起来。')} />
    case 'quorum':
      return (
        <>
          <QuorumStory view={view} choose={choose} />
          <Hint>
            {meeting(view.need, t).home > 0.36 ? tx('这时还可能有蜂在为别处跳舞') : tx('只数同时在这个树洞的侦察蜂')}
          </Hint>
        </>
      )
    case 'flight': {
      if (t < 3.51) return <WorldTitle title={tx('一万只蜂一起松开了')} text={tx('从蜂团边缘开始，一层一层飞起来。')} />
      if (t < 9.79)
        return (
          <>
            <WorldTitle key="sky" title={tx('带路的蜂飞得快')} text={tx('看蜂云上方，侦察蜂正朝新家飞快掠过。')} />
            <Hint>{tx('蜜蜂放大了')}</Hint>
          </>
        )
      if (t < 13.27) return <WorldTitle key="oak" title={tx('新家到了')} text={tx('跟着侦察蜂，一只只飞进树洞。')} />
      return (
        <WorldTitle
          key="empty"
          title={tx('蜂王也跟着大家走')}
          text={tx('哪个洞先聚起二三十只侦察蜂，大家就准备搬去那里。')}
        />
      )
    }
  }
}

function BeeSwarm({ controls }: { controls: ExperienceControls }) {
  const tx = useExperienceI18n(),
    incoming = useIncomingShareState()
  const [view, setView] = useState(() => readView(incoming))
  const [broken, setBroken] = useState(false)
  const [notes, setNotes] = useState(false)
  const { shot, shown, time } = view
  const canvas = useRef<HTMLCanvasElement>(null),
    scene = useRef<Orchard | null>(null)
  const initial = useRef(view)
  useEffect(() => {
    const sound = new Sound()
    try {
      scene.current = new Orchard(canvas.current!, initial.current, {
        publish: setView,
        listen: sound.update,
        fail() {
          setBroken(true)
        },
      })
    } catch {
      setBroken(true)
    }
    return () => {
      scene.current?.dispose()
      scene.current = null
      sound.dispose()
    }
  }, [])
  useEffect(() => {
    if (!notes) return
    const root = canvas.current?.closest<HTMLElement>('.wk')
    const opener = root?.querySelector<HTMLButtonElement>('.wk-tools [aria-pressed="true"]')
    const close = root?.querySelector<HTMLButtonElement>('.wk-card button')
    close?.focus({ preventScroll: true })
    const dismiss = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return
      e.preventDefault()
      setNotes(false)
    }
    root?.addEventListener('keydown', dismiss)
    return () => {
      root?.removeEventListener('keydown', dismiss)
      if (document.activeElement === document.body || document.activeElement === close)
        opener?.focus({ preventScroll: true })
    }
  }, [notes])
  useShareableState({ state: share(view) })
  useShareCapture(useCallback(() => scene.current?.snapshot() ?? null, []))
  const enter = (next: Shot) => {
    setNotes(false)
    scene.current?.enter(next)
  }
  const names = {
    cluster: tx('一团蜂'),
    scout: tx('去看房'),
    measure: tx('量一量'),
    dance: tx('跳给你看'),
    vote: tx('抢着投票'),
    quorum: tx('够数了'),
    flight: tx('一起飞'),
  }
  const accessible = {
    cluster: tx('轻轻拨开它们，或按回车键查看内层'),
    scout: tx('左右滑或用左右键带她飞'),
    measure: tx('拖动侦察蜂或用方向键沿内壁走'),
    dance: tx('拖动橡树，或用左右键改方向、上下键改距离'),
    vote: tx('点树洞或按回车键对调洞口大小'),
    quorum: names.quorum,
    flight: names.flight,
  }
  const steps: Step<Shot>[] = shots.map((id, i) => ({
    id,
    chapter: id,
    title: names[id],
    enter: () => enter(id),
    seconds: seconds[i],
    show: id === 'cluster' ? undefined : () => scene.current?.show(),
  }))
  const sky = shot === 'flight' && time >= 3.51 && time < 9.79
  const onBranch = (shot === 'quorum' && meeting(view.need, time).home > 0.05) || (shot === 'flight' && time < 3.51)
  return (
    <WorldStage id="bee-swarm" label={tx('一群蜂要搬家')} controls={controls} shade="none">
      <div
        className="bs-world"
        data-view={shot}
        data-sky={sky || undefined}
        data-branch={onBranch || undefined}
        data-empty={(shot === 'flight' && time >= 13.27) || undefined}
      >
        <canvas ref={canvas} tabIndex={shot === 'quorum' ? -1 : 0} aria-label={accessible[shot]} />
        {broken && <p className="bs-error">{tx('这个浏览器无法显示三维蜂群。')}</p>}
      </div>
      <Story key={shot} view={view} choose={(n) => scene.current?.threshold(n)} />
      {notes && <Notes shot={shot} close={() => setNotes(false)} />}
      <Tools>
        <Tool icon={Info} label={tx('画面里的细节')} pressed={notes} onClick={() => setNotes((n) => !n)} />
        {['scout', 'measure', 'quorum', 'flight'].includes(shot) && (
          <Tool icon={ArrowCounterClockwise} label={tx('重看这一步')} onClick={() => enter(shot)} />
        )}
      </Tools>
      <StepBar
        world="bee-swarm"
        label={tx('蜂群搬家')}
        steps={steps}
        now={shot}
        shown={shown}
        chapters={shots.map((id, i) => ({ id, label: names[id], icon: icons[i] }))}
      />
    </WorldStage>
  )
}
export { BeeSwarm as worldRenderer }
