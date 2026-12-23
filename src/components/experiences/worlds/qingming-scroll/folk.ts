import * as T from 'three'
import { Clips, type Clip } from './acts'
import { footing } from './land'
import { loadPeople, type People, type Shape } from './people'
import { HELD, propShapes } from './props'

export type FolkKind = 'worker' | 'scholar' | 'woman' | 'porter' | 'sack' | 'hat' | 'child' | 'sit' | 'lean' | 'haul' | 'wave' | 'rider' | 'monk' | 'taoist' | 'beggar' | 'seller' | 'waiter' | 'groom' | 'bearer' | 'camelman' | 'teller' | 'clerk' | 'boatman' | 'old'
export type BeastKind = 'donkey' | 'mule' | 'horse' | 'ox' | 'camel' | 'pig' | 'dog'
export type Actor = {
  kind: FolkKind | BeastKind; x: number; y: number; z: number; turn: number; size: number; dress: number; phase: number; pace: number; /** On a boat, not on the street. */ ride?: boolean
  /** What they are doing, from acts.ts; left out, their kind decides. */ act?: string
  /** Fixed parts of the look; the rest is drawn by lot. */ look?: Partial<Wear>; /** Height against the pattern. */ tall?: number
}
export type Wear = { head: string; outfit: string; hat: string | null; beard: string | null; /** Things in the hands; empty for none. */ props: readonly string[]; coat: string; lower: string; trim: string; sash: string; cap: string; shoe: string; tall: number }

