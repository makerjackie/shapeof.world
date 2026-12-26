import * as T from 'three'
import { Batch, group, pi, random, vec } from './craft'
import { createVehicle, type VehicleKind } from './vehicles'
import { sorter, suitcase } from './baggage'
import { baggageTrain, CLEAR_CHUTE, equipmentAt, firstDolly, handoff, highLoaderPose, returnTrain, STAGING } from './connections'
import { duration, envelope, fade, ground, lerp, ramp, TOW, tugPose, type Plan, type Shot } from './model'

const east = -pi / 2, west = pi / 2

function umbilical(root: T.Object3D) {
  const shape = new T.CatmullRomCurve3([
    vec(-3.7, 1.27, -1.21), vec(-3.7, .1, -1.84), vec(-2.69, .07, -2.26),
    vec(-.24, .07, -3.4), vec(1.8, .07, -4.52), vec(2.25, .11, -8.18), vec(2.45, .22, -10.86), vec(2.45, 1.42, -11.53), vec(2.36, 3.15, -11.7),
  ])
  const tube = new T.Mesh(new T.TubeGeometry(shape, 42, .055, 8), new T.MeshStandardMaterial({ color: '#27242c', roughness: .68 }))
  root.add(tube)
  return tube
}
export function apron(scene: T.Scene, contact: T.Texture) {
  const rampGroup = group(scene)
  const vehicles: ReturnType<typeof createVehicle>[] = []
  const vehicle = (kind: VehicleKind) => {
    const v = createVehicle(kind)
    vehicles.push(v)
    rampGroup.add(v.root)
    return v
  }
  const tug = vehicle('tug'), cart = vehicle('bags'), loader = vehicle('loader')
  const tanker = vehicle('fuel'), meals = vehicle('catering'), cleaners = vehicle('clean')
  const supply = vehicle('van'), discharge = vehicle('bags')
  const line = umbilical(tanker.root)
  const working = { fuel: false, catering: false, loader: false }
  const active = [tug, cart, loader, tanker, meals, cleaners, supply]
  const through = Array.from({ length: 9 }, (_, i) => vehicle(i % 4 === 0 ? 'bus' : i % 3 === 0 ? 'bags' : 'van'))
  const wait = [] as { v: ReturnType<typeof createVehicle>; x: number; z: number; yaw: number }[]
  for (const z of [-162, -54, 54, 108, 216]) {
    wait.push({ v: vehicle('loader'), x: 10.64, z: z + 4.9, yaw: west })
    wait.push({ v: vehicle(z < 0 ? 'catering' : 'van'), x: -10.73, z: z + (z < 0 ? 6.57 : 6), yaw: west })
    wait.push({ v: vehicle('bags'), x: 11, z: z + 13.5, yaw: pi })
  }
  const cones = group(rampGroup), parts = new Batch()
  for (const [x, z] of [[14.3, 2.4], [9, 4.73], [8.9, -6], [-4.5, 18.8], [-4.5, -18.8], [-19.3, 0], [19.1, 2]]) {
    parts.box(x, .033, z, .388, .064, .388, '#283238')
    for (let j = 0; j < 11; j++) {
      parts.beam([x, .062 + j * .051, z], [x, .113 + j * .051, z], .158 - j * .0127,
        j === 3 || j === 7 ? '#fff6df' : '#fa651b', 'paint')
    }
  }
  for (const z of [-3.795, 3.795]) for (const x of [.45, 1.73])
    parts.box(x, .112, z, .201, .221, .91, '#eca92c')
  parts.finish(cones)
  const cases = sorter(scene, contact)
  const hero = suitcase(contact)
  const attachment = group(scene)
  attachment.add(hero)
  const temp = vec()
  const roll = new T.InstancedMesh(new T.BoxGeometry(.56, .27, .42), new T.MeshStandardMaterial({ roughness: .68 }), 4)
  roll.castShadow = true; roll.frustumCulled = false
  for (const [i, color] of ['#942e27', '#27364b', '#7b7157', '#0f5052'].entries()) roll.setColorAt(i, new T.Color(color))
  const dummy = new T.Object3D()
  scene.add(roll)
  const rand = random(102)
  const yard = new Batch()
  for (let i = -6; i <= 6; i++) {
    for (let j = 0; j < (i ? 5 : 4); j++) {
      const z = i * 54 + 26.1, x = 7 - j * 4.24
      yard.box(x, .39, z, 3.35, .28, 1.67, '#728087', 'steel')
      const color = rand() > .45 ? '#c4cabf' : '#65818a'
      yard.box(x, 1.125, z, 3.35, 1.25, 1.67, color)
      yard.box(x, 1.725, z, 3.45, .145, 1.72, '#afb5b6')
      for (const k of [-1, 1]) {
        yard.box(x, 1.16, z + k * .851, 3.23, .136, .026, '#e2ac45')
        for (const l of [-1, 1])
          yard.beam([x + l * 1.2, .234, z + .53 * k], [x + l * 1.2, .234, z + .856 * k], .228, '#252d32', 'matte')
      }
    }
  }
  for (const z of [STAGING.tanker, STAGING.catering]) {
    for (const side of [-1, 1]) {
      const edge = z + side * 1.774
      yard.stripe(-33.9, edge, -23.82, edge, .117, '#e8e2cc', .036)
    }
    yard.stripe(-33.9, z - 1.77, -33.9, z + 1.77, .117, '#e8e2cc', .036)
  }
  yard.finish(scene, true)

  function update(shot: Shot, u: number, p: Plan, minute: number, time: number, night: number,
    pose: { x: number; y: number; z: number; yaw: number; pitch: number; roll: number; steering: number; noseTravel: number }) {
    const g = ground(minute, p)
    const nearby = Math.abs(pose.z) < 560 && pose.x > -370
    const inside = shot === 'sort' || shot === 'transfer'
    const dispatch = shot === 'dispatch' ? u : ramp(minute, 13, 18)
    const train = baggageTrain(dispatch)
    const leave = ramp(minute, p.bags - 1.65, p.bags)
    const outbound = leave > 0 ? returnTrain(leave) : train
    const unload = minute >= 8 ? returnTrain(ramp(minute, 8, 9.97))
      : baggageTrain(lerp(CLEAR_CHUTE, 1, ramp(minute, 1.65, 3.32)))
    const place = (v: ReturnType<typeof createVehicle>, x: number, z: number, yaw: number, work: number, travel: number, visible = true) => {
      v.root.visible = visible
      if (!visible) return
      v.root.position.set(x, .015, z)
      v.root.rotation.y = yaw
      const beltTravel = minute < 8 ? -time * 1.23 : g.transfer > 0 ? 7.685 * ramp(g.transfer, .25, .95) : time * 1.23
      v.update({ time, work, travel, night, beltTravel, towAngles: v === cart ? outbound.angles : v === discharge ? unload.angles : undefined })
    }
    for (const [i, v] of through.entries()) {
      const k = i % 2 ? 1 : -1
      const x = i < 6 ? -39.5 - k * 2.44 : 26 - k * 1.6
      const d = i < 6 ? i * 137 + time * 6 : 76 + (i - 6) * 89 + u * duration(shot) * 3.6
      // Leave the A12 crossing free for the two baggage trains.
      const z = k * (i < 6 ? (d + 50) % 680 - 340 : d)
      const crossed = i < 6 && Math.abs(z) < 42 && (shot === 'push' || shot === 'taxi')
      place(v, x, z, east * k, 0, d, nearby && !crossed && !inside)
    }
    for (const { v, x, z, yaw } of wait) place(v, x, z, yaw, 1, 0, nearby && !inside)
    cases.root.visible = shot === 'sort' || shot === 'dispatch'
    if (cases.root.visible) {
      const s = cases.update(shot === 'sort' ? u : 1, time)
      hero.position.set(s.x, s.y, s.z); hero.rotation.set(0, s.yaw, 0, 'YXZ')
    }
    cones.visible = minute >= .29 && minute < p.push - .72
    const arrival = shot === 'dock'
    const connect = ramp(minute, p.push - 3, p.push)
    if (shot === 'push') {
      const free = 19 * fade(u, .88, 1)
      const hook = tugPose(pose, free)
      place(tug, hook.x, hook.z, hook.yaw, 1 - fade(u, .88, .97), -pose.noseTravel - free)
    } else {
      place(tug, TOW.nose + TOW.hitch + TOW.arm + 13 * (1 - connect), 0, pi, connect, 13 * connect, connect > 0)
    }
    // Stand-clear sequencing. The cargo belt and the catering lift use different doors.
    const access = (start: number, end: number) => envelope(minute, start, start + 1.1, end, end + .65)
    const { advance, lift: m, tanker: f } = equipmentAt(minute, p)
    working.fuel = f > .01; working.catering = m > .01; working.loader = advance > .15
    const kitchen = highLoaderPose(m)
    place(loader, 10.64, 15.9 - advance, west, g.belt, advance)
    place(meals, kitchen.x, kitchen.z, kitchen.yaw, g.catering, kitchen.travel)
    place(tanker, lerp(STAGING.x, -2.74, f), STAGING.tanker, 0, g.fuel, (-2.74 - STAGING.x) * f)
    line.visible = g.fuel > .92
    const van = access(6, p.clean - .35)
    place(cleaners, 18.61 - 7.62 * van, -17.26, pi, g.cleaner, 7.62 * van)
    const job = access(2.4, p.boarding - .83)
    place(supply, -16.2, -22.41 + job * 16.46, east, job, job * 16.46)
    place(discharge, unload.x, unload.z, unload.yaw, 0, unload.distance, minute >= 1.65 && minute < 9.97)
    place(cart, outbound.x, outbound.z, outbound.yaw, 0, outbound.distance,
      minute >= 12 && minute < p.bags || shot === 'dispatch')
    hero.visible = shot === 'sort' || minute >= 13
    const loaded = minute >= p.bags - 1
    attachment.position.set(0, 0, 0)
    attachment.rotation.set(0, 0, 0)
    if (loaded) {
      attachment.position.set(pose.x, pose.y, pose.z)
      attachment.rotation.set(pose.roll, pose.yaw, pose.pitch, 'YZX')
      hero.position.set(10.64, 1.956, .52)
      hero.rotation.set(0, -1.5 * pi, 0)
    } else if (shot !== 'sort' && hero.visible && dispatch < CLEAR_CHUTE) {
      const s = handoff(dispatch)
      hero.position.set(s.x, s.y, s.z)
      hero.rotation.set(0, s.yaw, s.tilt, 'YXZ')
    } else if (shot !== 'sort' && hero.visible) {
      const { x: X, z: Z, yaw } = firstDolly(train)
      const lift = fade(g.transfer, 0, .25), onBelt = ramp(g.transfer, .25, .95)
      hero.position.set(lerp(X, 10.64, lift), lerp(.715, .74, lift) + 1.14 * onBelt + .472 * Math.sin(pi * lift) + .076 * ramp(g.transfer, .95, 1),
        lerp(Z, 8.67, lift) - onBelt * 7.6 - .55 * ramp(g.transfer, .95, 1))
      hero.rotation.set(0, lerp(yaw, -1.5 * pi, lift), Math.atan(.15) * envelope(g.transfer, .2, .29, .9, 1), 'YXZ')
    }
    if (!nearby && !inside) for (const v of active) v.root.visible = false
    roll.visible = g.belt > .96 && (minute >= 3.32 && minute < 8 || minute > 22 && minute < p.bags - 4.3)
    if (roll.visible) {
      for (let j = 0; j < 4; j++) {
        const v = ((minute < 12 ? -time : time) * .16 + j / 4 + 300) % 1
        dummy.position.set(10.64, .881 + 1.14 * v, 8.7 - 7.6 * v)
        dummy.rotation.set(0, pi / 2, Math.atan(.15), 'YXZ')
        dummy.updateMatrix(); roll.setMatrixAt(j, dummy.matrix)
      }
      roll.instanceMatrix.needsUpdate = true
    }
    if (arrival && minute < 0) hero.visible = false
    hero.getWorldPosition(temp)
    temp.y += .175
    return temp
  }
  return { update, hero, vehicles, working, tug: tug.root, stations: { fuel: tanker.root, catering: meals.root, loader: loader.root } }
}
