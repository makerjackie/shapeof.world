import * as T from 'three'
import { createCampus, type Campus } from './campus'
import { darkness } from './day'
import { daylight, type Reach } from './daylight'
import type { Guide, Live } from './director'
import { laundry, traffic } from './everyday'
import { folk } from './folk'
import { gardenAt, gardenRetention } from './garden-replay'
import { clearKit, group } from './kit'
import { bound } from './model'
import { outskirts } from './outskirts'
import { LOCKER, parcels } from './parcels'
import { collectionPoint, garageVisible, RISE, type Assembly, type Frame, type P } from './plan'
import { refuse } from './refuse'
import { release, releaseLightingLut, teardown } from './resources'
import { soilCut } from './soil'
import { stairLights } from './stair-lights'
import { createTower } from './tower'
import { liftX, liftZ } from './tower/mechanics'
import { aim, look, type View } from './view'
import { waterline } from './waterline'
import { clockwork } from './windows'

type Unit = 'campus' | 'carPark' | 'flat' | 'walk' | 'weather'
const build: Record<Unit, () => Promise<Assembly>> = {
  campus: createCampus,
  carPark: () => import('./campus').then(m => m.createCarPark()),
  flat: () => import('./flat').then(m => m.createFlat()),
  walk: () => import('./promenade').then(m => m.createPromenade()),
  weather: () => import('./weather').then(m => m.createWeather()),
}
/** Rain on 18,480 m² for a quarter of an hour, as millimetres so far. */
const fallen = (t: number) => { const s = gardenAt(0, t).rain; return s.fall / 18480 }

