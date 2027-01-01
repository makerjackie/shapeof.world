import { useEffect, useRef, useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { createClientOnlyFn } from '@tanstack/react-start'
import { Header } from './Header'
import { Exchange } from './Exchange'
import { fronts } from './model'
import { Action } from '~/components/experiences/world-kit'
import { useSoundTurnedOn } from '~/lib/site-bgm'
import { from, labels, visits } from './labels'
import { CaretLeft, CaretRight, ArrowUpRight } from '@phosphor-icons/react'
import { pieces, bays, type Bay, type Chest, type Piece, type Slide } from '~/lib/cabinet'
import { worldRoute } from '~/lib/world-urls'
import { useI18n } from '~/i18n'
import { useLocalizedRouteSeo } from '~/i18n/seo'
import type { Cabinet } from './Room'
import landscape from './art/case.webp'
import square from './art/square.webp'
import upright from './art/upright.webp'
import './cabinet.css'

/** three.js and the models stay out of the server bundle. */
const openRoom = createClientOnlyFn(() => import('./Room'))

export function CabinetPage() {
  useLocalizedRouteSeo('cabinet')
  const canvas = useRef<HTMLCanvasElement>(null),
    scroll = useRef<HTMLDivElement>(null),
    spacer = useRef<HTMLDivElement>(null)
  const { locale } = useI18n()
  const navigate = useNavigate()
  const zh = locale === 'zh',
    words = zh ? labels.zh : labels.en
  const [held, setHeld] = useState<Piece | null>(null)
  const [chest, setChest] = useState<Chest>('craft')
  const [active, setActive] = useState(false)
  const [mark, setMark] = useState<Bay | null>(null)
  const [empty, setEmpty] = useState(false)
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
    void openRoom()
      .then(({ Cabinet }) => {
        if (!gone)
          room.current = new Cabinet(
            canvas.current!,
            scroll.current!,
            spacer.current!,
            (id) => {
              setHeld(id)
              setActive(false)
            },
            failed,
            setOffer,
            (box, bare) => {
              setChest(box)
              setEmpty(bare)
            },
            setMark,
            setActive,
          )
      })
      .catch(failed)
    return () => {
      gone = true
      room.current?.dispose()
      room.current = null
    }
  }, [])
  useEffect(() => {
    if (!mark) return
    const dismiss = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMark(null)
    }
    window.addEventListener('keydown', dismiss)
    return () => window.removeEventListener('keydown', dismiss)
  }, [mark])
  const next = chest === 'craft' ? (zh ? '天地和生命' : 'Earth and life') : zh ? '手艺和机器' : 'Craft and machines'
  const Arrow = chest === 'craft' ? CaretRight : CaretLeft
  return (
    <main className="cabinet wk experience-page" aria-label={zh ? '我的小箱子' : 'My curio cabinet'}>
      <Header put={held ? () => room.current?.put() : undefined} />
      <canvas ref={canvas} aria-hidden />
      <picture className="cabinet-first" aria-hidden>
        <source media="(aspect-ratio < 23/25)" srcSet={upright} />
        <source media="(max-aspect-ratio: 145/108)" srcSet={square} />
        <img alt="" src={landscape} fetchPriority="high" />
      </picture>
      <div
        ref={scroll}
        className="cabinet-walk"
        onClick={(e) => {
          if (!(e.target as HTMLElement).closest('[data-mark]')) setMark(null)
        }}
      >
        <div ref={spacer} className="cabinet-space">
          <button
            hidden
            data-neighbour
            type="button"
            tabIndex={-1}
            aria-label={next}
            onClick={() => room.current?.change()}
          />
          {[...bays.craft, ...bays.nature].map((id) => (
            <button
              hidden
              key={'mark-' + id}
              type="button"
              data-mark={id}
              aria-pressed={mark === id}
              aria-label={from[id][zh ? 0 : 1]}
              onClick={() => setMark((current) => (current === id ? null : id))}
            />
          ))}
          {pieces.map((id) => (
            <button
              key={id}
              type="button"
              aria-label={words[id][0]}
              data-piece={id}
              hidden
              onClick={(e) => {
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
                  ? [chest === 'craft' ? '左边抽屉' : '抽屉', '右边抽屉', '左边小门', '右边小门']
                  : [chest === 'craft' ? 'Left drawer' : 'Drawer', 'Right drawer', 'Left door', 'Right door'])[i]
              }
            />
          ))}
          <p data-experience-overlay hidden={!!mark}>
            {zh
              ? '只存在这台设备上，清除网站数据后就没了。'
              : 'Saved on this device only. Clearing site data empties the cabinet.'}
          </p>
        </div>
        {empty && !mark && !held && (
          <strong data-experience-overlay className="cabinet-invitation">
            {zh ? '弄懂一件事，就带走一样东西' : 'Understand something and take a little piece of it home.'}
          </strong>
        )}
      </div>
      {!held && (
        <button
          type="button"
          className="cabinet-switch"
          data-side={chest}
          data-experience-overlay
          onClick={() => room.current?.change()}
        >
          <span>{next}</span>
          <Arrow aria-hidden />
        </button>
      )}
      {mark && !held && (
        <div data-experience-overlay className="cabinet-clue" aria-live="polite">
          <Action icon={ArrowUpRight} onClick={() => void navigate({ to: worldRoute, params: { worldId: mark } })}>
            {from[mark][zh ? 0 : 1]}
          </Action>
        </div>
      )}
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
                {words[held][4] && <small>{words[held][4]}</small>}
                <p>{words[held][1]}</p>
                <div className="cabinet-answers">
                  <Action outline onClick={() => room.current?.action()}>
                    {(active && words[held][3]) || words[held][2]}
                  </Action>
                  <Action
                    primary
                    onClick={() =>
                      void navigate({
                        to: worldRoute,
                        params: { worldId: held },
                        search: visits[held] ? { s: visits[held] } : {},
                      })
                    }
                  >
                    {zh ? '回到那里' : 'Go back there'}
                  </Action>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </main>
  )
}
