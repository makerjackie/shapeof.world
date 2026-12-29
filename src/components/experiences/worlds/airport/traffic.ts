import * as T from 'three'
import { createAirliner } from './aircraft'
import { group, pi, shadow } from './craft'
import { CAPACITY, STAND, fade, flight, ground, ramp, type Plan, type Shot } from './model'

export function flightDeck(scene: T.Scene, shade: T.Texture) {
  const hero = createAirliner(), contact = group(scene)
  scene.add(hero.root)
  const groundShadow = shadow(contact, shade, 0, .067, 0, 44, 9.1, .45)
  shadow(contact, shade, .72, .066, 0, 15, 35, .245)
  const tyreMarks = group(contact)
  for (const sign of [-1, 1]) {
    shadow(tyreMarks, shade, 1.09, .08, 3.795 * sign, 2.76, 2.68, .95)
    shadow(tyreMarks, shade, 6.35, .073, 5.75 * sign, 6.6, 4.38, .39)
  }
  shadow(tyreMarks, shade, 13.73, .068, 0, 1.6, 1.71, .89)
  const parked = [-6, -5, -3, -2, -1, 1, 2, 4, 5, 6].map((i, n) => {
    const jet = createAirliner('traffic', n % 4 + 1)
    jet.root.position.z = i * STAND.pitch
    scene.add(jet.root)
    shadow(jet.root, shade, 0, .067, 0, 44, 11, .59)
    shadow(jet.root, shade, 0, .071, 0, 14, 32, .33)
    return jet
  })
  const crossing = Array.from({ length: 5 }, (_, i) => {
    const obj = createAirliner('traffic', i % 4 + 1)
    scene.add(obj.root)
    const ground = shadow(obj.root, shade, 0, .067, 0, 44, 11, .54)
    return { obj, ground }
  })
  function update(shot: Shot, u: number, p: Plan, minute: number, time: number, cut: number, night: number) {
    const pose = flight(shot, u, p), g = ground(minute, p)
    const { x, y, z, yaw, pitch, roll, gear, flaps, power } = pose
    hero.root.position.set(x, y, z); hero.root.rotation.set(roll, yaw, pitch, 'YZX')
    hero.update({ time, gear, flaps, power, speed: pose.speed,
      wheelTravel: pose.wheelTravel, noseTravel: pose.noseTravel, steering: pose.steering,
      heroSeated: minute >= p.seated, doors: g.doors, cargo: g.cargo, catering: g.catering, cut, night,
      cleaner: ramp(minute, 10, p.clean), passengers: g.passengers / CAPACITY })
    contact.position.set(x, 0, z); contact.rotation.y = yaw
    contact.visible = y < 4
    tyreMarks.visible = y < .23
    groundShadow.material.opacity = .44 * (1 - fade(y, 0, 4))

    const interior = shot === 'sort'
    for (const v of parked) v.root.visible = !interior || Math.abs(v.root.position.z) <= 110
    for (let i = 0; i < crossing.length; i++) {
      const { obj, ground } = crossing[i]
      const root = obj.root
      root.visible = !interior
      if (!root.visible) continue
      let X = -210, Z = 0, Y = 0, Yaw = pi / 2, P = 0
      // The western runway and the taxi stream run on their own clocks.
      if (i < 3) {
        Z = 1410 - (time * 8.8 + 800 * i + 550) % 2820
        if (i === 2) { X = -590; Yaw = -pi / 2; Z *= -1 }
        root.visible = !(Math.abs(X - x) < 42 && Math.abs(Z - z) < 79)
      } else if (i === 3) {
        X = -760; Yaw = -pi / 2
        Z = (time * 57 + 1750) % 5400 - 2430
        P = .165 * fade(Z, -130, 190)
        Y = Math.max(0, Z - 34) * .132
      } else {
        X = 3280 - (time * 48 + 1000) % 5900; Y = 298 + .04 * X
        Z = 510; Yaw = pi; P = .021
      }
      root.position.set(X, Y, Z); root.rotation.set(0, Yaw, P, 'YZX')
      ground.visible = Y < .1
      obj.update({ time, gear: Y > 34 ? 0 : 1, flaps: 0, power: .66, doors: 0, cut: 0, night })
    }
    return pose
  }
  return { update, hero, neighbours: parked.filter(v => Math.abs(v.root.position.z) < 120).map(v => v.root) }
}
