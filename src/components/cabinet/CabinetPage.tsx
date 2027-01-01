import { useEffect, useRef, useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { SpeakerHigh, SpeakerSlash, X } from '@phosphor-icons/react'
import { Tool, Action } from '~/components/experiences/world-kit'
import { useSiteBgm, useSoundTurnedOn } from '~/lib/site-bgm'
import { pieces, type Piece } from '~/lib/cabinet'
import { worldRoute } from '~/lib/world-urls'
import { useI18n } from '~/i18n'
import type { Cabinet } from './Room'
import landscape from './art/case.webp'
import square from './art/square.webp'
import upright from './art/upright.webp'
import './cabinet.css'

const visits = {
  lock: 'step:line',
  snowflake: 'mode:grow',
  'watch-movement': 'mode:how,step:lock',
  'qingming-scroll': 'mode:scroll,at:bridge',
  'typhoon-eye': 'mode:wind',
}
const labels = {
  zh: {
    lock: ['黄铜钥匙', '你把五对弹子的接缝排齐，拧开了锁。', '钥匙放大示意'],
    snowflake: ['雪花玻片', '这片雪花是你亲手养出来的。', '雪晶放大示意'],
    'watch-movement': ['摆轮和游丝', '你让擒纵轮跟着摆轮，一停一走。', '摆轮放大，摆动示意'],
    'qingming-scroll': ['崇宁通宝', '你走上了虹桥。这是差不多那时候的钱。', '崇宁通宝放大示意'],
    'typhoon-eye': ['下投式探空仪', '你在眼墙里找到了风最猛的地方。', '探空仪缩小示意'],
  },
  en: {
    lock: ['Brass key', 'You lined up five pairs of pins and turned the lock.', 'Enlarged key'],
    snowflake: ['Snow crystal slide', 'This is the snowflake you grew.', 'Magnified snow crystal'],
    'watch-movement': [
      'Balance and hairspring',
      'You set the balance swinging and let the escape wheel step forward.',
      'Simulated balance motion',
    ],
    'qingming-scroll': [
      'Chongning Tongbao',
      'You stepped onto Rainbow Bridge. This coin dates from around then.',
      'Chongning Tongbao, enlarged',
    ],
    'typhoon-eye': ['Dropsonde', 'You found the strongest winds in the eyewall.', 'Scale model'],
  },
}

export function CabinetPage() {
  const canvas = useRef<HTMLCanvasElement>(null),
    scroll = useRef<HTMLDivElement>(null),
    spacer = useRef<HTMLDivElement>(null)
  const { locale } = useI18n(),
    { muted, toggleMuted } = useSiteBgm()
  const navigate = useNavigate()
  const zh = locale === 'zh',
    words = zh ? labels.zh : labels.en
  const [held, setHeld] = useState<Piece | null>(null)
  const [unavailable, setUnavailable] = useState(false)
  const room = useRef<Cabinet | null>(null)
  useSoundTurnedOn(() => room.current?.wake())
  useEffect(() => {
    let gone = false
    const failed = () => {
      if (!gone) setUnavailable(true)
    }
    const hour = new Date().getHours()
    canvas.current!.toggleAttribute('data-lamp', hour < 6 || hour >= 19)
    void import('./Room')
      .then(({ Cabinet }) => {
        if (!gone) room.current = new Cabinet(canvas.current!, scroll.current!, spacer.current!, setHeld, failed)
      })
      .catch(failed)
    return () => {
      gone = true
      room.current?.dispose()
      room.current = null
    }
  }, [])
  const sound = (
    <Tool
      icon={muted ? SpeakerSlash : SpeakerHigh}
      label={muted ? (zh ? '打开声音' : 'Turn sound on') : zh ? '静音' : 'Mute'}
      onClick={toggleMuted}
    />
  )
  return (
    <main className="cabinet wk" aria-label={zh ? '多宝格' : 'Curio cabinet'}>
      <canvas ref={canvas} aria-hidden />
      <picture className="cabinet-first" aria-hidden>
        <source media="(aspect-ratio < 23/25)" srcSet={upright} />
        <source media="(max-aspect-ratio: 145/103)" srcSet={square} />
        <img alt="" src={landscape} fetchPriority="high" />
      </picture>
      <div ref={scroll} className="cabinet-walk">
        <div ref={spacer} className="cabinet-space">
          {pieces.map(id => (
            <button
              key={id}
              type="button"
              aria-label={words[id][0]}
              data-piece={id}
              hidden
              onClick={e => {
                if (!e.detail) room.current?.take(id, true)
              }}
            />
          ))}
          {!held && sound}
          <p>
            {zh
              ? '只存在这台设备上，清除网站数据后就没了。'
              : 'Saved on this device only. Clearing site data empties the cabinet.'}
          </p>
        </div>
      </div>
      {unavailable && !held && (
        <p className="cabinet-failure" role="status">
          {zh ? '柜子没能完整显示。' : 'The cabinet couldn’t finish loading. '}
          <button type="button" onClick={() => window.location.reload()}>
            {zh ? '重新载入' : 'Reload'}
          </button>
        </p>
      )}
      {held && (
        <div className="cabinet-closeup" aria-label={words[held][0]}>
          <div className="cabinet-audio">{sound}</div>
          <Tool icon={X} label={zh ? '放回去' : 'Put back'} onClick={() => room.current?.put()} />
          <div className="cabinet-memory" aria-live="polite">
            {words[held][2] && <small>{words[held][2]}</small>}
            <p>{words[held][1]}</p>
            <Action
              primary
              onClick={() => void navigate({ to: worldRoute, params: { worldId: held }, search: { s: visits[held] } })}
            >
              {zh ? '回到那里' : 'Go back there'}
            </Action>
          </div>
        </div>
      )}
    </main>
  )
}
