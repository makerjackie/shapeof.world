import { haptic } from '~/lib/app-bridge'
import { useWorldSounds } from '~/lib/use-world-sounds'
import { recordings } from './recordings'
import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowCounterClockwise, ArrowsIn, ArrowsOut, Drop, HandPointing, GearSix, Pause, Pill, Play, Sun, Waves } from '@phosphor-icons/react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { useIncomingShareState, useShareableState } from '~/components/experiences/useShareableState'
import { usePausedAudio, Action, Card, Hint, ModeBar, Tabs, Tool, Tools, Transport, WorldStage, WorldTitle } from '~/components/experiences/world-kit'
import { useExperienceI18n } from '~/i18n/experience'
import { readBoolean, readNumber, readOption } from '~/lib/share-state'
import { lastStation, nearestStation, roundly, scaleBar, stations, subjects, type StationId, type Subject } from './model'
import { createLens, enter, Scene, travel, visit, zoomBy, zoomTo, type Reading } from './Scene'
import './styles/pond-drop.css'

/** What can be tapped at each place, in the order the arrows go through it. */
const order: Record<Subject | 'chloroplast' | 'bacterium' | 'motor', readonly string[]> = {
  paramecium: ['cilia', 'mouth', 'food', 'frontVacuole', 'nucleus'],
  volvox: ['member', 'daughter'],
  euglena: ['leaf', 'eye', 'lash'],
  chloroplast: ['sheet', 'enzymes', 'sugar', 'skins'],
  diatom: ['glass', 'star', 'drum'],
  vorticella: ['whirl', 'stalk', 'thread'],
  tardigrade: ['needles', 'belly', 'claws', 'ribbon'],
  bacterium: ['tail', 'root', 'shell', 'phage'],
  motor: ['stator', 'ring', 'signal', 'rod', 'bearing', 'hook'],
}

