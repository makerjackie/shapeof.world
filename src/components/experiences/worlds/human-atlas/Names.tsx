import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef, type MutableRefObject } from 'react'
import * as T from 'three'
import type { Piece } from './atlas-file'
import { along, spotOf, TRIES, type Key, type Live, type Lives, type View } from './Body'

/** A name beside the body, with a thin line to the piece it belongs to. */
export type Tag = { key: Key; text: string; /** the first of these that can be shown */ pieces: readonly Piece[]; /** only where the knife went through it */ onFace?: boolean; /** which side it stands on; 0: whichever is closer */ side: -1 | 0 | 1 }
export type TagRefs = MutableRefObject<{ box: (HTMLButtonElement | null)[]; line: (SVGLineElement | null)[]; dot: (SVGCircleElement | null)[] }>

export function NameTags({ tags, refs, label, onPick }: { tags: readonly Tag[]; refs: TagRefs; label: string; onPick: (key: Key, piece: number) => void }) {
  return <div className="ha-names" data-experience-overlay="true" role="group" aria-label={label}>
    <svg aria-hidden="true">{tags.map((t, i) => <g key={`${t.key}${t.text}`}><line ref={e => { refs.current.line[i] = e }} /><circle r={3} ref={e => { refs.current.dot[i] = e }} /></g>)}</svg>
    {tags.map((t, i) => <button key={`${t.key}${t.text}`} type="button" ref={e => { refs.current.box[i] = e }} onClick={() => onPick(t.key, Number(refs.current.box[i]?.dataset.piece ?? t.pieces[0].index))}>{t.text}</button>)}
  </div>
}
/** On a phone: where the words above end and the controls below begin, as shares of the height. */
export type Band = { top: number; bottom: number }
export const isUpright = ({ width, height }: { width: number; height: number }) => width <= 720 || width / height < .9
export function bandOf(canvas: HTMLElement, { width, height }: { width: number; height: number }): Band | null {
  const upright = isUpright({ width, height }), stage = canvas.closest('.wk'); if (!stage || !upright && height > 510) return null
  const box = stage.getBoundingClientRect(), edges = (q: string, side: 'top' | 'bottom') => [...stage.querySelectorAll(q)].map(e => e.getBoundingClientRect()).filter(r => r.width > 0 && r.height > 0).map(r => (r[side] - box.top) / box.height)
  const top = edges(upright ? '.wk-title' : '.wk-tabs', 'bottom'), bottom = edges('.ha-side, .wk-transport, .wk-tools, .wk-modes', 'top')
  return top.length && bottom.length ? { top: Math.max(...top), bottom: Math.min(...bottom) } : null
}
const at = new T.Vector3(), way = new T.Vector3(), corner = new T.Vector3(), line = new T.Ray(), turned = new T.Quaternion()
/** Moves the names with the picture. */
export function NameMover({ tags, refs, lives, view, frame }: { tags: readonly Tag[]; refs: TagRefs; lives: Lives; view: MutableRefObject<View>; /** what the names stand around, in each body's own space */ frame: Partial<Record<Key, T.Box3>> }) {
  const { camera, size, gl } = useThree(), band = useRef<Band | null>(null), spots = useRef<{ at: T.Vector3; ok: boolean; seen: number; side: number; y: number; stamp: string; piece: Piece | null; order: readonly Piece[]; which: number; nth: number; failed: number; missed: number }[]>([]), turn = useRef(0), wait = useRef(0)
  const fresh = useMemo(() => tags.map(() => ({ at: new T.Vector3(), ok: false, seen: 0, side: 0, y: NaN, stamp: '', piece: null as Piece | null, order: [] as readonly Piece[], which: 0, nth: 0, failed: 0, missed: 0 })), [tags]); useEffect(() => { spots.current = fresh; band.current = bandOf(gl.domElement, size) }, [fresh, gl, size])
  /** Finds the next place this name could point at: another spot on the piece, then the next piece it also stands for. */
  const aim = (s: typeof spots.current[number], l: Live, box: HTMLButtonElement | null) => {
    for (let k = 0; k < s.order.length; k++) {
      const p = s.order[s.which % s.order.length]; way.copy(camera.position).sub(l.root.position).applyQuaternion(turned.copy(l.root.quaternion).invert()).sub(corner.fromArray(p.center)).normalize()
      if (spotOf(l, p, way, s.at, s.nth)) { s.piece = p; if (box) box.dataset.piece = String(p.index); return true }
      s.which++; s.nth = 0
    }
    return false
  }
  useFrame((_, delta) => {
    const v = view.current, list = spots.current, small = size.width <= 720 || size.height <= 510, gap = small ? 24 : 32, sides: Record<string, { i: number; x: number; y: number; want: number }[]> = {}; if (list.length !== tags.length) return
    const edges = new Map<Key, [number, number]>()
    for (const key of new Set(tags.map(t => t.key))) {
      const l = lives.current[key], b = frame[key]; if (!l || !b) continue; let lo = Infinity, hi = -Infinity
      for (let k = 0; k < 8; k++) { corner.set(k & 1 ? b.max.x : b.min.x, k & 2 ? b.max.y : b.min.y, k & 4 ? b.max.z : b.min.z).applyMatrix4(l.root.matrixWorld).project(camera); lo = Math.min(lo, corner.x); hi = Math.max(hi, corner.x) }
      edges.set(key, [(lo + 1) / 2 * size.width, (hi + 1) / 2 * size.width])
    }
    tags.forEach((t, i) => {
      const s = list[i], l = lives.current[t.key], e = edges.get(t.key), box = refs.current.box[i]; if (!l || !e || !l.on || !l.ready || l.atlas.pieces[t.pieces[0].index] !== t.pieces[0]) { s.ok = false; s.seen = 0; s.stamp = ''; return }
      const stamp = `${l.plane ? `${l.plane.normal.join()}${l.plane.distance.toFixed(4)}` : ''}|${l.face?.index.length ?? 0}`
      if (stamp !== s.stamp) {
        s.stamp = stamp; s.which = s.nth = s.failed = s.missed = 0; let p: Piece | null = t.pieces[0]
        // Of a pair, the one on this side.
        if (!t.side) for (const q of t.pieces) if (q.size > t.pieces[0].size * .7 && way.copy(camera.position).sub(l.root.position).dot(corner.fromArray(q.center).sub(at.fromArray(p.center))) > 0) p = q
        if (t.onFace) { p = null; if (l.face) for (const i of l.face.spots.keys()) { const x = t.pieces.find(q => q.index === i); if (!x || !l.face.spots.get(i)) continue; p ??= x; if (!t.side || Math.abs(x.center[0]) < .03 || x.center[0] * t.side > 0) { p = x; break } } }
        s.order = !p ? [] : t.onFace ? [p] : [p, ...t.pieces.filter(q => q !== p)]; s.ok = aim(s, l, box)
      }
      if (!s.ok || !s.seen || !box) { s.y = NaN; return } // takes no room until its piece is in sight
      at.copy(s.at).applyMatrix4(l.root.matrixWorld).project(camera); const x = (at.x + 1) / 2 * size.width, y = (1 - at.y) / 2 * size.height, middle = (e[0] + e[1]) / 2
      if (t.side) s.side = t.side; else if (!s.side || Math.abs(x - middle) > (e[1] - e[0]) * .12) s.side = x < middle ? -1 : 1;
      (sides[`${t.key}${s.side}`] ??= []).push({ i, x, y, want: y })
    })
    // One name at a time is checked for whether its piece can be seen from here; if not, it looks for another spot on it. All of them quickly at first.
    const hurry = list.some(s => s.ok && !s.seen && s.failed < TRIES * s.order.length); wait.current -= delta
    for (let n = hurry ? 4 : wait.current < 0 ? 1 : 0; n > 0 && tags.length; n--) {
      wait.current = .05; const i = turn.current++ % tags.length, t = tags[i], s = list[i], l: Live | undefined = lives.current[t.key]
      if (l && s.ok && s.piece) { at.copy(s.at).applyMatrix4(l.root.matrixWorld); line.origin.copy(camera.position); line.direction.copy(at).sub(camera.position).normalize(); const far = at.distanceTo(camera.position), first = along(l, v, line, 0)
        if (!first || first.index === s.piece.index || first.distance > far - (s.seen || l.table.isClear(s.piece.index) ? Math.max(.0012, s.piece.size * .06) : 1e-4)) { s.seen = 1; s.failed = s.missed = 0 }
        else if (!s.seen || ++s.missed > 2) { // a breath in front of it does not make it blink
          s.seen = 0; s.failed++; if (t.onFace) continue
          if (++s.nth === TRIES) { s.nth = 0; s.which++ } aim(s, l, refs.current.box[i])
        }
      }
    }
    for (const list_ of Object.values(sides)) {
      list_.sort((p, q) => p.want - q.want); const free = band.current, low = free ? free.top * size.height + gap * .7 : small ? size.height * .2 : 120, high = free ? free.bottom * size.height - gap * .5 : size.height * (small ? .82 : .86); let last = low - gap
      for (const p of list_) { p.y = Math.max(p.want, last + gap); last = p.y } let next = high + gap; for (let k = list_.length - 1; k >= 0; k--) { list_[k].y = Math.min(list_[k].y, next - gap); next = list_[k].y }
      for (const p of list_) {
        const s = list[p.i], t = tags[p.i], box = refs.current.box[p.i]!, e = edges.get(t.key)!, w = box.offsetWidth, out = small ? 8 : 26, x = s.side < 0 ? Math.max(small ? 6 : 46 + Math.min(size.width * .33, 640), Math.min(e[0] - out - w, size.width - 2 * w)) : Math.min(size.width - w - 6, Math.max(e[1] + out, w)); s.y = Number.isNaN(s.y) || Math.abs(s.y - p.y) > 200 ? p.y : T.MathUtils.damp(s.y, p.y, 14, delta)
        box.style.transform = `translate(${x.toFixed(1)}px, ${(s.y - box.offsetHeight / 2).toFixed(1)}px)`; const l = refs.current.line[p.i], d = refs.current.dot[p.i]
        if (l) { l.setAttribute('x1', String(s.side < 0 ? x + w + 4 : x - 4)); l.setAttribute('y1', s.y.toFixed(1)); l.setAttribute('x2', p.x.toFixed(1)); l.setAttribute('y2', p.want.toFixed(1)) } if (d) { d.setAttribute('cx', p.x.toFixed(1)); d.setAttribute('cy', p.want.toFixed(1)) }
      }
    }
    tags.forEach((_t, i) => { const s = list[i], on = s.ok && s.seen > 0, box = refs.current.box[i]; if (box) { box.style.opacity = on ? '1' : '0'; box.style.pointerEvents = on ? 'auto' : 'none'; box.tabIndex = on ? 0 : -1 } for (const e of [refs.current.line[i], refs.current.dot[i]]) if (e) e.style.opacity = on ? '1' : '0' })
  })
  return null
}
