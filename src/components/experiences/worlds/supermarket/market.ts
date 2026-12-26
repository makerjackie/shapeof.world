import * as THREE from 'three'
import {
  AISLES,
  BACK,
  BAYS,
  CAPACITY,
  CLOSE,
  DELIVERY,
  FRESH,
  OLD,
  RACK_OFFSET,
  clamp,
  mix,
  rackMotion,
  smooth,
} from './model'
import { film, type MarketSession, type ScenePin } from './tour'
import { handledMilk, placeCamera, Rig, truckPose } from './camera'
import { createStore, BREAD, FRUIT } from './fixtures'
import { actors } from './crowd'
import { createHand } from './hand'
import { createPeople } from './people'
import { createLogistics, unloadMount } from './logistics'
import { createImpulse } from './merchandise-impulse'
import { createMerchandise } from './merchandise'
import { createTrail, tracedPoint } from './trail'
import { closeLens, lightStore } from './light'
import { attachInteraction, type Crowd } from './interaction'
import type { MarketSound } from './sound'

const PI = Math.PI
function set(obj: THREE.Object3D, x: number, z: number, theta = 0) {
  obj.rotation.y = theta
  obj.position.set(x, 0, z)
}
function unloadScene(scene: THREE.Scene) {
  const materials = new Set<THREE.Material>(),
    textures = new Set<THREE.Texture>(),
    buffers = new Set<THREE.BufferGeometry>()
  scene.traverse((obj) => {
    if (obj instanceof THREE.InstancedMesh) obj.dispose()
    if (obj instanceof THREE.Mesh) {
      buffers.add(obj.geometry)
      for (const m of Array.isArray(obj.material) ? obj.material : [obj.material]) materials.add(m)
    }
  })
  for (const m of materials) {
    for (const value of Object.values(m)) if (value instanceof THREE.Texture) textures.add(value)
    m.dispose()
  }
  for (const t of textures) t.dispose()
  for (const g of buffers) g.dispose()
  scene.clear()
}