export function PondDrop({ controls }: { controls: ExperienceControls }) {
  const tx = useExperienceI18n()
  // A shared link opens where the sender was.
  const incoming = useIncomingShareState()
  const lens = useRef(createLens(readNumber(incoming, 'zoom', 0, { min: 0, max: lastStation }), readBoolean(incoming, 'back', false), readOption(incoming, 'visit', subjects, 'paramecium'), readBoolean(incoming, 'inside', false)))
  const [reading, setReading] = useState<Reading>({ zoom: lens.current.zoom, visit: lens.current.visit, inside: lens.current.inside, still: true, busy: false, pixelsPerMicrometre: 0.13, slow: 1, times: 40 })
  const [paused, setPaused] = useState(false)
  const [back, setBack] = useState(lens.current.back)
  const [picked, setPicked] = useState<string | null>(null)
  const stage = useRef<HTMLDivElement>(null)
  useShareableState({ state: { zoom: reading.zoom, ...(reading.visit === 'paramecium' ? {} : { visit: reading.visit }), ...(reading.inside ? { inside: true } : {}), ...(back ? { back } : {}) } })

  const opening = reading.zoom < 0.1
  usePausedAudio(opening && paused)
  const station = nearestStation(reading.zoom)
  const still = reading.still && Math.abs(reading.zoom - Math.round(reading.zoom)) < 0.22
  const place = !still ? null : station === 'paramecium' ? (reading.inside ? 'chloroplast' : reading.visit) : station === 'bacterium' || station === 'motor' ? station : null
  useEffect(() => setPicked(null), [place])

  const sounds = useWorldSounds(recordings)
  const go = useCallback((id: StationId, seconds?: number) => {
    if (lens.current.zoom < .1 && id !== 'drop') {
      haptic('tick', .28)
      sounds.play('surface')
    }
    setPicked(null)
    travel(lens.current, stations.findIndex(item => item.id === id), seconds)
  }, [sounds])
  const hold = () => {
    lens.current.paused = !paused
    setPaused(!paused)
  }
  const turn = (value: boolean) => {
    lens.current.back = value
    setBack(value)
  }
  // On a narrow screen the row of names scrolls; the one being visited should be in sight.
  // Only the row itself is moved: scrollIntoView would push the whole page sideways with it.
  useEffect(() => {
    const name = stage.current?.parentElement?.querySelector('.wk-tabs [aria-pressed="true"]'), row = name?.closest('.wk-tabs')
    if (!name || !row) return
    const at = name.getBoundingClientRect(), box = row.getBoundingClientRect()
    row.scrollTo({ left: row.scrollLeft + at.left + at.width / 2 - box.left - box.width / 2, behavior: 'smooth' })
  }, [reading.visit, station])
  const touch = () => {
    setPicked(null)
    if (paused) hold()
    lens.current.poke = true
  }
  useLens(stage, lens)

  const parts: Record<string, { title: string; text: string }> = {
    cilia: { title: tx('纤毛'), text: tx('全身几千根，每根长约 12 微米，粗细只有头发丝的三百分之一左右。没有大脑指挥，挨着的带动挨着的，就排成了波浪。') },
    mouth: { title: tx('口沟'), text: tx('身体侧面的一道斜槽，通向它的嘴。槽里的纤毛把水往里卷，细菌就跟着水流进去。') },
    food: { title: tx('食物泡'), text: tx('吞下的细菌被包成一个个小泡，在身体里绕着走，边走边消化。颜色是为了看清加上去的。') },
    frontVacuole: { title: tx('伸缩泡'), text: tx('池水会不停渗进身体。它把多余的水收集起来，鼓满后一下子挤出体外，不然细胞会胀破。四周的细管是进水道。') },
    nucleus: { title: tx('大核'), text: tx('细胞日常的事由它管。草履虫有两种核：大核负责干活，旁边的小核留着繁殖用。') },
    member: { title: tx('球面上的小细胞'), text: tx('每个小绿点都是一个细胞，带着两根鞭毛。大家一起往后划，整个球就一边滚一边往前走。') },
    daughter: { title: tx('球里的小球'), text: tx('这是它的下一代。小球在里面长大，最后从母球里钻出来，自己去游。') },
    eye: { title: tx('红色的眼点'), text: tx('它不是眼睛。多数人认为它像一块遮光板，替旁边感光的地方挡住一侧的光。身体边转边游，光一明一暗，它就知道光从哪边来。') },
    leaf: { title: tx('叶绿体'), text: tx('和树叶里的一样，用阳光造养分。没有光的时候，它也能靠吸收水里的养料活下去。') },
    sheet: { title: tx('接住光的薄片'), text: tx('薄片三张一叠，叶绿素就嵌在上面。光打过来，它们把水拆开，放出氧气。你吸的氧气，大多就是这样来的。') },
    enzymes: { title: tx('造糖的小球'), text: tx('这里挤满了抓二氧化碳的蛋白质，叫蛋白核。薄片送来力气，它就把二氧化碳变成糖。') },
    sugar: { title: tx('糖做的盖子'), text: tx('用不完的糖存成硬硬的颗粒，像两片表玻璃，一里一外扣在小球上。') },
    skins: { title: tx('三层皮'), text: tx('树叶的叶绿体只包两层皮，它有三层。因为眼虫的祖先吞下过一颗绿藻，没有消化，留在身体里替自己晒太阳。') },
    lash: { title: tx('鞭毛'), text: tx('一根和身体差不多长的细鞭，每秒甩动约 41 次，带着身体边转边往前走。') },
    glass: { title: tx('玻璃壳'), text: tx('硅藻给自己造一个玻璃盒子，上面开满细细的孔和纹，水和养分从这里进出。金褐色的是它造养分的地方。') },
    star: { title: tx('星杆藻'), text: tx('每一根都是一个单独的细胞。它们头挨着头粘在一起，就成了一颗星。') },
    drum: { title: tx('小环藻'), text: tx('圆圆的像个药盒，盖子套着盒子。边上一圈细纹是它的花边。') },
    whirl: { title: tx('卷吃的漩涡'), text: tx('钟口有一圈纤毛，每秒划约 50 下，把水搅成一个漩涡。细菌顺着水流被卷进来，落进嘴里。') },
    stalk: { title: tx('会弹的柄'), text: tx('柄里有一根拧着的细丝。平时松开，碰到动静一收，整根柄就卷成弹簧。') },
    thread: { title: tx('刚毛藻'), text: tx('一种粗糙的绿丝，一节就是一个细胞，叶绿体像网一样铺在里面。它身上没有黏液，小硅藻爱在上面安家，钟虫也会来。') },
    ribbon: { title: tx('水绵'), text: tx('池塘里滑溜溜的绿丝就是它。一节就是一个细胞，里面绕着一条绿带子，那是它的叶绿体。') },
    needles: { title: tx('嘴里的两根针'), text: tx('它用两根硬针刺破藻的细胞，再用喉咙里圆圆的泵把汁水吸进去。') },
    belly: { title: tx('一肚子绿色'), text: tx('那是刚吃下的藻。身体是透明的，吃了什么一眼就看得见。旁边漂着的小圆球是存养分的细胞。') },
    claws: { title: tx('带爪的脚'), text: tx('八条短腿，每只脚上都有小爪子，抓住绿丝才不会漂走。前三对用来走路，最后一对用来抓牢。') },
    tail: back ? { title: tx('散开的鞭毛'), text: tx('马达一倒转，拧成一股的鞭毛就松开，各甩各的。细菌原地打滚，停下时已经换了方向。') }
      : { title: tx('鞭毛束'), text: tx('每根都是硬硬的螺旋，自己不会弯来弯去。根部的马达带着它们一起转，拧成一股，就成了螺旋桨。') },
    root: { title: tx('鞭毛的根'), text: tx('纤毛靠整根弯曲来划水，细菌的鞭毛却是从根上转。转动它的机器就嵌在细胞的皮里，只有约 50 纳米宽。') },
    shell: { title: tx('细菌的身体'), text: tx('长约 2.5 微米，草履虫一口能吞下很多个。里面的小颗粒在造蛋白质，中间蓬松的一团是它的 DNA。') },
    phage: { title: tx('噬菌体'), text: tx('专门感染细菌的病毒，只有约 0.2 微米高。六条细腿站稳，金色的尾巴猛地一缩，管子扎穿细菌的皮，头里的 DNA 就顺着流了进去。') },
    stator: { title: tx('十一个小轮子'), text: tx('它们嵌在膜里不动窝，只在原地打转。外面的质子挤进来时推着它转，像水推水车。小轮只会朝一个方向转。') },
    ring: { title: tx('大轮'), text: tx('三十四片蛋白质围成一圈，边沿像齿轮。小轮咬着它的边，把它带着转。') },
    signal: { title: tx('倒车的信号'), text: tx('细菌觉得方向不对，就派出这种粉色的小蛋白质。它们贴到大轮上，大轮收拢变形，小轮从外沿换到了内沿，大轮就倒着转。') },
    rod: { title: tx('转轴'), text: tx('它和大轮连在一起，穿过两层膜和中间的细胞壁，把转动送到外面。') },
    bearing: { title: tx('轴承'), text: tx('蓝色的圈固定在外膜和细胞壁上，自己不动，让轴在中间转。朝着你的一侧画成了透明的。') },
    hook: { title: tx('挂钩'), text: tx('一段能弯的软管。轴是竖着转的，经过它拐个弯，外面的鞭毛就能朝后面转。') },
  }
  const list = place && !reading.busy ? order[place].filter(id => id !== 'signal' || back) : []
  const shown = picked && list.includes(picked) ? picked : null
  const step = (by: number) => setPicked(list[(list.indexOf(shown ?? list[0]!) + by + list.length) % list.length]!)
  const names: Record<Subject, { title: string; text: string }> = {
    paramecium: { title: tx('草履虫'), text: tx('只有一个细胞，长约 0.24 毫米，一秒能游 6 个身长。') },
    volvox: { title: tx('团藻'), text: tx('约两千个小细胞手拉手，围成一个透明的球，一边滚一边游。里面的小球是它的孩子。') },
    euglena: { title: tx('眼虫'), text: tx('有叶绿体，能像植物一样晒太阳；又有鞭毛，能像动物一样到处游。') },
    diatom: { title: tx('硅藻'), text: tx('住在玻璃盒子里的藻类。地球上的光合作用，大约五分之一是硅藻做的。') },
    vorticella: { title: tx('钟虫'), text: tx('一个细胞长成一口钟，用一根柄站在绿丝上。钟口的纤毛一直转着圈划水，等吃的自己送上门。') },
    tardigrade: { title: tx('水熊虫'), text: tx('真正的动物，有脚有爪有肚子，由许多细胞组成。可它和草履虫差不多长，草履虫只有一个细胞。') },
  }

  /** What the title says while it reacts to a touch. */
  const reacts: Partial<Record<Subject, { title: string; text: string }>> = {
    paramecium: { title: tx('倒车，换个方向'), text: tx('碰到东西，全身的纤毛一起反着划。它倒退一小段，甩一甩头，再朝新的方向走。没有大脑，也会躲。') },
    vorticella: { title: tx('嗖地缩回去'), text: tx('只用约 7 毫秒，柄就卷成了弹簧，一秒钟够它缩一百多次。重新伸直却要好几秒。') },
    tardigrade: { title: tx('缩成一个小桶'), text: tx('池塘干了，它就收起腿，丢掉身上的水，缩成一半长，像睡着一样等着。等水回来，它又站起来走。') },
  }

  return (
    <WorldStage id="pond-drop" label={tx('池塘一滴水')} controls={controls} shade={opening || station === 'motor' ? 'side' : 'ends'}>
      <div ref={stage} className="pond-stage" data-place={station}>
        <Scene lens={lens} opening={opening} onRead={setReading} picked={shown} onPick={setPicked}
          pins={list.map(id => ({ id, label: parts[id]!.title }))} />
      </div>
      {opening ? (
        <WorldTitle opening title={tx('池塘一滴水')} text={tx('水里那些一闪一闪的小点，是活的。')}>
          <Action primary icon={ArrowsIn} onClick={() => go('paramecium', 9)}>{tx('钻进去看')}</Action>
        </WorldTitle>
      ) : (
        <>
          {station === 'drop' && <WorldTitle title={tx('水面以下')} text={tx('小点是草履虫，绿色的球是团藻。越往里钻，时间就放得越慢，不然它们一眨眼就游走了。')} />}
          {station === 'paramecium' && (reading.inside
            ? <WorldTitle title={tx('叶绿体里面')} text={tx('一层层绿色的薄片叠得像书页，光一落上去就被接住，变成造糖的力气。')}><Action icon={ArrowsOut} onClick={() => enter(lens.current, false)}>{tx('退出来')}</Action></WorldTitle>
            : <WorldTitle {...names[reading.visit]} {...(reading.busy ? reacts[reading.visit] : {})}>{reading.visit === 'paramecium' && <Action icon={HandPointing} onClick={touch}>{tx('碰它一下')}</Action>}{reading.visit === 'vorticella' && <Action icon={HandPointing} onClick={touch}>{tx('碰它一下')}</Action>}{reading.visit === 'tardigrade' && <Action icon={reading.busy ? Drop : Sun} onClick={touch}>{reading.busy ? tx('把水加回来') : tx('要是水干了')}</Action>}{reading.visit === 'euglena' && <Action icon={ArrowsIn} onClick={() => enter(lens.current, true)}>{tx('钻进叶绿体')}</Action>}</WorldTitle>)}
          {station === 'cilia' && <WorldTitle title={tx('纤毛在划水')} text={tx('金色的正伸直了往后划，蓝色的正弯下身收回来，每秒约 31 次。每一根都比前一根晚一点点，连起来就是滚动的波。')} />}
          {station === 'bacterium' && (back
            ? <WorldTitle title={tx('散开，打个滚')} text={tx('根部的马达一倒转，拧成一股的鞭毛就散了。细菌原地翻滚，换个方向再走。')} />
            : <WorldTitle title={tx('细菌带着螺旋桨')} text={tx('六根螺旋形的鞭毛拧成一股，每秒转约 130 圈，推着它往前走。纤毛靠弯，鞭毛靠转。')} />)}
          {station === 'motor' && (back
            ? <WorldTitle kicker={tx('由四份实测结构拼成')} title={tx('大轮倒着转了')} text={tx('小轮的转向一点没变。只是粉色的信号一到，大轮收拢，小轮从它的外沿换到了内沿。')} />
            : <WorldTitle kicker={tx('由四份实测结构拼成')} title={tx('一台真的马达')} text={tx('十一个小轮咬着大轮的外沿，一起带着它转，每秒约 154 圈。金色的在转，蓝色的不动。')} />)}
          <Ruler reading={reading} />
          {station === 'paramecium' && <Tabs label={tx('看哪一种')} value={reading.visit} onChange={id => { setPicked(null); visit(lens.current, id) }} tabs={subjects.map(id => ({ id, label: names[id].title }))} />}
          {(station === 'bacterium' || station === 'motor') && (
            <Tabs label={tx('马达往哪边转')} value={back ? 'back' : 'on'} onChange={id => turn(id === 'back')} tabs={station === 'motor'
              ? [{ id: 'on', label: tx('正转') }, { id: 'back', label: tx('倒转') }]
              : [{ id: 'on', label: tx('前进') }, { id: 'back', label: tx('翻滚') }]} />
          )}
          <Transport label={tx('放大')} value={reading.zoom} min={0} max={lastStation} start={tx('水滴')} end={tx('马达')}
            onChange={value => zoomTo(lens.current, value)}
            playing={!paused} onPlay={hold} playLabel={paused ? tx('继续') : tx('定格')} />
        </>
      )}
      {shown && (
        <Card title={parts[shown]!.title} onClose={() => setPicked(null)} closeLabel={tx('关闭')}
          onPrevious={() => step(-1)} onNext={() => step(1)} previousLabel={tx('上一个')} nextLabel={tx('下一个')}>
          <p>{parts[shown]!.text}</p>
          {shown === 'leaf' && <Action icon={ArrowsIn} onClick={() => { setPicked(null); enter(lens.current, true) }}>{tx('钻进叶绿体')}</Action>}
          {shown === 'root' && <Action icon={ArrowsIn} onClick={() => go('motor')}>{tx('钻进去看马达')}</Action>}
        </Card>
      )}
      <ModeBar label={tx('放大到哪里')} value={station} onChange={id => go(id)} modes={[
        { id: 'drop', label: tx('水滴'), icon: Drop },
        { id: 'paramecium', label: tx('住户'), icon: Slipper },
        { id: 'cilia', label: tx('纤毛'), icon: Waves },
        { id: 'bacterium', label: tx('细菌'), icon: Pill },
        { id: 'motor', label: tx('马达'), icon: GearSix },
      ]} />
      <Hint>{tx('拖动旋转 · 滚轮或双指放大')}</Hint>
      <Tools>
        {opening && <Tool icon={paused ? Play : Pause} label={paused ? tx('继续') : tx('定格')} onClick={hold} />}
        <Tool icon={ArrowCounterClockwise} label={tx('转回来')} onClick={() => { lens.current.aimYaw = 0; lens.current.aimPitch = 0; lens.current.near = 0 }} />
      </Tools>
    </WorldStage>
  )

  /** The bar a microscope draws, with how much the picture is enlarged and slowed. */
  function Ruler({ reading: { pixelsPerMicrometre, times, slow } }: { reading: Reading }) {
    const { micrometres, pixels } = scaleBar(pixelsPerMicrometre, window.innerWidth < 480 ? 88 : 132)
    const [length, unit] = micrometres >= 1000 ? [micrometres / 1000, tx('毫米')] : micrometres < 1 ? [micrometres * 1000, tx('纳米')] : [micrometres, tx('微米')]
    return (
      <div className="pond-ruler" data-experience-overlay="true">
        <span className="pond-bar" style={{ width: pixels }} />
        <b>{Math.round(length)} {unit}</b>
        <span>{tx('放大约')} {roundly(times).toLocaleString('en-US')} {tx('倍')}</span>
        <span>{slow < 0.8 ? `${tx('快进')} ${roundly(1 / slow).toLocaleString('en-US')} ${tx('倍')}` : slow < 1.25 ? tx('真实速度') : `${tx('放慢')} ${roundly(slow)} ${tx('倍')}`}</span>
      </div>
    )
  }
}

