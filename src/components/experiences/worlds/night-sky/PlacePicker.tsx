import { Crosshair, MagnifyingGlass } from '@phosphor-icons/react'
import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { Action } from '~/components/experiences/world-kit'
import type { ExperienceTextTranslator } from '~/i18n/experience'
import { inApp } from '~/lib/app-bridge'
import { validZone, type Site } from './calendar'
import { earthSurface, locate, onGlobe, sphere, type Coordinates } from './earth'
import { clamp, wrap } from './model'
import { coordinateLabel, disambiguate, places, pointSite, search } from './places'

type Common = { tx: ExperienceTextTranslator; apply: (site: Site) => void }
function Earth({
  site,
  tx,
  pin,
  point,
}: {
  site: Site
  tx: ExperienceTextTranslator
  pin: Coordinates
  point: (q: Coordinates) => void
}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [map, load] = useState<ImageData>()
  const [center, set] = useState<Coordinates>({ lat: Math.max(-56, Math.min(56, site.lat)), lon: site.lon })
  const gesture = useRef<{ x: number; y: number; id: number; center: Coordinates; dragged: boolean } | undefined>(
    undefined,
  )
  const rotate = (lat: number, lon: number) => set({ lat: clamp(lat, -90, 90), lon: wrap(lon + 180) - 180 })
  useEffect(() => {
    let active = true
    earthSurface()
      .then(img => {
        if (active) load(img)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [])
  useEffect(() => {
    const c = canvas.current?.getContext('2d')
    if (!c || !map) return
    const size = c.canvas.width,
      r = size * 0.459
    c.clearRect(0, 0, size, size)
    sphere(c, map, center, size / 2, size / 2, r, [-0.608, 0.456, 0.65], 0.49)
    const [x, y, z] = onGlobe(center, pin)
    if (z >= 0) {
      c.fillStyle = '#ffcf85'
      c.strokeStyle = '#180d0b'
      c.lineWidth = 2.7
      c.beginPath()
      c.arc(size * 0.5 + x * r, size * 0.5 - y * r, 8.5, 0, Math.PI * 2)
      c.fill()
      c.stroke()
      c.strokeStyle = '#ffe7b9'
      c.beginPath()
      c.arc(size * 0.5 + x * r, size * 0.5 - y * r, 15, 0, Math.PI * 2)
      c.stroke()
    }
  }, [map, center, pin])
  const pick = (e: PointerEvent<HTMLCanvasElement>) => {
    const g = gesture.current
    if (!g || g.id !== e.pointerId) return
    if (!g.dragged) {
      const b = e.currentTarget.getBoundingClientRect()
      const p = locate(
        center,
        ((e.clientX - b.x) / b.width - 0.5) / 0.459,
        (0.5 - (e.clientY - b.y) / b.height) / 0.459,
      )
      if (p) point(p)
    }
    gesture.current = undefined
  }
  return (
    <canvas
      width={424}
      height={424}
      className="night-earth"
      ref={canvas}
      tabIndex={0}
      aria-label={tx('拖动地球，点选位置。方向键转动，回车选中中央。')}
      onPointerDown={e => {
        if (gesture.current || e.button !== 0) return
        e.currentTarget.setPointerCapture(e.pointerId)
        gesture.current = { x: e.clientX, y: e.clientY, id: e.pointerId, center, dragged: false }
      }}
      onPointerMove={e => {
        const g = gesture.current
        if (!g || g.id !== e.pointerId) return
        const u = e.clientX - g.x,
          v = e.clientY - g.y
        if (!g.dragged && Math.hypot(u, v) < 4) return
        g.dragged = true
        const k = 154 / e.currentTarget.clientWidth
        rotate(g.center.lat + v * k, g.center.lon - u * k)
      }}
      onPointerUp={pick}
      onLostPointerCapture={() => {
        gesture.current = undefined
      }}
      onPointerCancel={() => {
        gesture.current = undefined
      }}
      onKeyDown={e => {
        const k = e.shiftKey ? 1 : 10
        if (e.key === 'Enter' || e.key === ' ') point(center)
        else if (e.key === 'ArrowLeft') rotate(center.lat, center.lon - k)
        else if (e.key === 'ArrowRight') rotate(center.lat, center.lon + k)
        else if (e.key === 'ArrowUp') rotate(center.lat + k, center.lon)
        else if (e.key === 'ArrowDown') rotate(center.lat - k, center.lon)
        else return
        e.preventDefault()
      }}
    />
  )
}

export function PlacePicker({ site, tx, en, apply }: Common & { site: Site; en: boolean }) {
  const [query, change] = useState(''),
    [point, pin] = useState<Coordinates>()
  const [locating, request] = useState(false),
    [declined, deny] = useState(inApp)
  const alive = useRef(false)
  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])
  const results = query
    ? search(query)
    : ['上海', '北京', '东京', '纽约', '伦敦', '悉尼', '开普敦', '圣地亚哥'].flatMap(name => {
        const row = places.find(v => v.zh === name)
        return row ? [row] : []
      })
  const locateUser = () => {
    if (locating) return
    const fail = () => {
      if (alive.current) {
        request(false)
        deny(true)
      }
    }
    if (!navigator.geolocation) return fail()
    request(true)
    try {
      navigator.geolocation.getCurrentPosition(
        ({ coords }) => {
          if (!alive.current) return
          apply({
            lat: coords.latitude,
            lon: coords.longitude,
            zh: '',
            en: '',
            zone: validZone(Intl.DateTimeFormat().resolvedOptions().timeZone),
          })
        },
        fail,
        { timeout: 10000, maximumAge: 120000, enableHighAccuracy: false },
      )
    } catch {
      fail()
    }
  }
  const choose = (place: Site) => apply({ ...place, zone: validZone(place.zone) })
  return (
    <div className="night-place">
      <label className="night-search">
        <MagnifyingGlass aria-hidden="true" />
        <input
          type="search"
          autoComplete="off"
          value={query}
          placeholder={tx('搜城市、英文名或拼音')}
          aria-label={tx('搜城市、英文名或拼音')}
          onChange={e => change(e.target.value)}
          onKeyDown={e => {
            if (e.key === 'Enter' && !e.nativeEvent.isComposing && results[0]) {
              e.preventDefault()
              choose(results[0])
            }
          }}
        />
      </label>
      <div className="night-location">
        <Earth site={site} tx={tx} point={pin} pin={point ?? site} />
        <p>{point ? coordinateLabel(point) : tx('转动地球，点一下')}</p>
        {point ? (
          <Action primary onClick={() => apply(pointSite(point))}>
            {tx('从这里看')}
          </Action>
        ) : !declined ? (
          <Action icon={Crosshair} onClick={locateUser}>
            {locating ? tx('定位中') : tx('用我的位置')}
          </Action>
        ) : (
          <small role="status">{tx('可以搜城市，或在地球上选。')}</small>
        )}
      </div>
      <div className="night-results">
        {results.slice(0, 48).map(p => (
          <button type="button" key={p.zh + p.lat + p.lon} onClick={() => choose(p)}>
            <span>{en ? p.en : p.zh}</span>
            <small>{disambiguate(p) || (en ? p.zh : p.en)}</small>
          </button>
        ))}
        {!results.length && <p role="status">{tx('没找到，可以点地球选位置。')}</p>}
      </div>
    </div>
  )
}
