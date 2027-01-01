import { useEffect, useRef, useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { Header } from './Header'
import { Exchange } from './Exchange'
import { fronts } from './model'
import { Action } from '~/components/experiences/world-kit'
import { useSoundTurnedOn } from '~/lib/site-bgm'
import { pieces, type Piece, type Slide } from '~/lib/cabinet'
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
    lock: ['黄铜钥匙', '你把五对弹子的接缝排齐，拧开了锁。', ''],
    snowflake: ['雪花玻片', '这片雪花是你亲手养出来的。', ''],
    'watch-movement': ['摆轮和游丝', '你让擒纵轮跟着摆轮，一停一走。', '摆轮放大模型'],
    'qingming-scroll': ['崇宁通宝', '你走上了虹桥。这是差不多那时候的钱。', ''],
    'typhoon-eye': ['下投式探空仪', '你在眼墙里找到了风最猛的地方。', '探空仪缩小模型'],
  },
  en: {
    lock: ['Brass key', 'You lined up five pairs of pins and turned the lock.', ''],
    snowflake: ['Snow crystal slide', 'This is the snowflake you grew.', ''],
    'watch-movement': [
      'Balance and hairspring',
      'You set the balance swinging and let the escape wheel step forward.',
      'Enlarged balance, motion simulated',
    ],
    'qingming-scroll': ['Chongning Tongbao', 'You stepped onto Rainbow Bridge. This coin dates from around then.', ''],
    'typhoon-eye': ['Dropsonde', 'You found the strongest winds in the eyewall.', 'Miniature dropsonde'],
  },
}

export function CabinetPage() {
  const canvas = useRef<HTMLCanvasElement>(null),
    scroll = useRef<HTMLDivElement>(null),
    spacer = useRef<HTMLDivElement>(null)
  const { locale } = useI18n()
  const navigate = useNavigate()
  const zh = locale === 'zh',
    words = zh ? labels.zh : labels.en
  const [held, setHeld] = useState<Piece | null>(null)
  const [offer, setOffer] = useState<Slide>()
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
        if (!gone)
          room.current = new Cabinet(canvas.current!, scroll.current!, spacer.current!, setHeld, failed, setOffer)
      })
      .catch(failed)
    return () => {
      gone = true
      room.current?.dispose()
      room.current = null
    }
  }, [])
  return (
    <main className="cabinet wk experience-page" aria-label={zh ? '多宝格' : 'Curio cabinet'}>
      <Header put={held ? () => room.current?.put() : undefined} />
      <canvas ref={canvas} aria-hidden />
      <picture className="cabinet-first" aria-hidden>
        <source media="(aspect-ratio < 23/25)" srcSet={upright} />
        <source media="(max-aspect-ratio: 145/108)" srcSet={square} />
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
          {offer && (
            <button
              type="button"
              data-new-ice
              data-experience-overlay
              onClick={() => room.current?.take('snowflake', true)}
            >
              {zh ? '换片？' : 'New slide?'}
            </button>
          )}
          {fronts.map((name, i) => (
            <button
              key={name}
              type="button"
              data-front={name}
              hidden
              aria-label={
                (zh
                  ? ['左边抽屉', '右边抽屉', '底下抽屉', '左边小门', '右边小门']
                  : ['Left drawer', 'Right drawer', 'Bottom drawer', 'Left door', 'Right door'])[i]
              }
            />
          ))}
          <p data-experience-overlay>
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
          <div data-experience-overlay className="cabinet-memory" aria-live="polite">
            {held === 'snowflake' && offer && room.current ? (
              <Exchange key={offer.sky} prepare={room.current.prepare} slide={offer} zh={zh} />
            ) : (
              <>
                {words[held][2] && <small>{words[held][2]}</small>}
                <p>{words[held][1]}</p>
                <Action
                  primary
                  onClick={() =>
                    void navigate({ to: worldRoute, params: { worldId: held }, search: { s: visits[held] } })
                  }
                >
                  {zh ? '回到那里' : 'Go back there'}
                </Action>
              </>
            )}
          </div>
        </div>
      )}
    </main>
  )
}