/** The outline of the cell, drawn in the same hand as the other icons. */
const Slipper = (({ ...props }) => (
  <svg viewBox="0 0 256 256" width="1em" height="1em" fill="none" stroke="currentColor" strokeWidth="16" strokeLinecap="round" strokeLinejoin="round" {...props}>
    <path d="M52 204c-22-22-18-58 12-92 34-38 88-72 122-66 28 5 32 34 14 66-24 42-58 76-92 94-22 12-42 12-56-2Z" />
    <path d="M176 78c-24 10-44 26-56 48" />
  </svg>
)) as typeof Drop

/** Drag turns the picture; the wheel and two fingers change the scale. */
function useLens(stage: React.RefObject<HTMLDivElement | null>, lens: React.RefObject<ReturnType<typeof createLens>>) {
  useEffect(() => {
    const target = stage.current
    if (!target) return
    const fingers = new Map<number, { x: number; y: number }>()
    let apart = 0
    const spread = () => {
      const [a, b] = [...fingers.values()]
      return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0
    }
    const down = (event: PointerEvent) => {
      if ((event.target as Element).closest('button')) return
      fingers.set(event.pointerId, { x: event.clientX, y: event.clientY })
      target.setPointerCapture(event.pointerId)
      apart = spread()
    }
    const move = (event: PointerEvent) => {
      const before = fingers.get(event.pointerId)
      if (!before) return
      fingers.set(event.pointerId, { x: event.clientX, y: event.clientY })
      if (fingers.size === 1) {
        lens.current.aimYaw -= (event.clientX - before.x) * 0.0052
        lens.current.aimPitch = Math.min(1.25, Math.max(-1.25, lens.current.aimPitch - (event.clientY - before.y) * 0.0052))
      } else {
        const wide = spread()
        if (apart > 0 && wide > 0) zoomBy(lens.current, Math.log(wide / apart) / lens.current.reach)
        apart = wide
      }
    }
    const up = (event: PointerEvent) => {
      fingers.delete(event.pointerId)
      apart = spread()
    }
    const wheel = (event: WheelEvent) => {
      event.preventDefault()
      const lines = event.deltaMode === 1 ? 18 : 1
      zoomBy(lens.current, Math.max(-0.09, Math.min(0.09, -event.deltaY * lines * (event.ctrlKey ? 0.004 : 0.0007))))
    }
    target.addEventListener('pointerdown', down)
    target.addEventListener('pointermove', move)
    target.addEventListener('pointerup', up)
    target.addEventListener('pointercancel', up)
    target.addEventListener('wheel', wheel, { passive: false })
    return () => {
      target.removeEventListener('pointerdown', down)
      target.removeEventListener('pointermove', move)
      target.removeEventListener('pointerup', up)
      target.removeEventListener('pointercancel', up)
      target.removeEventListener('wheel', wheel)
    }
  }, [stage, lens])
}
