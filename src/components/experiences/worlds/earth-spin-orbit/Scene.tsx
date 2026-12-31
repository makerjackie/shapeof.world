/** Draws whatever the current view asks for, with one Earth and one camera, so every view melts into the next. */
import { PerformanceMonitor } from '@react-three/drei'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react'
import * as T from 'three'
import { isWorldPaused } from '~/lib/world-playback'
import { Earth } from './earth'
import { DAY, sunAt, swing, TILT, type Season } from './model'
import { Axis, Dial, earthFromSun, latitudeRibbon, leanTo, orbitRibbon, skyMaterial, starGeometry, starMaterial, SunBall, sunWay } from './pieces'
import type { Spot } from './places'
import type { ModeId } from './share'
import { GroundView, skyDir, type SkyView } from './sky'
import { FILES, Pictures } from './textures'
import { film } from '~/components/experiences/world-kit/film'
import { unhurried } from '~/lib/frame-pace'

export type Live = { epoch: number; tilt: number }
export type ClockFace = 'now' | 'west' | 'dates'
export type View = { mode: ModeId; opening: boolean; /** The place being followed. */ spot: Spot; /** How far through the day, for the trail. */ dayStart: number; face: ClockFace; sky: SkyView }
/** Labels in the page that ride on things in the picture. */
export type Labels = Map<string, { el: HTMLElement; spot?: Spot; first?: number; season?: Season; sky?: { az: number; alt: number }[] }>
type Props = {
  view: View; live: RefObject<Live>; labels: RefObject<Labels>; reset: number; still: boolean; words: Record<number, string>
  onTick: (dt: number) => void; onPick: (lat: number, lon: number) => void; onState: (s: { ready: boolean; failed: boolean }) => void; onHand: () => void; bridge: RefObject<Bridge | null>
}
export type Bridge = { /** The tilt that would put the tip of the axis under this point of the page. */ tiltAt: (x: number, y: number) => number; retry: () => void }

const FOV = 28, HALF = Math.tan(FOV / 2 * Math.PI / 180), RAD = Math.PI / 180, FAR_SUN = 300
/** Upright. A small phone held sideways is laid out like a larger one. */
const tall = (w: number, h: number) => (w <= 720 && h > 510) || w / h < .9
type Shot = { target: T.Vector3; yaw: number; pitch: number; dist: number; x: number; y: number }
const newShot = (): Shot => ({ target: new T.Vector3(), yaw: 0, pitch: 0, dist: 8, x: 0, y: 0 })
const v1 = new T.Vector3(), v2 = new T.Vector3(), v3 = new T.Vector3(), q1 = new T.Quaternion()
const SEASON_LON: Record<Season, number> = { mar: 0, jun: 103, sep: 180, dec: 283 } // June and December stand for the farthest and nearest days