/** The scene: town, compound, tower, and the few things that belong to one step. */
export function compound(canvas: HTMLCanvasElement, small: boolean, fail: (e: unknown) => void) {
  const gl = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
  gl.localClippingEnabled = true
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(30, 1, 1, 1800)
  const light = daylight(gl, scene, small)
  const town = outskirts(small)
  const cars = traffic(town.root, small)
  scene.add(town.root)
  const tower = createTower()
  scene.add(tower.root)
  // Everything that stands on the garden and goes up with it.
  const upper = group(scene)
  const people = folk(upper, small), washing = laundry(upper, small)
  const pipe = waterline(upper), lockers = parcels(upper), bins = refuse(upper), cut = soilCut(upper), stairs = stairLights(upper)
  const parts: Partial<Record<Unit, Assembly>> = {}, loading = new Set<Unit>()
  let disposed = false, w = 1, h = 1, built = 0
  const need = (unit: Unit) => {
    if (parts[unit]) return true
    if (loading.has(unit)) return false
    loading.add(unit)
    build[unit]().then(assembly => {
      loading.delete(unit)
      if (disposed) return teardown(assembly)
      parts[unit] = assembly
      assembly.root.visible = false
      scene.add(assembly.root)
      built++
    }).catch(e => { loading.delete(unit); if (!disposed) fail(e) })
    return false
  }
  let seen = -1, rise = -1, opened = -1, aired = false
  /** With the garden up in the air the cars stand in the light, not in its shadow. */
  const air = (open: boolean) => {
    const root = parts.carPark?.root
    if (!root || open === aired) return
    aired = open
    root.traverse(o => {
      if (!(o as T.Mesh).isMesh) return
      o.userData.shaded ??= o.receiveShadow
      o.receiveShadow = !open && o.userData.shaded
    })
  }
  const reachFor = (p: Guide, f: Frame): Reach => {
    if (p.step === 'parcel') return { at: [LOCKER[0], 1, LOCKER[2] + 1], radius: 9 }
    if (p.step === 'waste') return { at: [collectionPoint[0], 1, collectionPoint[2] + 1], radius: 8 }
    if (p.step === 'storm') return { at: [-34, 0, 25], radius: 34 }
    if (p.step === 'lift' && f.distance < 90) return { at: [6, f.liftY + 4, -4], radius: 30 }
    if (f.place === 'flat') return { at: [0, f.y + 1, 0], radius: 11 }
    return { at: [6, 14, -12], radius: small ? 104 : 112 }
  }
  return {
    gl, camera,
    /** Start on a part before the visitor gets there. */
    prepare(p: Guide) {
      need('campus')
      if (p.step === 'lift' || p.step === 'garden') need('carPark')
      if (p.step === 'waste' || p.step === 'storm') { need('weather'); need('carPark') }
      if (p.step === 'storm' || p.step === 'evening') { need('flat'); need('walk'); need('carPark') }
    },
    /** False while something in this picture is still being built. */
    complete(p: Guide, f: Frame) {
      const units: Unit[] = f.place === 'flat' ? ['flat', 'walk'] : p.step === 'evening' ? ['campus', 'carPark', 'flat', 'walk'] :
        p.step === 'garden' && p.acted || p.step === 'storm' ? ['campus', 'carPark'] : ['campus']
      return units.map(need).every(Boolean)
    },
    resize(width: number, height: number, ratio: number) {
      w = width; h = height
      gl.setPixelRatio(ratio)
      gl.setSize(w, h, false)
    },
    paint(p: Guide, live: Live, f: Frame, view: View, opening: boolean, seconds: number) {
      const shot = live.shot
      const r = shot ? look(camera, shot, w, h) : aim(camera, view, w, h, opening, p.step)
      f.camera = camera.position.toArray() as P
      f.target = shot ? shot.target : [view[0], view[1], view[2]]
      f.distance = r
      f.mobile = small
      const home = f.place === 'flat', upstairs = home || p.step === 'evening' && f.place === 'core'
      const buried = f.place === 'garage' || f.place === 'drive' && f.drive > .42
      clockwork.power.value = live.power
      clockwork.water.value = live.level
      const watery = p.step === 'water' ? 1 : 0
      clockwork.wet.value += (watery - clockwork.wet.value) * (f.dt > 0 ? 1 - Math.exp(-f.dt * 3.4) : 1)
      const shown: Record<Unit, boolean> = {
        campus: !upstairs, carPark: !upstairs && garageVisible(f), flat: home || f.focus === 'hall' || f.focus === 'door',
        walk: f.person > 0, weather: f.rain > 0 && !upstairs && !buried,
      }
      for (const unit of Object.keys(parts) as Unit[]) {
        const part = parts[unit]!
        part.root.visible = shown[unit]
        if (shown[unit]) part.update(f)
      }
      air(f.rise > .001)
      tower.root.position.y = f.rise * RISE
      tower.update(f)
      upper.position.y = f.rise * RISE
      upper.visible = !upstairs && !buried
      town.root.visible = !buried
      town.update(f.rise)
      if (upper.visible) {
        const dark = darkness(live.hour), t = f.time
        people(t, live.hour, f.rain, light.direction, light.sun.intensity, f.rise * RISE)
        washing(p.step === 'lift' ? 0 : live.hour, f.rain)
        pipe.update(p.step === 'water', live.level, live.pumped, t, f.dt)
        lockers.update(p.step === 'parcel', t, live.action, p.trial)
        bins.update(p.step === 'waste', t, live.action)
        const raining = p.step === 'storm', kept = gardenRetention(p.soil) / 100
        cut.update(raining, raining ? .05 + fallen(live.t) * kept / 28.2 * 1.8 : 0, p.soil, bound(f.rain / 156) * (1 - kept), t)
        stairs(p.step !== 'lift', dark, live.power > 0, f.backup)
        cars(t, dark)
      }
      const reach = reachFor(p, f)
      light.update(live.hour, f.rain, seconds, camera.position, reach, home || buried, built !== seen || f.rise !== rise || (f.opened ?? 0) !== opened)
      seen = built; rise = f.rise; opened = f.opened ?? 0
      // Lamps of the home, or the one over the car park lane.
      const { lamp, warm } = light
      lamp.intensity = warm.intensity = 0
      if (home) {
        const on = f.powered.lights ? 1 : .12
        const [x, , z] = f.focus === 'kitchen' ? [-3.9, 0, -2.5] : f.focus === 'bath' ? [4.3, 0, -2.6] : [.04, 0, -2.4]
        lamp.position.set(1.62, f.y + 1.5, 3.1); warm.position.set(x, f.y + 2.4, z)
        lamp.intensity = 7 * on; warm.intensity = (f.focus === 'kitchen' ? 13 : 9) * on
      } else if (upstairs && f.focus === 'lift') {
        // The light in the car, and the one on each landing it passes.
        lamp.position.set(liftX, f.liftY + 1.9, liftZ + .5); warm.position.set(liftX - .5, f.liftY + 2.7, liftZ + 3.4)
        lamp.intensity = 6; warm.intensity = 16
      } else if (buried || f.focus === 'hall' || f.focus === 'door') {
        const [x, y, z] = f.target
        lamp.position.set(x, y + 2, z); warm.position.set(f.camera[0], f.camera[1] + 1, f.camera[2])
        lamp.intensity = 15; warm.intensity = 7
      }
      if (buried || upstairs && !home) light.sun.intensity = 0
      else if (home) light.sun.intensity *= .55
      if (buried) scene.environmentIntensity *= .62
      gl.render(scene, camera)
    },
    ground: () => (parts.campus as Campus | undefined)?.ground,
    dispose() {
      disposed = true
      releaseLightingLut(gl, scene)
      for (const part of Object.values(parts)) teardown(part)
      light.dispose()
      release(scene)
      gl.dispose()
      clearKit()
    },
  }
}