export function createMarket(
  canvas: HTMLCanvasElement,
  v: MarketSession,
  en: boolean,
  audio: MarketSound,
  notify: () => void,
  publishPins: (pins: ScenePin[]) => void,
  economy = false,
) {
  const scene = new THREE.Scene(),
    cam = new THREE.PerspectiveCamera(38, 1, 0.01, 160)
  const small = economy || matchMedia('(pointer: coarse)').matches || Math.min(innerWidth, innerHeight) < 520
  const renderer = new THREE.WebGLRenderer({
    canvas,
    powerPreference: economy ? 'default' : 'high-performance',
    alpha: false,
    antialias: false,
  })
  const light = lightStore(renderer, scene, small, economy),
    lens = economy ? null : closeLens(renderer, small)
  const goods = createMerchandise(en),
    store = createStore(en),
    log = createLogistics(en)
  const people = createPeople(78, goods.milkSample),
    hand = createHand(),
    trail = createTrail(),
    rig = new Rig()
  const milk = goods.carton
  milk.add(hand.group)
  // This carton moves in macro; never bake its shadow in the stock underneath.
  milk.traverse((o) => {
    o.castShadow = false
  })
  people.group.traverse((o) => {
    o.castShadow = false
  })
  scene.add(
    store.group,
    createImpulse(en),
    log.group,
    goods.dairy,
    goods.bakery,
    milk,
    ...goods.dry,
    ...goods.produce,
    people.group,
    trail.group,
  )
  set(goods.bakery, ...BREAD)
  FRUIT.forEach(([x, z], i) => set(goods.produce[i], x, z))
  AISLES.forEach((x, i) => set(goods.dry[[4, 5, 0, 2, 3, 6][i]], x, 0.05, PI / 2))
  const cabinets = [goods.dairy, goods.dry[1], goods.dry[7]]
  // Perf counters are local to this instance. Keep a DPR ceiling, then
  // respond to sustained missed frames, not the shader warm-up or a tab switch.
  let width = 0,
    height = 0,
    dpr = 1,
    quality = 1,
    elapsed = 0,
    windowTime = 0,
    frames = 0
  let drag: number | null = null
  let crowd: Crowd | null = null
  const detach = attachInteraction(
    canvas,
    cam,
    v,
    rig,
    audio,
    () => crowd,
    (x) => {
      drag = x
    },
    notify,
  )
  let cut = v.cut,
    door = 0,
    now = 0,
    prev = -1,
    frameNumber = 0,
    lastShadow = '',
    lastPins = '',
    lastKey = -1
  let frontCut = 0
  let frozen = false
  let priorTime = v.t,
    priorU = v.u,
    priorReceipts = 0,
    lastScan = -3
  let lastPose = v.poseKey
  let lastShape = ''
  const targetX = (): number[] => [v.shelfX, ...BAYS.filter((x) => x !== v.shelfX)]
  let x0 = targetX(),
    x1 = targetX(),
    fromOffset = 0,
    timer = 1
  const p = new THREE.Vector3()
  function resize() {
    const cw = canvas.clientWidth,
      ch = canvas.clientHeight
    if (cw < 1 || ch < 1) return
    const cap = small ? 1.83 : 1.76
    const pixels = economy ? 780000 : small ? 1340000 : 2910000
    const density = Math.min(window.devicePixelRatio || 1, cap, Math.sqrt(pixels / (cw * ch)))
    const next = Math.max(0.63, density * (quality < 0.65 ? 0.7 : quality < 1 ? 0.855 : 1))
    if (width === cw && height === ch && dpr === next) return
    dpr = next
    width = cw
    height = ch
    renderer.setPixelRatio(dpr)
    renderer.setSize(width, height, false)
    frozen = false
  }
  function slide(dt: number, still: boolean) {
    const to = targetX()
    if (to[0] !== x1[0]) {
      x0 = cabinets.map((c) => c.position.x)
      x1 = to
      fromOffset = (goods.dairy.position.z - BACK) / RACK_OFFSET
      timer = v.shot === 'layout' || v.shot === 'day' || v.shot === 'result' ? 0 : 1
    }
    if (drag !== null) {
      x0 = [drag, cabinets[1].position.x, cabinets[2].position.x]
      fromOffset = 1
      timer = 0
    } else timer = still ? 1 : clamp(timer + dt / 0.99)
    const { across, offset } = rackMotion(timer, fromOffset)
    cabinets.forEach((cab, i) => {
      const x = mix(x0[i], x1[i], across)
      const out = i === 0 ? offset : 0
      cab.position.set(x, out * 0.142, BACK + out * RACK_OFFSET)
      cab.rotation.z = -out * 0.016
      store.headings[i].position.copy(cab.position)
      store.headings[i].quaternion.copy(cab.quaternion)
    })
  }

  function shipment() {
    const { shot, u } = v
    if (shot === 'dock') return smooth((u - 0.046) / 0.451)
    return !film(shot) ? clamp(0.5 + (v.t - DELIVERY) / 42) : 0
  }

  function stock(t: number) {
    const { shot, u } = v
    const l = v.ledger,
      opening = film(shot)
    const using = shot === 'take' || shot === 'rewind'
    const displayStock =
      shot === 'restock' ? 8 + Math.round(smooth((u - 0.806) / 0.176) * 16) : opening ? CAPACITY : l.shelf
    const held = using || shot === 'dock' || shot === 'cold' || shot === 'restock'
    const shelf = displayStock > 0 && !held
    const heroOnShelf = shelf || (shot === 'take' && u < 0.293) || (shot === 'restock' && u > 0.945)
    const old = opening ? displayStock : l.shelfEarly
    goods.setStock(clamp((displayStock - (shelf || using || shot === 'restock' ? 1 : 0)) / 23), old, heroOnShelf)
    milk.visible = shelf || held
    hand.group.visible = false
    milk.rotation.set(0, 0, 0)
    milk.scale.setScalar(1)
    milk.position.set(0, 1.05, 0.405).applyQuaternion(goods.dairy.quaternion).add(goods.dairy.position)
    if (shelf) milk.quaternion.copy(goods.dairy.quaternion)
    if (using) {
      const loc = handledMilk(v, t)
      hand.reach(shot === 'take' ? u : 1 - smooth(u / 0.135))
      milk.position.set(loc.x, loc.y, loc.z)
      milk.rotation.set(loc.pitch, loc.yaw, loc.roll, 'YXZ')
      if (shot === 'rewind' && u > 0.125) {
        const travel = smooth((u - 0.125) / 0.061)
        milk.position.lerp(tracedPoint(u), travel)
        milk.scale.setScalar(1 + 3 * smooth((u - 0.149) / 0.066))
        milk.rotation.y += travel * (-0.05 + 0.07 * Math.sin(2 * t))
      }
    } else if (shot === 'dock') {
      const mount = unloadMount(shipment())
      const f = smooth((u - 0.497) / 0.245)
      milk.position.set(
        mix(mount[0], -9.1, f),
        mix(mount[1], 0.945, f) + Math.sin(f * PI) * 0.479,
        mix(mount[2], -10.875, f),
      )
      milk.rotation.y = mix(-0.2, -0.14, f)
    } else if (shot === 'cold') {
      milk.position.set(-0.9, 1.05, -10.59)
      milk.rotation.y = -0.21
    } else if (shot === 'restock') {
      const cart = truckPose(u, v.day.plan.bay)
      const f = smooth((u - 0.81) / 0.158)
      // Travel from the top row of the returning tray to the front facing.
      milk.visible = u > 0.803
      milk.position.set(
        mix(cart.x + 0.646, v.shelfX, smooth(f)),
        mix(0.604, 1.05, f) + 0.286 * Math.sin(f * PI),
        mix(cart.z - 0.198, BACK + 0.405, f),
      )
      milk.rotation.y = (1 - smooth(f)) * 0.727
    }
    const back = opening ? v.coldLedger : l
    const inCold = back.cold
    const early = back.coldEarly
    const unload = shipment()
    const dockLoad = shot === 'dock' ? 1 : opening ? 1 : 1 - smooth((v.t - DELIVERY + 4) / 12)
    log.set(cut, door, inCold / (OLD + FRESH), unload, t, early / (OLD + FRESH), dockLoad)
    const outbound = film(shot) || v.detail === 'delivery' ? 0 : smooth((v.t - DELIVERY - 54) / 71)
    log.truck.visible = outbound < 1
    log.truck.position.x = -outbound * 14
  }

  function sound(t: number) {
    const { shot, u } = v
    const l = v.ledger
    const crossing = (at: number) => u >= at && priorU < at
    if (lastKey === v.eventKey && v.u - priorU < 0.123) {
      if (shot === 'take' && crossing(0.294)) audio.play('pick', 0.97, 0.19)
      if (shot === 'rewind' && crossing(0.099)) audio.play('place', 0.62, 0.19)
      if (shot === 'rewind' && crossing(0.237)) audio.play('cart', 0.52, -0.14)
      if (shot === 'dock') {
        if (crossing(0.371)) audio.play('receive', 0.91, -0.37)
        if (crossing(0.737)) audio.play('place', 0.87, 0.07)
        if (crossing(0.849)) audio.play('scan', 0.85, 0.13)
      }
      if (shot === 'restock') {
        if (crossing(0.097)) audio.play('cart', 0.94, -0.14)
        if (crossing(0.941)) audio.play('place', 0.92, 0.23)
      }
      if (shot === 'day' && v.t >= CLOSE && priorTime < CLOSE) audio.play('receipt', 0.93)
      if (!film(shot) && v.t > priorTime && v.playing) {
        if (l.receipts > priorReceipts && t - lastScan > (v.rate >= 60 ? 0.937 : 0.476)) {
          audio.play('scan', shot === 'queue' || v.detail === 'checkout' ? 0.66 : 0.21, -0.19)
          lastScan = t
        }
        if (shot === 'gap' && priorTime < (v.gapArrival?.arrive ?? 0) && v.t >= (v.gapArrival?.arrive ?? Infinity))
          audio.play('place')
      }
    }
    const on = v.playing && !v.reading
    const cool = v.detail === 'milk' || v.detail === 'cooler' || ['take', 'cold', 'gap'].includes(shot)
    const rolling = (shot === 'restock' && u > 0.072 && u < 0.75) || (shot === 'rewind' && u > 0.232 && u < 0.61)
    if (on)
      audio.mix(
        cool ? 0.87 : 0.21,
        film(shot) ? 0.11 : 0.58,
        rolling ? 0.93 : v.detail === 'cart' ? 0.52 : v.day.plan.lanes * 0.048,
      )
    else audio.mix(0, 0, 0)
    priorTime = v.t
    priorU = u
    priorReceipts = l.receipts
    lastKey = v.eventKey
  }

  function pins() {
    const dots: ScenePin[] = []
    function add(id: ScenePin['id'], x: number, y: number, z: number) {
      p.set(x, y, z).project(cam)
      if (p.z > 1 || p.z < -1) return
      const a = (width * (1 + p.x)) / 2,
        b = (height * (1 - p.y)) / 2
      if (a < 34 || b < 78 || a > width - 34 || b > height - 98) return
      // A short landscape screen still has room for a pin to the right of
      // the title. Keep the stockroom reachable at 568 × 320 and 667 × 375.
      if (width < 720 && b < 159 && (height >= width || a < width * 0.49)) return
      if (dots.some((d) => Math.hypot(d.x - a, d.y - b) < Math.min(103, width * 0.141))) return
      dots.push({ id, x: Math.round(a), y: Math.round(b) })
    }
    if (v.pins && !v.detail && !v.orbit && !rig.moving) {
      if (v.shot === 'store') {
        add('produce', 8.872, 1.347, 0.24)
        add('checkout', -7.01, 1.81, 7)
        add('bread', -9.24, 2.082, -5.27)
        add('milk', v.shelfX, 2.7, BACK)
        add('cooler', -0.66, 2.6, -10.47)
      }
      if (v.shot === 'dock') add('delivery', -9.24, 1.467, -11.048)
      if (v.shot === 'cold' && cut > 0.89) add('cooler', -0.231, 1.718, -10.4)
      if (v.shot === 'supply') add('milk', v.shelfX, height < 380 ? 1.14 : 2.156, BACK + 0.5)
      if (v.shot === 'queue') add('checkout', -6.691, 2.648, 7.163)
    }
    const key = dots.map((d) => [d.id, d.x, d.y].join('/')).join()
    if (key !== lastPins) {
      lastPins = key
      publishPins(dots)
    }
  }
  function draw(dt: number, still = false, force = false) {
    resize()
    if (!width || !height) return
    elapsed += dt
    if (v.playing && !v.reading) now += dt
    const wasPlaying = v.playing
    if (!force && drag === null) v.tick(dt)
    const dirty = lastPose !== v.poseKey || lastKey !== v.eventKey
    lastPose = v.poseKey
    const cutBefore = cut
    const towards = still ? 1 : 1 - Math.exp(-dt * 5.87)
    cut = mix(cut, v.cut, towards)
    if (Math.abs(cut - v.cut) < 0.002) cut = v.cut
    const wantsLow = v.shot === 'queue' || v.detail === 'checkout' || v.detail === 'guest'
    frontCut = mix(frontCut, wantsLow ? 1 : 0, towards)
    if (Math.abs(frontCut - Number(wantsLow)) < 0.002) frontCut = Number(wantsLow)
    const shape = [
      v.shot,
      v.detail,
      v.shown,
      v.u,
      v.t,
      v.pins,
      v.playing,
      v.reading,
      cut,
      frontCut,
      drag,
      v.original,
      v.plan.bay,
      v.plan.every,
      v.plan.lanes,
      width,
      height,
      dpr,
      v.orbit?.x,
      v.orbit?.y,
      v.orbit?.z,
      v.orbit?.radius,
      v.orbit?.pitch,
      v.orbit?.yaw,
    ].join('/')
    const blocked =
      (!v.playing || v.reading) && !rig.moving && !dirty && timer >= 1 && cut === v.cut && frontCut === Number(wantsLow)
    if (!force && blocked && frozen && shape === lastShape) return
    frozen = blocked
    lastShape = shape
    slide(dt, still)
    const a = actors(v, now)
    door = mix(door, a.door, towards)
    const guest = a.people.find((g) => g.customer && g.id === v.guest)
    if ((v.detail === 'guest' && !guest) || (v.detail === 'cart' && !a.people.some((g) => g.cart === 'stock'))) {
      v.home()
      notify()
    }
    const lensView = rig.update(
      v,
      width,
      height,
      cut,
      now,
      dt,
      still,
      guest,
      a.people.find((g) => g.cart === 'stock'),
    )
    placeCamera(cam, lensView, width / height)
    // The camera is in the service aisle for these close-ups. Cut away
    // foreground bodies and their picking volumes together, so the stocker
    // cannot mask the instant the empty channels fill. The trip still runs.
    const atDisplay =
      (v.detail === 'milk' || (!v.detail && (v.shot === 'gap' || v.shot === 'restock'))) &&
      Math.abs(lensView.z - BACK) < 0.94 &&
      Math.abs(lensView.x - v.shelfX) < 1.44 &&
      Math.abs(lensView.yaw) < 0.94 &&
      lensView.pitch < 0.44 &&
      lensView.radius * Math.min(1, width / height) < 2.35
    const atCrate =
      v.detail === 'cooler' &&
      v.section !== 0 &&
      Math.abs(lensView.z + 10.89) < 0.37 &&
      lensView.radius * Math.min(1, width / height) < 2.04
    crowd = atDisplay || atCrate ? null : a
    people.begin(cam)
    if (crowd) for (const actor of crowd.people) people.add(actor)
    people.end()
    store.setTills(v.t >= CLOSE ? 0 : v.day.plan.lanes, v.t, a.occupied)
    store.updateDoors(a.enter, a.exit, frontCut)
    stock(now)
    trail.update(v, now, guest)
    light.setTime(film(v.shot) ? 0 : v.t)
    const key = [Math.round(cut * 5), Math.round(frontCut * 3), v.day.plan.bay, timer >= 1, log.truck.visible].join()
    if (key !== lastShadow && (timer >= 1 || lastShadow === '')) {
      light.update()
      lastShadow = key
    }
    if (frameNumber % 3 === 0 || dirty || blocked || cut !== cutBefore) pins()
    if (lens) lens.render(scene, cam, lensView.radius, lensView.blur, quality)
    else renderer.render(scene, cam)
    sound(elapsed)
    if (!force) {
      if (elapsed > 2 && dt > 0 && dt < 0.12 && (v.playing || rig.moving || v.orbit)) {
        windowTime += dt
        frames++
        if (windowTime > 2.7) {
          const fps = frames / windowTime
          if (fps < 26) quality = quality > 0.9 ? 0.81 : quality > 0.65 ? 0.52 : 0.28
          else if (fps > 54 && quality < 1) quality = quality < 0.5 ? 0.52 : quality < 0.8 ? 0.81 : 1
          frames = 0
          windowTime = 0
        }
      }
      // A clock that just stopped will not schedule another visible frame.
      // Always publish the final ledger, play button and time before idling.
      if (elapsed - prev > 0.17 || dirty || wasPlaying !== v.playing) {
        notify()
        prev = elapsed
      }
      frameNumber++
    }
  }

  return {
    draw,
    capture() {
      draw(0, false, true)
      return canvas.toDataURL('image/jpeg', 0.92)
    },
    dispose() {
      detach()
      lens?.dispose()
      light.dispose()
      unloadScene(scene)
      renderer.dispose()
    },
  }
}