function Director({ view, live, labels, reset, still, words, onTick, onPick, onState, onHand, bridge }: Props) {
  const { gl, camera: anyCamera, size, scene } = useThree(), camera = anyCamera as T.PerspectiveCamera
  const told = useRef(onState); told.current = onState
  const pictures = useMemo(() => new Pictures(gl, () => {}), [gl])
  const kit = useMemo(() => ({
    earth: new Earth(size.width <= 720 || size.height <= 510), axis: new Axis(), sun: new SunBall(), far: new SunBall(), orbit: orbitRibbon(), ribbon: latitudeRibbon(), dial: new Dial(words), ground: new GroundView(),
    lean: new T.Group(), dot: new T.Mesh(new T.SphereGeometry(1, 16, 12), new T.MeshBasicMaterial({ color: '#ffe3a8', toneMapped: false })), night: new T.Mesh(new T.SphereGeometry(900, 48, 32), skyMaterial()),
  }), []) // eslint-disable-line react-hooks/exhaustive-deps
  const stars = useRef<T.Points<T.BufferGeometry, T.ShaderMaterial> | null>(null)
  const hand = useRef({ yaw: 0, pitch: 0, zoom: 1, toYaw: 0, toPitch: 0, toZoom: 1 })
  const now = useRef<Shot>(newShot()), from = useRef<Shot>(newShot()), aim = useMemo(newShot, [])
  const mix = useRef({ t: 1, key: '', year: view.mode === 'year' ? 1 : 0, dial: 0, sky: view.mode === 'sky' ? 1 : 0, yearFrom: 0, dialFrom: 0, skyFrom: 0, first: true })
  /** The part of the page left free between the title and the controls, in pixels. It moves with the length of the words. */
  const free = useRef({ top: 0, bottom: 0, toTop: 0, toBottom: 0, wait: 0, bare: 0, toBare: 0 })
  /** How far round from the Sun the camera stands, so the place we ride along with never slips out of sight. */
  const follow = useRef(-58)
  const shown = useRef({ lon: NaN, turn: 0 }), clock = useRef(0), state = useRef('')
  const props = useRef({ view, onPick, onHand }); props.current = { view, onPick, onHand }
  const key = `${view.mode}${view.opening}${view.face}${view.mode === 'sky' ? `${view.sky.place.lat}${view.sky.eight}` : ''}`

  useEffect(() => {
    const { lean, earth, axis, ribbon, dial, sun, far, orbit, ground, dot, night } = kit
    night.renderOrder = -20; night.frustumCulled = false; dot.renderOrder = 4
    lean.add(earth.spin, axis.rod, ribbon, dial.mesh); earth.spin.add(dot)
    scene.add(night, lean, axis.lean, sun.group, far.group, orbit, ground.group)
    const stop = new AbortController()
    fetch(FILES.stars, { signal: stop.signal }).then(r => { if (!r.ok) throw new Error('stars'); return r.arrayBuffer() }).then(b => {
      const geometry = starGeometry(new Uint8Array(b)), points = new T.Points(geometry, starMaterial())
      points.scale.setScalar(880); points.renderOrder = -19; points.frustumCulled = false; stars.current = points; scene.add(points); ground.setStars(geometry)
    }).catch(() => {})
    void gl.compileAsync(scene, camera).catch(() => {})
    return () => {
      stop.abort(); scene.remove(night, lean, axis.lean, sun.group, far.group, orbit, ground.group)
      if (stars.current) { scene.remove(stars.current); stars.current.geometry.dispose(); stars.current.material.dispose(); stars.current = null }
    }
  }, [kit, scene, gl, camera])
  useEffect(() => () => {
    pictures.dispose(); kit.earth.dispose(); kit.axis.dispose(); kit.sun.dispose(); kit.far.dispose(); kit.dial.dispose(); kit.ground.dispose()
    for (const m of [kit.orbit, kit.ribbon, kit.dot, kit.night] as T.Mesh[]) { m.geometry.dispose(); (m.material as T.Material).dispose() }
  }, [kit, pictures])

  useLayoutEffect(() => {
    const m = mix.current, h = hand.current
    if (key !== m.key) {
      const a = from.current, b = now.current
      a.target.copy(b.target); a.yaw = b.yaw; a.pitch = b.pitch; a.dist = b.dist; a.x = b.x; a.y = b.y
      m.yearFrom = m.year; m.dialFrom = m.dial; m.skyFrom = m.sky; m.t = still || m.first ? 1 : 0; m.key = key
      h.yaw = h.pitch = h.toYaw = h.toPitch = 0; h.zoom = h.toZoom = 1
    }
    h.toYaw = h.toPitch = 0; h.toZoom = 1
  }, [key, reset, still])

  // Turning, pinching, scrolling and tapping.
  useEffect(() => {
    const el = gl.domElement, down = new Map<number, { x: number; y: number }>()
    let moved = 0, spread = 0
    const press = (e: PointerEvent) => { if (!down.size) moved = 0; down.set(e.pointerId, { x: e.clientX, y: e.clientY }); el.setPointerCapture(e.pointerId); spread = 0 }
    const move = (e: PointerEvent) => {
      const last = down.get(e.pointerId); if (!last) return
      const dx = e.clientX - last.x, dy = e.clientY - last.y, h = hand.current, sky = props.current.view.mode === 'sky'
      last.x = e.clientX; last.y = e.clientY; moved += Math.hypot(dx, dy)
      if (moved > 8) props.current.onHand()
      if (down.size === 2) { const [a, b] = [...down.values()], wide = Math.hypot(a.x - b.x, a.y - b.y); if (spread) h.toZoom *= spread / wide; spread = wide; return }
      const k = (sky ? 95 : 190) / Math.min(el.clientWidth, el.clientHeight * 1.2) * (sky ? 1 : Math.min(1, h.zoom))
      h.toYaw -= dx * k; h.toPitch += dy * k
    }
    const lift = (e: PointerEvent) => {
      const tap = down.size === 1 && moved < 7 && e.type === 'pointerup'; down.delete(e.pointerId); spread = 0
      const { mode } = props.current.view
      if (!tap || mode === 'sky' || mode === 'year') return
      const box = el.getBoundingClientRect()
      v1.set((e.clientX - box.left) / box.width * 2 - 1, 1 - (e.clientY - box.top) / box.height * 2, .5).unproject(camera).sub(camera.position).normalize()
      const along = -camera.position.dot(v1), off = v2.copy(camera.position).addScaledVector(v1, along).lengthSq()
      if (off > 1) return
      const p = kit.earth.spin.worldToLocal(v2.copy(camera.position).addScaledVector(v1, along - Math.sqrt(1 - off)))
      props.current.onPick(Math.asin(T.MathUtils.clamp(p.y / p.length(), -1, 1)) / RAD, Math.atan2(-p.z, p.x) / RAD)
    }
    const wheel = (e: WheelEvent) => { e.preventDefault(); props.current.onHand(); hand.current.toZoom *= Math.exp(T.MathUtils.clamp(e.deltaY, -60, 60) * (e.ctrlKey ? .012 : .0022)) }
    const keys = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest?.('input,textarea,[role=slider]')) return
      // Plain left and right belong to the bar at the bottom, which goes from step to step.
      const h = hand.current, step = !e.shiftKey && /Left|Right/.test(e.key) ? undefined : { ArrowLeft: [-9, 0], ArrowRight: [9, 0], ArrowUp: [0, 7], ArrowDown: [0, -7] }[e.key]
      if (step) { h.toYaw += step[0]; h.toPitch += step[1]; e.preventDefault() } else if (e.key === '+' || e.key === '=') h.toZoom *= .86; else if (e.key === '-') h.toZoom *= 1.16
    }
    el.addEventListener('pointerdown', press); el.addEventListener('pointermove', move); el.addEventListener('pointerup', lift); el.addEventListener('pointercancel', lift)
    el.addEventListener('wheel', wheel, { passive: false }); window.addEventListener('keydown', keys)
    return () => {
      el.removeEventListener('pointerdown', press); el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', lift); el.removeEventListener('pointercancel', lift)
      el.removeEventListener('wheel', wheel); window.removeEventListener('keydown', keys)
    }
  }, [gl, camera, kit])

  useEffect(() => {
    bridge.current = {
      retry: () => pictures.retry(),
      tiltAt: (x, y) => {
        const box = gl.domElement.getBoundingClientRect(); let best = 0, gap = Infinity
        for (let t = 0; t <= 90; t += .5) {
          v1.set(Math.sin(t * RAD) * 1.6, Math.cos(t * RAD) * 1.6, 0).project(camera)
          const d = Math.hypot((v1.x + 1) / 2 * box.width + box.left - x, (1 - v1.y) / 2 * box.height + box.top - y)
          if (d < gap) { gap = d; best = t }
        }
        return best
      },
    }
    return () => { bridge.current = null }
  }, [bridge, gl, camera, pictures])

  const measure = (dt: number) => {
    const f = free.current, page = gl.domElement.closest('.wk')
    if ((f.wait -= dt) <= 0 && page) {
      f.wait = .2; const from_ = gl.domElement.getBoundingClientRect().top, edge = (q: string, side: 'top' | 'bottom') => { const r = page.querySelector(q)?.getBoundingClientRect(); return r && r.height ? r[side] - from_ : undefined }
      f.toTop = edge('.wk-title', 'bottom') ?? size.height * .1; f.toBottom = (edge('.eo-note', 'top') ?? edge('.eo-wave figcaption', 'top') ?? edge('.wk-transport', 'top') ?? edge('.wk-steps', 'top') ?? size.height) - 6
      f.toBare = page.closest('.experience-page')?.getAttribute('data-overlays-hidden') === 'true' ? 1 : 0
      if (!f.bottom || still) { f.top = f.toTop; f.bottom = f.toBottom; f.bare = f.toBare }
    }
    const k = 1 - Math.exp(-dt * 5); f.top += (f.toTop - f.top) * k; f.bottom += (f.toBottom - f.bottom) * k; f.bare += (f.toBare - f.bare) * k
  }
  const orbitSize = () => tall(size.width, size.height) ? 2.9 : 3.5
  /** Where the camera belongs in this view. Yaw is measured like the Sun's longitude. */
  const place = (out: Shot, sunLon: number, sunTurn: number, away: T.Vector3, zoom: number) => {
    const { width: w, height: h } = size, up = tall(w, h), low = !up && h <= 510, room = Math.max(.2, (free.current.bottom - free.current.top) / h), middle = (free.current.top + free.current.bottom) / 2 / h - .5, aspect = w / h, wide = (r: number, share: number) => r / (HALF * aspect * share), high = (r: number, share: number) => r / (HALF * share)
    const { mode, opening, face } = view
    out.target.set(0, 0, 0)
    if (mode === 'year') {
      const R = orbitSize() + 1.15, short = up && h < 700, pitch = up && !short ? 40 : low ? 24 : 26
      // Coming closer, the Earth takes the middle.
      out.target.copy(away).multiplyScalar(1 - T.MathUtils.smoothstep(1 - zoom, .1, .6))
      out.yaw = 0; out.pitch = pitch; out.dist = Math.max(wide(R, up ? .98 : low ? .62 : .72), high(up ? R * Math.sin(pitch * RAD) + (short ? .85 : .55) : R * Math.sin(pitch * RAD) + 1.35, up ? room : low ? .84 : .70))
      out.x = up ? 0 : low ? .15 : .12; out.y = up ? middle + .012 : low ? -.045 : -.035
    } else if (mode === 'clocks') {
      // Seen from well above the equator, so the ring of hours lies open in every season.
      const p = kit.lean.localToWorld(onGlobe({ lat: face === 'dates' ? 24 : 36, lon: sunTurn + (face === 'now' ? -34 : face === 'west' ? -14 : 146) }, v3)).normalize()
      out.yaw = Math.atan2(p.x, p.z) / RAD; out.pitch = Math.asin(p.y) / RAD
      out.dist = Math.max(wide(1.7, up ? .98 : .60), high(1.5, up ? room * 1.06 : low ? .86 : .76)); out.x = up ? 0 : .12; out.y = up ? middle : low ? .0 : -.012
    } else if (mode === 'sky') {
      const p = kit.earth.spin.localToWorld(onGlobe(view.sky.place, v3)).normalize()
      out.yaw = Math.atan2(p.x, p.z) / RAD; out.pitch = Math.asin(p.y) / RAD; out.dist = 1.25; out.x = 0; out.y = 0
    } else {
      out.yaw = sunLon + (opening ? -58 : follow.current); out.pitch = opening ? 13 : T.MathUtils.clamp(view.spot.lat * .5, -26, 28)
      // On an upright screen the top of the axis has to fit under the buttons too; elsewhere the globe stays above the bar.
      const bare = free.current.bare, on = (bar: number, none: number) => bar + (none - bar) * bare
      out.dist = Math.max(wide(1, up ? (opening ? .92 : .88) : .5), up ? high(opening ? 1.15 : 1, room * .97) : high(1, on(low ? .80 : opening ? .77 : .68, .77)))
      out.x = up ? 0 : on(opening ? .195 : .11, .05); out.y = up ? middle + (opening ? room * .06 : .012) : on(low ? .07 : opening ? .005 : -.018, 0)
    }
  }

  useFrame((_, raw) => {
    const dt = Math.min(raw, .05), awake = !isWorldPaused(), m = mix.current, h = hand.current, { earth, axis, sun, far, orbit, ribbon, dial, ground, lean, dot, night } = kit
    pictures.step(); measure(dt)
    if (awake) { clock.current += dt; onTick(dt) }
    const { epoch, tilt } = live.current, real = sunAt(epoch), soft = (rate: number) => still ? 1 : 1 - Math.exp(-dt * rate)
    m.t = Math.min(1, m.t + dt / 1.9); const t = m.t * m.t * (3 - 2 * m.t), blending = m.t < 1
    const towards = (was: number, on: boolean) => was + (Number(on) - was) * t
    m.year = towards(m.yearFrom, view.mode === 'year'); m.dial = towards(m.dialFrom, view.mode === 'clocks')
    m.sky = view.mode === 'sky' ? m.skyFrom + (1 - m.skyFrom) * T.MathUtils.smoothstep(m.t, .42, .95) : m.skyFrom * (1 - T.MathUtils.smoothstep(m.t, .02, .4))

    // The light and the turn of the globe follow the date, but never jump.
    const s = shown.current, year = view.mode === 'year'
    if (Number.isNaN(s.lon)) { s.lon = real.lon; s.turn = real.gst }
    s.lon += swing(real.lon - s.lon) * soft(blending ? 3.4 : 16)
    if (year) { if (awake && !still) s.turn += dt * 52 } else s.turn += swing(real.gst - s.turn) * soft(blending ? 3.4 : 16)
    const ra = Math.atan2(Math.cos(tilt * RAD) * Math.sin(s.lon * RAD), Math.cos(s.lon * RAD))
    leanTo(tilt, lean.quaternion); earth.spin.rotation.y = s.turn * RAD; dial.mesh.rotation.y = ra
    const D = orbitSize(), way = sunWay(s.lon, v1), light = sunLight.copy(way)
    earthFromSun(epoch, v2); const away = sunSpot.copy(way).multiplyScalar(D * v2.length())
    lean.updateWorldMatrix(true, true)

    // The camera.
    h.toZoom = T.MathUtils.clamp(h.toZoom, year ? .3 : view.mode === 'sky' ? .4 : .5, view.mode === 'sky' ? 1.12 : 1.5)
    const hour = swing(s.turn + view.spot.lon - ra / RAD), wanted = Math.abs(view.spot.lat) > 88 ? -58 : hour - 40 * Math.sin(hour * RAD) - 8
    follow.current = swing(follow.current + swing(wanted - follow.current) * soft(m.t < .3 ? 60 : 4))
    place(aim, s.lon, ra / RAD, away, h.zoom)
    if (view.mode === 'sky') h.toPitch = T.MathUtils.clamp(h.toPitch, -24, 62); else h.toPitch = T.MathUtils.clamp(h.toPitch, -86 - aim.pitch, 86 - aim.pitch)
    h.yaw += (h.toYaw - h.yaw) * soft(9); h.pitch += (h.toPitch - h.pitch) * soft(9); h.zoom *= (h.toZoom / h.zoom) ** soft(8)
    const n = now.current, a = from.current, looking = view.mode === 'sky'
    const yaw = aim.yaw + (looking ? 0 : h.yaw), pitch = aim.pitch + (looking ? 0 : h.pitch), dist = aim.dist * (looking ? 1 : h.zoom)
    if (m.first) { m.first = false; m.t = 1 }
    if (blending && m.t < 1) {
      n.target.lerpVectors(a.target, aim.target, t); n.yaw = a.yaw + swing(yaw - a.yaw) * t; n.pitch = a.pitch + (pitch - a.pitch) * t; n.dist = a.dist * (dist / a.dist) ** t; n.x = a.x + (aim.x - a.x) * t; n.y = a.y + (aim.y - a.y) * t
    } else { n.target.copy(aim.target); n.yaw = yaw; n.pitch = pitch; n.dist = dist; n.x = aim.x; n.y = aim.y }
    const cp = Math.cos(n.pitch * RAD)
    camera.position.set(Math.sin(n.yaw * RAD) * cp, Math.sin(n.pitch * RAD), Math.cos(n.yaw * RAD) * cp).multiplyScalar(n.dist).add(n.target)
    camera.up.set(0, 1, 0); camera.lookAt(n.target)
    camera.near = Math.max(.02, (camera.position.length() - 1.7) * .5); camera.far = 1000
    camera.setViewOffset(size.width, size.height, -n.x * size.width, -n.y * size.height, size.width, size.height); camera.updateMatrixWorld()
    film({ camera, view, mix: m, kit, live: live.current, shown: s, free: free.current, delta: dt })

    const space = m.sky < .995, ratio = gl.getPixelRatio()
    for (const o of [lean, night]) o.visible = space
    if (stars.current) { stars.current.visible = space; stars.current.position.copy(camera.position); stars.current.material.uniforms.uRatio.value = ratio }
    night.position.copy(camera.position)
    const back = night.material.uniforms, milky = earth.ready ? pictures.get(FILES.milkyWay) : null
    if (milky) { back.uMap.value = milky; back.uReady.value = Math.min(1, back.uReady.value + dt) }
    back.uSun.value.copy(light); back.uWarm.value = m.year; earth.uniforms.uCloudy.value = 1 - .62 * m.dial - .15 * m.year
    axis.lean.visible = space
    if (space) {
      earth.update(camera, light, pictures, (((s.lon - 294.5) % 360 + 360) % 360) / 30, Math.min(1, tilt / TILT), dt)
      const small = 1 + 1.6 * m.year
      axis.update(tilt, 1 - .45 * m.dial, m.year, small)
      sun.group.position.copy(away); sun.update(camera, D * .19, D * 2.3, m.year, clock.current)
      far.group.position.copy(light).multiplyScalar(FAR_SUN); far.update(camera, FAR_SUN * Math.tan(.2665 * RAD), FAR_SUN * .5, 1 - m.year, clock.current)
      orbit.visible = m.year > .01; orbit.position.copy(away); orbit.scale.setScalar(D)
      orbit.material.uniforms.uShow.value = m.year; orbit.material.uniforms.uWide.value = .011; orbit.material.uniforms.uHere.value = Math.atan2(-away.x, -away.z)
      const r = ribbon.material.uniforms, day = view.mode === 'day' && !view.opening, travelled = T.MathUtils.clamp((epoch - view.dayStart) / DAY, 0, 1) * 2 * Math.PI, there = s.turn * RAD + view.spot.lon * RAD
      ribbon.visible = Math.abs(view.spot.lat) < 88 && (day || year)
      r.uShow.value = year ? m.year : Math.min(m.t * 1.5 - .5, .95); r.uLat.value = view.spot.lat * RAD; r.uWide.value = .0085 * (year ? 2.2 : 1); r.uFade.value = year ? 0 : 1
      r.uFrom.value = year ? 0 : there - travelled; r.uSweep.value = year ? 2 * Math.PI : travelled
      r.uSun.value.copy(light).applyQuaternion(q1.copy(lean.quaternion).invert())
      dot.visible = year && Math.abs(view.spot.lat) < 88; onGlobe(view.spot, dot.position).multiplyScalar(1.012); dot.scale.setScalar(.045)
      dial.mesh.visible = m.dial > .01; dial.mesh.material.uniforms.uShow.value = m.dial
    } else { sun.group.visible = far.group.visible = orbit.visible = false }
    ground.turn = looking ? h.yaw : 0; ground.lift = looking ? h.pitch : 0; ground.zoom = looking ? h.zoom : 1
    ground.update(gl, Object.assign(skyNow, view.sky, { epoch }), size, m.sky, dt, still ? 0 : clock.current, m.sky > 0 ? pictures.get(FILES.milkyWay) : null, still, free.current)
    arrange(m)

    const status = `${earth.ready || m.sky > .9}${pictures.failed}`
    if (status !== state.current) { state.current = status; told.current({ ready: earth.ready || m.sky > .9, failed: pictures.failed }) }
  })

  /** Moves the page's labels onto the things they name, dropping those that would overlap. */
  function arrange(m: { t: number; year: number; dial: number; sky: number }) {
    const { width, height } = size, taken: [number, number, number, number][] = [], { lean, earth, ground } = kit
    const put = (el: HTMLElement, x: number, y: number, show: boolean, strength = 1) => {
      el.style.visibility = show ? 'visible' : 'hidden'; if (!show) return
      el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`; el.style.opacity = String(Math.round(strength * 100) / 100)
    }
    const flat = (p: T.Vector3) => { p.project(camera); return { x: (p.x + 1) / 2 * width, y: (1 - p.y) / 2 * height, ahead: p.z < 1 } }
    const cities = [...labels.current.entries()].filter(([, l]) => l.spot).sort(([, a], [, b]) => (b.first ?? 0) + (b.el.dataset.on ? 2.5 : 0) - (a.first ?? 0) - (a.el.dataset.on ? 2.5 : 0))
    for (const [, { el, spot }] of cities) {
      const p = earth.spin.localToWorld(onGlobe(spot!, v1)), facing = v2.copy(camera.position).sub(p).normalize().dot(v3.copy(p).normalize()), at = flat(p)
      const w = (el.offsetWidth || 90) + 2, half = (el.offsetHeight || 22) / 2 + (el.dataset.star ? 1 : 2), left = at.x + w > width - 4, box: [number, number, number, number] = left ? [at.x - w, at.y - half, at.x + 6, at.y + half] : [at.x - 6, at.y - half, at.x + w, at.y + half]
      const clear = facing > .16 && box[0] > 4 && !taken.some(b => b[0] < box[2] && b[2] > box[0] && b[1] < box[3] && b[3] > box[1])
      if (clear) taken.push(box)
      el.dataset.on = clear ? '1' : ''; el.dataset.side = left ? 'left' : ''
      put(el, at.x, at.y, clear, Math.min(1, (facing - .16) * 7) * T.MathUtils.smoothstep(m.t, .5, 1) * (1 - m.sky))
    }
    for (const [id, l] of labels.current) {
      if (l.spot) continue
      if (l.season) {
        const at = flat(sunWay(SEASON_LON[l.season], v1).multiplyScalar(-orbitSize()).add(sunSpot).setY(-.02)), lon = shown.current.lon, near = Math.abs(swing(lon - SEASON_LON[l.season]))
        { const half = l.el.offsetWidth / 2 + 2; put(l.el, T.MathUtils.clamp(at.x, half, width - half), at.y, m.year > .5 && (height > 510 || at.y < height - 145), T.MathUtils.smoothstep(m.year, .6, 1) * T.MathUtils.smoothstep(near, 27, 44)) }
      } else if (l.sky) {
        // Where the arc crosses one column of the picture, clear of the title, the tabs and the bar below.
        const up = tall(width, height), column = width * (up ? .62 : ground.level ? .36 : .62), n = l.sky.length; let best = Infinity, x = 0, y = 0, tx = 1, ty = 0
        for (let i = 0; i < n; i++) {
          if (l.sky[i].alt < (ground.level ? -1 : 9)) continue
          const at = ground.project(skyDir(l.sky[i].az, l.sky[i].alt, v1), width, height)
          if (!at || at.x < 50 || at.x > width - 60 || at.y > height - 190 || at.y < (up ? free.current.top + 56 : 178) || (!up && at.x < width * .33 && at.y < free.current.top + 62)) continue
          const cost = Math.abs(at.x - column); if (cost >= best) continue
          best = cost; x = at.x; y = at.y
          const next = ground.project(skyDir(l.sky[(i + 1) % n].az, l.sky[(i + 1) % n].alt, v1), width, height); if (next) { tx = next.x - at.x; ty = next.y - at.y }
        }
        // Set beside the arc, on its upper side.
        const long = Math.hypot(tx, ty) || 1, side = tx < 0 ? -1 : 1, nx = ty / long * side, ny = -tx / long * side
        put(l.el, x + nx * (24 + l.el.offsetWidth / 2 * Math.abs(nx)), y + ny * 24, best < width * .4 && m.sky > .6, T.MathUtils.smoothstep(m.sky, .6, 1))
      } else if (id === 'tip') { const at = flat(lean.localToWorld(v1.set(0, 1.6, 0))); l.el.dataset.side = at.x > width - 110 ? 'left' : ''; put(l.el, at.x, at.y, m.year > .5, T.MathUtils.smoothstep(m.year, .6, 1)) }
    }
  }
  return null
}
const skyNow = {} as SkyView, sunLight = new T.Vector3(), sunSpot = new T.Vector3()
const onGlobe = (s: { lat: number; lon: number }, out: T.Vector3) => out.set(Math.cos(s.lat * RAD) * Math.cos(s.lon * RAD), Math.sin(s.lat * RAD), -Math.cos(s.lat * RAD) * Math.sin(s.lon * RAD))

export function Scene(props: Props) {
  const [ratio, setRatio] = useState(() => Math.min(window.devicePixelRatio || 1, window.innerWidth <= 720 ? 2 : 1.75))
  return (
    <Canvas dpr={ratio} camera={{ position: [0, 0, 8], fov: FOV, near: .1, far: 1000 }} gl={{ antialias: true, alpha: false, powerPreference: 'high-performance', stencil: false }}
      onCreated={({ gl }) => { gl.toneMapping = T.ACESFilmicToneMapping; gl.toneMappingExposure = 1; gl.setClearColor('#050a16') }}>
      <PerformanceMonitor bounds={() => [36, 58]} flipflops={3} onDecline={() => { if (!unhurried()) setRatio(r => Math.max(1, r * .82)) }} />
      <Director {...props} />
    </Canvas>
  )
}