/** Undyed hemp, ash blue, tea, madder, ochre: colours that plants and earth give. */
const PLAIN = ['#cdbb92', '#dccfae', '#b9a67c', '#8e9a9b', '#6d7f88', '#a58a62', '#8a7253', '#7b8a6a', '#9c8f82', '#c4b08a', '#74685a', '#93705a'], FINE = ['#d8cba8', '#57676f', '#6b5a4b', '#8a5a48', '#4f5a52', '#a9987a', '#5c5a55', '#7f8f96', '#b7a88c'], GAY = ['#c08f76', '#8fa38a', '#c9b27c', '#8aa0a8', '#d8c6a8', '#a8655a', '#b0989c', '#7f9477'], KIDS = ['#b5523b', '#c98f4e', '#7f9a8c', '#d9c69a', '#8aa0b0', '#c47a66']
const LOWER = ['#d6c8a4', '#b3a27c', '#8f8570', '#6f6a5e', '#c2b08a', '#7d8a8c'], CAPS = ['#38322d', '#34302c', '#3a3b3d', '#4a5359', '#38322d', '#5d5447', '#cfc2a0', '#4a3a31', '#3f4a45'], GAUZE = '#2b2724', TRIMS = ['#e2d6b8', '#4a443c', '#6a5848', '#d2c096', '#3f484a'], SASH = ['#7c4b39', '#55626a', '#8f8064', '#3f3a35', '#a5674c', '#6f8054'], SHOES = ['#38322c', '#574738', '#4a4f50'], STRAW = '#b99d64'
/** Same lot for the same person on every visit. */
const lots = (a: Actor, i: number) => { let s = Math.imul(i + 11, 0x9e3779b1) ^ Math.round(a.dress * 977 + a.turn * 131); return () => { s = Math.imul(s ^ s >>> 15, 0x2c1b3c6d); s = Math.imul(s ^ s >>> 12, 0x297a2d39); s ^= s >>> 15; return (s >>> 0) / 4294967296 } }
const MEN = ['m1', 'm2', 'm3', 'm4', 'm5', 'm6', 'm7']
function dress(a: Actor, r: () => number): Wear {
  const one = <A>(l: readonly A[]) => l[Math.min(l.length - 1, r() * l.length | 0)]!, may = <A>(p: number, x: () => A) => r() < p ? x() : null, k = a.kind
  const man = (o: Partial<Wear>): Wear => { const head = r() < 0.13 ? one(['old1', 'old2']) : one(MEN), old = head.startsWith('old'); return { head, outfit: 'short', hat: 'hat-m-cloth', beard: old ? one(['long', 'long', 'full']) : may(0.55, () => one(['moustache', 'moustache', 'goatee', 'goatee', 'full'])), props: [], coat: one(PLAIN), lower: one(LOWER), trim: one(TRIMS), sash: one(SASH), cap: one(CAPS), shoe: one(SHOES), tall: 0.98 + r() * 0.09, ...o } }
  const wear = (): Wear => {
    if (k === 'woman') { const rich = r() < 0.55, old = r() < 0.16; return { head: old ? 'w3' : one(['w1', 'w1', 'w2']), outfit: rich ? 'lady' : 'wife', hat: rich ? one(['hat-w-high', 'hat-w-high', 'hat-w-low', 'hat-w-veil']) : one(['hat-w-low', 'hat-w-scarf']), beard: null, props: [], coat: one(GAY), lower: one(['#d6c8a4', '#b9a488', '#94a093', '#a87a68', '#c9b592']), trim: rich ? one(['#e2d6b8', '#7c4b39', '#55626a']) : one(['#d6c8a4', '#6f7f84', '#b9a67c']), sash: one(['#b5523b', '#6f8054', '#5e7378', '#c9a566', '#8a5a48']), cap: STRAW, shoe: one(['#7c4b39', '#4a4f50', '#8a7253']), tall: 1.02 + r() * 0.06 } }
    if (k === 'child') { const small = r() < 0.4, girl = r() < 0.35; return { head: one(['k1', 'k2']), outfit: small ? 'top' : 'boy', hat: girl ? 'hat-k-buns' : one(['hat-k-tuft', 'hat-k-tufts']), beard: null, props: [], coat: one(KIDS), lower: small ? one(['#b5523b', '#d9c69a', '#8aa0b0']) : one(LOWER), trim: one(['#e2d6b8', '#55626a', '#7c4b39']), sash: one(['#b5523b', '#c9a566', '#5e7378']), cap: GAUZE, shoe: one(SHOES), tall: small ? 0.72 : 0.84 + r() * 0.1 } }
    if (k === 'scholar') { const robe = r() < 0.55; return man({ head: one(['m5', 'm6', 'm2', 'm1', 'old2', 'm3']), outfit: robe ? 'robe' : 'gown', hat: robe ? one(['hat-m-tall', 'hat-m-tall', 'hat-m-futou', 'hat-m-knot']) : 'hat-m-futou', beard: one(['goatee', 'long', 'moustache', 'goatee', null, 'long']), coat: one(FINE), cap: GAUZE, trim: one(['#4a443c', '#e2d6b8', '#3f484a', '#6a5848']), sash: one(['#4a443c', '#7c4b39', '#8f8064']) }) }
    if (k === 'clerk') return man({ head: one(['m5', 'm6', 'm2']), outfit: 'gown', hat: 'hat-m-futou', coat: one(['#d8cba8', '#8e9a9b', '#a9987a']), cap: GAUZE })
    if (k === 'rider') return man({ head: one(['m2', 'm6', 'm5']), outfit: 'gown', hat: one(['hat-m-futou', 'hat-m-travel', 'hat-m-futou']), beard: one(['goatee', 'moustache', 'long']), coat: one(['#8a5a48', '#57676f', '#d8cba8']), cap: GAUZE })
    if (k === 'monk') return man({ head: 'monk', outfit: 'monk', hat: null, beard: null, coat: one(['#a58a62', '#8f8570', '#b3a27c']), trim: one(['#9a5f45', '#8a7253', '#a8655a']) })
    if (k === 'taoist') return man({ head: one(['old2', 'm3', 'm6']), outfit: 'robe', hat: 'hat-m-taoist', beard: 'long', coat: one(['#57676f', '#d8cba8', '#7b8a6a']), trim: '#3f3a35', cap: '#6a4a34', sash: '#4a443c' })
    if (k === 'beggar') return man({ head: one(['old1', 'm3', 'm4']), outfit: one(['vest', 'tunic']), hat: one(['hat-m-knot', 'hat-m-bald', 'hat-m-knot']), beard: one(['full', 'full', 'long']), coat: one(['#74685a', '#8a7253', '#6f6a5e']), lower: '#8f8570', cap: '#5f4631', shoe: '#7d6a4a', sash: '#5f5646' })
    if (k === 'old') return man({ head: one(['old1', 'old2']), outfit: one(['gown', 'short', 'robe']), hat: one(['hat-m-bald', 'hat-m-cloth', 'hat-m-futou']), beard: 'long' })
    if (k === 'camelman') return man({ head: 'hu', outfit: 'gown', hat: 'hat-m-felt', beard: 'full', coat: one(['#8a5a48', '#93705a', '#6b5a4b']), cap: one(['#d2c096', '#8a7253', '#5b4238']), sash: '#4a3a2c' })
    if (k === 'teller') return man({ head: 'm3', outfit: 'gown', hat: 'hat-m-futou', beard: 'long', coat: '#8e9a9b', cap: GAUZE })
    if (k === 'waiter') return man({ head: one(['m5', 'm7', 'm1']), outfit: 'short', hat: 'hat-m-cloth', beard: may(0.25, () => 'moustache'), coat: one(['#dccfae', '#8e9a9b', '#cdbb92']), cap: one(['#38322d', '#d9ccaa']) })
    if (k === 'seller' || k === 'sit') return man({ outfit: one(['short', 'gown', 'tunic', 'short']), hat: one(['hat-m-cloth', 'hat-m-futou', 'hat-m-cloth', 'hat-m-knot', 'hat-m-straw']) })
    if (k === 'groom' || k === 'bearer') return man({ outfit: 'tunic', hat: 'hat-m-futou', cap: GAUZE, coat: k === 'bearer' ? one(['#8e9a9b', '#7b8a6a']) : one(['#b9a67c', '#93705a', '#8e9a9b']), shoe: STRAW })
    if (k === 'hat') return man({ outfit: one(['tunic', 'short', 'gown']), hat: one(['hat-m-bamboo', 'hat-m-bamboo', 'hat-m-straw', 'hat-m-travel']), shoe: STRAW })
    if (k === 'boatman' || k === 'haul' || k === 'sack' || k === 'porter') { const bare = r() < (k === 'porter' ? 0.25 : 0.42); return man({ head: one(['m4', 'm3', 'm1', 'm7', 'm4', 'old1']), outfit: bare ? 'vest' : one(['tunic', 'tunic', 'short']), hat: one(['hat-m-cloth', 'hat-m-cloth', 'hat-m-knot', k === 'sack' ? 'hat-m-cloth' : 'hat-m-bamboo']), shoe: STRAW }) }
    return man({ outfit: one(['short', 'tunic', 'tunic', 'gown', 'vest', 'short']), hat: one(['hat-m-cloth', 'hat-m-cloth', 'hat-m-cloth', 'hat-m-futou', 'hat-m-knot', 'hat-m-straw']) })
  }
  const w = { ...wear(), ...a.look }
  if (!a.look?.cap) { if (/bamboo|straw|veil/.test(w.hat ?? '')) w.cap = one(['#b99d64', '#c7ad74', '#a68a54']); else if (/futou|wings|tall|travel/.test(w.hat ?? '')) w.cap = GAUZE; else if (/knot|bald/.test(w.hat ?? '')) w.cap = '#7a5a3c' }
  if (!a.look?.shoe && (w.outfit === 'tunic' || w.outfit === 'vest')) w.shoe = STRAW
  return w
}
const num = (r: () => number, lo: number, hi: number) => (lo + r() * (hi - lo)).toFixed(1)
/** Somebody's own way of doing what their kind does. */
function doing(a: Actor, r: () => number, wide: boolean): string {
  if (a.act) return a.act
  const one = (l: readonly string[]) => l[Math.min(l.length - 1, r() * l.length | 0)]!, look = num(r, -0.5, 0.5), hand = r() < 0.4 ? '~' : '', k = a.kind
  if (a.pace > 0 && !a.ride) {
    if (k === 'porter') return `porter:${num(r, -0.6, 0.6)}${hand}`; if (k === 'sack') return `sack${hand}`; if (k === 'haul') return `haul:${r() < 0.4 ? 1 : 0}${hand}`; if (k === 'hat') return one(['staff', 'pack', 'staff', 'walk:0.5', 'porter:0']) + hand; if (k === 'child') return one(['romp', 'walk:0.8', 'romp']) + hand
    if (k === 'old') return `old${hand}`; if (k === 'taoist') return `amble:${look}${hand}`; if (k === 'rider') return 'ride:1.2:1'; if (k === 'woman') return one(['glide:0', `glide:${look}`, 'shade', 'walk:0', 'carry']) + hand; if (k === 'scholar') return one(wide ? [`amble:${look}`, 'glide:0.2', `amble:${look}`, 'shade'] : [`stroll:${look}`, 'glide:0.2', 'walk:0', `stroll:${look}`, 'shade']) + hand; if (k === 'monk') return one(['staff', 'glide:0', 'amble:0']) + hand
    if (k === 'waiter') return `tray${hand}`; if (k === 'groom' || k === 'camelman') return `lead${hand}`; if (k === 'bearer') return 'bear'
    return one(['walk:0', 'walk:0.5', 'walk:1', 'walk:0.5', 'carry', 'headload', 'pack', `stroll:${look}`]) + hand
  }
  if (k === 'sit') return one([`sit:${look}`, `chat:${look}`, 'drink', 'fan:0.44', `sit:${look}`]) + hand; if (k === 'seller') return `tend${hand}`; if (k === 'lean') return one([`lean:${look}`, `lean:${look}:1`, `point:${look}`, `lean:${look}`, `shout:${look}`]) + hand; if (k === 'wave') return one([`wave:${look}`, `shout:${look}`, `clear:${look}`]) + hand
  if (k === 'haul') return `tug${hand}`; if (k === 'teller') return 'tale'; if (k === 'beggar') return `beg${hand}`; if (k === 'waiter') return `hold:${look}`; if (k === 'groom') return 'rein'; if (k === 'clerk') return 'write'; if (k === 'sack') return 'sack'; if (k === 'porter') return `portstand${hand}`; if (k === 'child') return one([`point:${look}`, `wait:${look}`, `akimbo:${look}`, `fold:${look}`, 'judge']) + hand
  if (k === 'woman') return one([`fold:${look}`, 'judge', `hold:${look}`, `talk:${look}`, `fold:${look}`, 'cradle']) + hand; if (k === 'scholar') return one([wide ? `fold:${look}` : `behind:${look}`, `fold:${look}`, 'ponder', `talk:${look}`, 'fan', 'bow']) + hand; if (k === 'hat') return one([`grip:${look}`, `wait:${look}`]) + hand
  return one([`wait:${look}`, `akimbo:${look}`, `talk:${look}`, `fold:${look}`, `hold:${look}`, `wait:${look}`, 'yawn']) + hand
}
const BARE: Record<string, readonly [string, string]> = { donkey: ['donkey', '#7d7263'], mule: ['mule', '#5e4d3f'], horse: ['horse', '#8d6b4c'], ox: ['ox', '#7a5a3e'], camel: ['camel', '#ad8652'], pig: ['pig', '#4b423a'], dog: ['dog', '#8f7348'] }
type Member = { a: Actor; row: number; parts: Bunch[]; clip: Clip; rate: number; skew: readonly [number, number, number]; seed: number; still: boolean; slope: [number, number] | null }
/** All instances of one mesh, at three sizes. The plainest one is filled in order: people far off, those half way, those close by. The picture draws the first lot, shadows the first two, the reflection all of them; `shade` throws the shadows of those close by. */
type Layer = { mesh: T.Mesh; g: T.InstancedBufferGeometry; data: Float32Array; buf: T.InstancedInterleavedBuffer; n: number; /** How many the picture shows, and how many throw shadows. */ seen: number; cast: number }
/** Things too small to be missed on somebody forty pixels tall. */
const TINY = new Set(['bowl', 'begbowl', 'brush', 'cane', 'knife', 'mallet', 'whip', 'foldfan', 'roundfan', 'scroll', 'shoes', 'pot', 'jug', 'gift', 'rein'].map(n => `prop-${n}`))
type Bunch = { layers: (Layer | null)[]; shade: Layer | null; room: number; beard: boolean; /** Half way off already the plainest mesh. */ plain: boolean }
const STRIDE = 16
/** All the people and animals of the town. They share one skeleton table and one paint, and are put together from heads, clothes, hats and things in their hands. */
export class Crowd {
  readonly group = new T.Group(); readonly list: Actor[] = []; private members: Member[] = []; private bunches: Bunch[] = []; private trash: { dispose(): void }[] = []; private gone = false; private clock = 0; private last = 0; private frustum = new T.Frustum(); private ready_: () => void = () => {}
  /** Settles when the people have arrived. */
  readonly ready = new Promise<void>(r => { this.ready_ = r })
  add(kind: Actor['kind'], x: number, y: number, z: number, turn: number, dress = 0, pace = 0, act?: string, look?: Partial<Wear>): Actor { const a: Actor = { kind, x, y, z, turn, size: 1, dress, phase: Math.abs(x * 1.7 + z * 2.3) % 6.283, pace, act, look }; this.list.push(a); return a }
  /** `near` thins people out right before the eyes and can leave holes, `far` is the quicker paint. */
  build(near: T.Material, far: T.Material): void { loadPeople().then(p => { if (this.gone) { p.faces.dispose(); p.cloth.dispose() } else this.fill(p, near, far) }).catch(e => { console.warn('qingming people', e) }) }
  private fill(p: People, shy: T.Material, plain: T.Material): void {
    const clips = new Clips(p.rigs), looks = new Float32Array(this.list.length * 8 * 4), c = new T.Color(), counts = new Map<string, number>(), sets: { a: Actor; names: string[]; clip: Clip; r: () => number; chin: readonly [number, number, number] }[] = []
    this.list.forEach((a, i) => {
      const r = lots(a, i), put = (slot: number, hex: string | readonly [number, number, number], k = 1) => { typeof hex === 'string' ? c.set(hex) : c.setRGB(hex[0] ** 2, hex[1] ** 2, hex[2] ** 2); looks.set([c.r * k, c.g * k, c.b * k, 1], (i * 8 + slot) * 4) }, beast = BARE[a.kind]
      if (beast) {
        const info = p.beasts[beast[0]]!, act = a.act ?? (a.pace > 0 ? 'walk' : 'stand'), id = `${beast[0]}|${act}`, d = info.clips[act] ?? info.clips.walk!; let clip = clips.has(id)
        if (!clip) { const raw = atob(d.rows), bytes = Uint8Array.from(raw, q => q.charCodeAt(0)), half = new Int16Array(bytes.buffer), rows = Array.from({ length: d.n }, (_, k) => Float32Array.from(half.subarray(k * 384, k * 384 + 384), q => q / 8192)); clip = clips.put(id, rows, d.rate, d.gait) }
        const tones = a.look?.coat ? [a.look.coat] : a.kind === 'horse' ? ['#8d6b4c', '#b9a88c', '#5e4636'] : a.kind === 'ox' ? ['#7a5a3e', '#8f6a45', '#5f4a3a'] : a.kind === 'dog' ? ['#8f7348', '#4b423a', '#c0a878'] : a.kind === 'donkey' ? ['#7d7263', '#6a6157', '#8f8370'] : [beast[1]]
        put(0, tones[r() * tones.length | 0]!, 0.92 + r() * 0.16); put(1, a.look?.coat ?? '#8a5a48'); put(2, '#b99d64'); put(3, '#d9ccaa'); put(4, '#5b4238'); put(5, '#4a3a2c'); put(6, '#2e2621'); put(7, '#38322c')
        const names = [`beast-${beast[0]}`, ...(a.look?.props ?? []).map(q => `load-${q}${beast[0] === 'mule' ? '-mule' : ''}`)]; for (const n of names) { if (!p.shapes.has(n)) p.shapes.set(n, propShapes(n)); counts.set(n, (counts.get(n) ?? 0) + 1) } sets.push({ a, names, clip, r, chin: [0, 0, 0] }); return
      }
      const w = dress(a, r), act = doing(a, r, w.outfit === 'robe' || w.outfit === 'monk'), head = p.heads[w.head]!, name = act.replace('~', '').split(':')[0]!, held = HELD[name], props = a.look?.props ?? (held ? [held[Math.min(held.length - 1, r() * held.length | 0)]!] : [])
      const g = head.gray, tan = 0.94 + r() * 0.1; put(0, [head.skin[0] * tan, head.skin[1] * tan, head.skin[2] * tan]); put(1, w.coat, 0.94 + r() * 0.1); put(2, w.lower); put(3, w.trim); put(4, w.sash); put(5, w.cap); put(6, [0.3 * (1 - g) + 0.82 * g, 0.27 * (1 - g) + 0.80 * g, 0.25 * (1 - g) + 0.76 * g]); put(7, w.shoe)
      const rig = p.outfits[w.outfit] === head.rig ? head.rig : p.outfits[w.outfit]!, names = [`head-${w.head}`, `out-${w.outfit}`, ...(w.hat ? [w.hat] : []), ...(w.beard ? [`beard-${w.beard}`] : []), ...props.map(q => `prop-${q}`), `skull-${w.head === 'monk' ? 'monk' : head.rig}`]
      for (const n of names) { if (n.startsWith('prop-') && !p.shapes.has(n)) p.shapes.set(n, propShapes(n.slice(5))); if (n.startsWith('skull-') && !p.shapes.has(n)) p.shapes.set(n, [null, null, p.shapes.get(`head-${w.head}`)![2]!]); if (p.shapes.has(n)) counts.set(n, (counts.get(n) ?? 0) + 1) }
      sets.push({ a, names: names.filter(n => p.shapes.has(n)), clip: clips.get(rig, act), r, chin: head.chin }); a.tall = w.tall
    })
    const bones = clips.texture(), tints = new T.DataTexture(looks, 8, this.list.length, T.RGBAFormat, T.FloatType); tints.minFilter = tints.magFilter = T.NearestFilter; tints.needsUpdate = true; this.trash.push(bones, tints, p.faces, p.cloth)
    for (const m of [shy, plain]) { const u = m.userData.folk as Record<'uBones' | 'uLooks' | 'uFaces' | 'uCloth', T.IUniform>; u.uBones.value = bones; u.uLooks.value = tints; u.uFaces.value = p.faces; u.uCloth.value = p.cloth }
    const depth = plain.userData.depth as T.Material, layer = (s: Shape, room: number, shadow: 'only' | 'far' | 'none', material: T.Material): Layer => {
      const g = new T.InstancedBufferGeometry(); for (const [k, v] of Object.entries(s.attributes)) g.setAttribute(k, v); g.setIndex(s.index); const data = new Float32Array(room * STRIDE), buf = new T.InstancedInterleavedBuffer(data, STRIDE); buf.setUsage(T.DynamicDrawUsage); ['iA', 'iB', 'iC', 'iD'].forEach((n, k) => g.setAttribute(n, new T.InterleavedBufferAttribute(buf, 4, k * 4))); g.instanceCount = 0; g.boundingSphere = new T.Sphere(new T.Vector3(), 1e5)
      const mesh = new T.Mesh(g, material); mesh.customDepthMaterial = depth; mesh.frustumCulled = false; mesh.castShadow = shadow !== 'none'; mesh.receiveShadow = true; const l: Layer = { mesh, g, data, buf, n: 0, seen: 0, cast: 0 }
      if (shadow !== 'none') { mesh.onBeforeShadow = () => { g.instanceCount = l.cast }; mesh.onAfterShadow = () => { g.instanceCount = l.seen } }
      this.group.add(mesh); this.trash.push(g); return l
    }
    const made = new Map<string, Bunch>()
    for (const [n, room] of counts) { const q = p.shapes.get(n)!, near = Math.min(room, 48), usual = n.includes('veil') ? shy : plain, far = n.startsWith('head-') || n.startsWith('beard-') || TINY.has(n) ? null : q[2] ?? q[1] ?? q[0], same = !!far && q[1] === far; made.set(n, { room: near, plain: same, beard: n.startsWith('beard-'), layers: [q[0] ? layer(q[0], near, 'none', shy) : null, q[1] && !same ? layer(q[1], room, 'none', usual) : null, far ? layer(far, room, 'far', usual) : null], shade: q[1] && !same && !TINY.has(n) ? layer(q[1], near, 'only', plain) : null }) }
    this.bunches = [...made.values()]
    this.members = sets.map(({ a, names, clip, r, chin }, i) => ({ a, row: i, parts: names.map(n => made.get(n)!), clip, rate: clip.rate * (0.85 + r() * 0.3), skew: chin, seed: r(), still: a.pace === 0 && !a.ride, slope: null }))
    this.ready_()
  }
  /** Writes positions; anyone far from the eye or out of the picture is left out. */
  update(eye: T.Vector3, reach: number, close: number, camera?: T.PerspectiveCamera): void {
    const now = performance.now() / 1000; this.clock += Math.min(0.1, Math.max(0, now - this.last)); this.last = now; if (!this.members.length) return
    for (const b of this.bunches) { for (const l of b.layers) if (l) l.n = l.seen = l.cast = 0; if (b.shade) b.shade.n = 0 }
    const rows: Member[][] = [[], [], []]
    // Size on the screen decides how finely somebody is drawn.
    const zoom = camera ? 1 / Math.tan(camera.fov * Math.PI / 360) : 3.7, ball = new T.Sphere(), tight = close * close; if (camera) this.frustum.setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); const wide = reach * reach
    for (const m of this.members) {
      const a = m.a; if (a.size === 0) continue; const d2 = (a.x - eye.x) ** 2 + (a.y + 1 - eye.y) ** 2 + (a.z - eye.z) ** 2; if (d2 > wide) continue
      if (camera) { ball.center.set(a.x, a.y + 1, a.z); ball.radius = 4.5; if (!this.frustum.intersectsSphere(ball)) continue }
      const near = d2 / (zoom * zoom); rows[near < tight && rows[0]!.length < (d2 < 9 ? 48 : 40) ? 0 : near < tight * 5 ? 1 : 2]!.push(m)
    }
    for (const level of [2, 1, 0] as const) for (const m of rows[level]!) {
      const a = m.a
      let slope = m.slope; if (!slope) { const e = 0.3, s = Math.sin(a.turn), c = Math.cos(a.turn), h = (x: number, z: number) => footing(a.x + x, a.z + z); slope = a.ride || Math.abs(a.y - h(0, 0)) > 0.4 ? [0, 0] : [(h(s * e, c * e) - h(-s * e, -c * e)) / (2 * e), (h(c * e, -s * e) - h(-c * e, s * e)) / (2 * e)]; for (const k of [0, 1] as const) if (Math.abs(slope[k]) > 0.8) slope[k] = 0; if (m.still) m.slope = slope }
      const phase = m.clip.rate ? this.clock * m.rate + m.seed : a.phase / 6.2832 * m.clip.gait + m.seed, share = phase - Math.floor(phase), size = a.size * (a.tall ?? 1)
      const write = (l: Layer, beard: boolean) => { const o = l.n++ * STRIDE, D = l.data; D[o] = a.x; D[o + 1] = a.y; D[o + 2] = a.z; D[o + 3] = a.turn; D[o + 4] = size; D[o + 5] = share; D[o + 6] = m.clip.row; D[o + 7] = m.clip.n; D[o + 8] = m.row; D[o + 9] = slope![0]; D[o + 10] = slope![1]; D[o + 11] = m.seed; D[o + 12] = beard ? m.skew[0] : 0; D[o + 13] = beard ? m.skew[1] : 0; D[o + 14] = beard ? m.skew[2] : 0; D[o + 15] = level }
      for (const b of m.parts) { const l = b.layers[level], far = b.layers[2]; if (l && level < 2 && l.n * STRIDE < l.data.length) { write(l, b.beard); l.seen++ } if (far) { write(far, b.beard); if (level === 2 || (level === 1 && b.plain)) far.seen++; if (level || !b.shade) far.cast++ } if (!level && b.shade && b.shade.n < b.room) { write(b.shade, b.beard) } }
    }
    for (const b of this.bunches) for (const l of [...b.layers, b.shade]) if (l) { if (l === b.shade) l.cast = l.n; l.g.instanceCount = l.seen; l.mesh.visible = l.n > 0; if (l.n) { l.buf.clearUpdateRanges(); l.buf.addUpdateRange(0, l.n * STRIDE); l.buf.needsUpdate = true } }
  }
  /** In the water everyone is drawn at their plainest. */
  reflect(on: boolean): void { for (const b of this.bunches) { const [fine, half, far] = b.layers; for (const l of [fine, half]) if (l) l.g.instanceCount = on ? 0 : l.seen; if (far) far.g.instanceCount = on ? far.n : far.seen }
  }
  dispose(): void { this.gone = true; this.trash.forEach(t => t.dispose()) }
}
