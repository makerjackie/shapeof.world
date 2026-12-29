/** The material bench and open pit share a sky and a set of textures. */
import * as T from 'three'
import { Bench, SLAB } from './bench'
import { pitScale, type Room } from './frame'
import { clamp, mix, ramp, reclaim, type Live } from './model'
import { HEAPS } from './numbers'
import { OldPhones } from './old'
import { Quarry, type RockTable } from './quarry'
import { LENS, quarrySky } from './studio'

export type MiningFiles = { rocks: string; skin: string; one: string; row: string; heaps: string; table: RockTable }
type View = { x: number; y: number; z: number; yaw: number; pitch: number; reach: number; rx: number; ry: number; rz: number }
const HOME = new T.Vector3(-6, 0, -74)

export class Mining {
  readonly group = new T.Group()
  readonly quarry: Quarry
  readonly bench: Bench
  readonly old: OldPhones
  private sky = quarrySky()
  private v?: View
  private rocks?: Promise<void>
  private heaps?: Promise<void>
  private rocksFailed = false
  private heapsFailed = false
  private sorted = 0
  private grown = 1
  private key = ''
  settled = false
  private focus = new T.Vector3()
  constructor(private files: MiningFiles, env: T.Texture | null, private fine: boolean) {
    this.quarry = new Quarry(fine)
    this.bench = new Bench(this.quarry, env, fine)
    this.old = new OldPhones(this.quarry, env)
    this.group.add(this.sky, this.quarry.group, this.bench.group, this.old.group)
  }
  // A late response belongs to the chapter that requested it. It must
  // never stop the phone if the reader has already walked back to it.
  prepare(mode: Live['mode']): 'loading' | 'ready' | 'materials' {
    this.rocks ??= this.quarry.open(this.files, this.files.table, this.fine).catch(() => { this.rocksFailed = true })
    const weigh = mode === 'weigh'
    if (weigh) this.heaps ??= this.bench.open(this.files.heaps).catch(() => { this.heapsFailed = true })
    if (this.rocksFailed || (weigh && this.heapsFailed)) return 'materials'
    return this.quarry.table && (!weigh || this.bench.ready) ? 'ready' : 'loading'
  }
  /** Frame the piles by their measured radii, including every grain in the
   * overview. Logarithmic distance interpolation keeps the tiny end legible. */
  private goal(l: Live, room: Room, height: number): View {
    const tall = room.tall, A = room.width / room.height
    const scale = height / room.height / l.hand.zoom
    const fit = (x: number, y: number) => Math.max(x / A, y)
    const turn = l.hand.yaw * .72, tip = (a: number) => clamp(a + l.hand.pitch * .7, .05, 1.4)
    if (l.mode === 'weigh') {
      const { stops, half } = this.bench
      const f = clamp(l.walk) * HEAPS.length, i = Math.floor(f), k = ramp((f - i - .18) / .64)
      const at = (j: number): [number, number, number, number, number] => {
        if (j === 0) return [0, .42, tall ? 1.1 : .68, fit(half.x * 1.09, half.y * .9), tall ? 1.04 : .84]
        const s = stops[j - 1]
        if (s.id === 'gold') return [s.at.x + .13, .082, s.at.z - .07, fit(.74, .35), .55]
        const radius = Math.max(.22, s.reach)
        return [s.at.x, s.tall * .4, s.at.z, fit(radius * 1.38, radius * 1.22), j === HEAPS.length ? .55 : .52]
      }
      const a = at(i), b = at(Math.min(HEAPS.length, i + 1))
      const reach = Math.exp(mix(Math.log(a[3]), Math.log(b[3]), k)) * scale
      return { x: SLAB.x + mix(a[0], b[0], k), y: SLAB.y + mix(a[1], b[1], k), z: SLAB.z + mix(a[2], b[2], k),
        yaw: turn - (tall ? 0 : .06), pitch: tip(mix(a[4], b[4], k)), reach, rx: SLAB.x + half.x - 5.2, ry: SLAB.y + .42, rz: SLAB.z - 1 }
    }
    // In the opening shot the handset stands on the near edge of the
    // pile. The later weight comparison still shows its entire footprint.
    if (l.opening) return {
      rx: tall ? 10 : 14, ry: 7.48, rz: tall ? -23 : -30,
      x: tall ? 2 : -5, y: 7, z: tall ? -55 : -70,
      yaw: turn + (tall ? -.045 : .15), pitch: tip(tall ? .085 : .064),
      reach: height / (2 * pitScale(room) * l.hand.zoom),
    }
    const phone = { rx: 30, ry: 7.5, rz: -49 }
    if (l.rock === 'one') return { ...phone, x: 1, y: 11, z: -65, yaw: turn - .054, pitch: tip(.069), reach: fit(45, 26) * scale }
    if (l.rock === 'sort') {
      const t = this.files.table, i = l.ore - 1
      if (i >= 0) {
        const r = t.reach[i] * 10
        return { ...phone, x: HOME.x + t.at[i] * 10, y: r * .38, z: HOME.z,
          yaw: turn - .13, pitch: tip(.28), reach: fit(r * 1.55, r * .99) * scale }
      }
      return { ...phone, rx: -80, rz: -43, x: tall ? -64 : -30, y: 11, z: -70,
        yaw: turn + (tall ? -1.13 : -.69), pitch: tip(tall ? .26 : .096), reach: fit(tall ? 71 : 105, 39) * scale }
    }
    const r = this.grown
    return { ...phone, x: 0, y: 7 + r * 6.4, z: -57, yaw: turn + .046,
      pitch: tip(tall ? .145 : .089), reach: fit(33 + r * 28, 20 + r * 11) * scale }
  }
  draw(l: Live, room: Room, gl: T.WebGLRenderer, c: T.PerspectiveCamera, g: T.Group, width: number, height: number, dt: number, switched: boolean) {
    const { quarry: q, old, bench } = this
    const weigh = l.mode === 'weigh', sort = !weigh && l.rock === 'sort', compare = !weigh && l.rock === 'old'
    const key = weigh ? 'weigh' : l.rock
    if (weigh) bench.lay(room.tall)
    const now = l.still || !this.v || switched
    const big = compare ? reclaim(l.phones).scale : 1
    const flow = !now && this.key === key
    this.sorted = flow ? clamp(this.sorted + (sort ? 1 : -1) * dt / 1.9) : sort && !now && !l.ore ? 0 : Number(sort)
    this.grown = mix(this.grown, big, flow ? 1 - Math.exp(-dt * 8) : 1)
    if (Math.abs(this.grown - big) < .001) this.grown = big
    this.key = key
    const s = q.set
    s.uSort.value = this.sorted
    s.uName.value = ramp(this.sorted * 1.4 - .3)
    s.uBig.value = 10 * this.grown
    q.heap.scale.setScalar(this.grown)
    q.heap.position.copy(HOME)
    if (compare) q.heap.position.x = -12 - 7 * this.grown
    old.group.visible = compare
    if (compare) {
      old.group.position.set(22 + this.grown * 12, 0, -54)
      old.setCount(l.phones)
    }
    bench.group.visible = weigh
    const goal = this.goal(l, room, height), v = this.v ??= { ...goal }
    const rate = now ? 1 : 1 - Math.exp(-dt * (weigh ? 9 : 6.5))
    this.settled = this.grown === big && this.sorted === Number(sort)
    for (const k of Object.keys(goal) as (keyof View)[]) {
      v[k] = k === 'reach' ? Math.exp(mix(Math.log(v[k]), Math.log(goal[k]), rate)) : mix(v[k], goal[k], rate)
      if (Math.abs(goal[k] - v[k]) > .0001) this.settled = false
      else v[k] = goal[k]
    }
    // The same perspective on tall and wide screens. Change the field
    // of view rather than moving the eye through the foreground handset.
    const far = l.opening ? 100 : v.reach / LENS, cp = Math.cos(v.pitch)
    c.zoom = l.opening ? far * LENS / v.reach : 1
    c.position.set(v.x + Math.sin(v.yaw) * cp * far, Math.max(1, v.y + Math.sin(v.pitch) * far), v.z + Math.cos(v.yaw) * cp * far)
    c.lookAt(v.x, v.y, v.z)
    c.near = Math.max(.015, far * .04); c.far = 80000
    c.setViewOffset(width, height, width / 2 - room.x, height / 2 - room.y, width, height)
    c.updateMatrixWorld()
    g.visible = !(compare || (sort && l.ore) || (weigh && room.tall))
    g.position.set(v.rx, v.ry, v.rz)
    const yaw = l.opening ? -.56 : -.18
    g.rotation.set(weigh ? -Math.PI / 2 : l.opening ? -.04 : -.16, yaw, 0, 'YXZ')
    if (g.visible && !weigh) {
      const depth = l.opening ? .3 : 1.19
      s.uFoot.value.set(v.rx + depth * Math.sin(yaw), v.rz + depth * Math.cos(yaw), Math.cos(yaw), -Math.sin(yaw))
    } else s.uFoot.value.set(10000, 10000, 1, 0)
    const b = q.block
    b.visible = g.visible; b.position.copy(g.position); b.quaternion.copy(g.quaternion)
    const pose = [yaw, v.rx, v.ry, v.rz].map(n => n.toFixed(2)).join()
    if (weigh) {
      const r = 2 ** Math.ceil(Math.log2(Math.max(.5, v.reach) * 2.4)), step = r * .35
      const mx = Math.round(v.x / step) * step, mz = Math.round(v.z / step) * step
      q.shadows(gl, this.focus.set(mx, SLAB.y, mz), r, ['w', r, mx, mz, room.tall, pose].join(), [bench.casters])
    } else if (compare) q.shadows(gl, this.focus.set(0, 0, -60), 125, ['o', this.grown.toFixed(3), l.phones].join(), [old.group])
    else q.shadows(gl, q.heap.position, this.sorted > 0 ? 150 : 62, ['h', this.sorted.toFixed(3), b.visible ? pose : ''].join())
  }
  get reach() { return this.v?.reach ?? 1 }
  get sort() { return this.sorted }
  get size() { return this.grown }
  dispose() {
    this.bench.dispose(); this.old.dispose(); this.quarry.dispose()
    this.sky.geometry.dispose(); this.sky.material.dispose()
  }
}
