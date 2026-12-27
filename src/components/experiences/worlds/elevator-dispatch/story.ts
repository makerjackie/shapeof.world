import type { Locale } from '~/i18n'
import { CAPACITY, type Car, type Person } from '~/lib/elevator-dispatch'

const letter = (id: number) => String.fromCharCode(65 + id)

export function carStory(locale: Locale, car: Car, canDispatch: boolean) {
  const en = locale === 'en'
  const { id, riders, target, door } = car
  const floor = Math.round(car.floor)
  const load = riders.length
  const title = en
    ? `Lift ${letter(id)} · ${load}/${CAPACITY} aboard`
    : `${letter(id)} 梯 · ${load}/${CAPACITY} 人`
  let body: string
  if (canDispatch && id === 1 && !load && target === null) {
    body = en ? 'B is free. Tap a waiting group or drag B to their floor.' : 'B 梯空着。点等候的人，或把 B 拖到他们那层。'
  } else if (target !== null && load === CAPACITY) {
    body = en ? `Full. Nobody else can board until someone gets off on floor ${target}.` : `满载了。要到 ${target} 层有人下去，才有空位。`
  } else if (load === CAPACITY) {
    body = en ? 'Full. There is no room for another rider.' : '已满载，车里没有空位了。'
  } else if (target !== null && load) {
    body = en ? `Heading to floor ${target}. Riders inside still need their stops.` : `正去 ${target} 层。不能跳过车里乘客要去的楼层。`
  } else if (target !== null) {
    body = en ? `Empty, on the way to a pickup on floor ${target}.` : `车里没人，正赶去 ${target} 层接人。`
  } else if (door > 0) {
    body = en ? `Stopped on floor ${floor}. Opening and closing the doors takes time.` : `停在 ${floor} 层。开门和关门都要时间。`
  } else if (load) {
    body = en ? `On floor ${floor}. The riders inside still need their stops.` : `在 ${floor} 层，车里的乘客还没送完。`
  } else {
    body = en ? `Empty on floor ${floor}.` : `空车，停在 ${floor} 层。`
  }
  return { title, body }
}

/** Only reveal the realised wait once boarding occurs. Travel is separate. */
export function riderStory(locale: Locale, person: Person, time: number) {
  const en = locale === 'en'
  const { from, to, at, board, exit, car, wait } = person
  if (time < at) return en ? `Heading to floor ${from}.` : `还没到 ${from} 层候梯区。`
  if (time < board) {
    const elapsed = Math.floor(time - at)
    return en ? `On floor ${from} · waiting ${elapsed} s` : `${from} 层候梯 · 已等 ${elapsed} 秒`
  }
  if (time < exit) {
    return en ? `In ${letter(car)} to floor ${to} · waited ${wait} s` : `搭 ${letter(car)} 梯去 ${to} 层 · 等了 ${wait} 秒`
  }
  return en ? `On floor ${to} · waited ${wait} s, rode ${exit - board} s` : `已到 ${to} 层 · 等了 ${wait} 秒，乘梯 ${exit - board} 秒`
}
