import type { Locale } from '~/i18n'
import { CAPACITY, DECISION, MARKED, type Car, type Person, type Run } from '~/lib/elevator-dispatch'
import { change } from './model'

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

// Keep generated labels and descriptions next to the bilingual car and rider stories.
export function liftLabel(en: boolean, car: Car) {
  const label = letter(car.id), level = Math.round(car.floor)
  const load = car.riders.length + '/' + CAPACITY
  return en ? `Lift ${label}, floor ${level} · ${load} aboard` : `${label} 梯，${level} 层 · ${load} 人`
}

export function dispatchLabels(en: boolean) {
  return {
    wait: (seconds: number) => en ? `Mina waited ${seconds} s` : `小满等了 ${seconds} 秒`,
    floor: (level: number, count: number) => en ? `Floor ${level} · ${count} waiting` : `${level} 层 · ${count} 人候梯`,
    waiting: (count: number) => en ? `${count} waiting` : `全楼 ${count} 人在等`,
    arrived: (count: number, total: number) => en ? `${count} of ${total} arrived` : `${count} / ${total} 人到站`,
    boards: (moment: number) => en ? `Mina boards · ${moment} s` : `小满上车 · 第 ${moment} 秒`,
    longest: (level: number) => en ? `Longest wait · floor ${level}` : `等得最久 · ${level} 层`,
  }
}

type Props = { run: Run, baseline: Run, en: boolean }

export function comparison({ run, baseline, en }: Props) {
  const { worst, best, sooner, later } = change(run, baseline)
  const first = run.floor ?? run.auto
  const helped = run.people.find(p => p.from === first && p.car === 1 && p.board > DECISION)
  const gain = helped && baseline.people[helped.id].wait - helped.wait
  const same = !sooner && !later
  if (same) return en ? 'Every passenger waited exactly as long as with nearest pickup.' : '每个人的等待都和就近派梯相同。'
  const upside = helped && gain && gain > 0 ? { person: helped, diff: -gain } : best
  const a = upside.person.from, b = worst.person.from
  const good = en ? `A rider on floor ${a} saves ${-upside.diff} s` : `${a} 层有人少等 ${-upside.diff} 秒`
  const bad = en ? `a rider on floor ${b} waits ${worst.diff} s longer` : `${b} 层有人多等 ${worst.diff} 秒`
  if (sooner && later) return en ? good + ', but ' + bad + '.' : good + '，' + bad + '。'
  if (sooner) return en ? good + '. Nobody waits longer.' : good + '，没人多等。'
  return en ? 'No one saves time, and ' + bad + '.' : '没人更快上车，' + bad + '。'
}

/** Describe what has actually happened so far. Do not reveal a future boarding time. */
export function rideStory({ run, baseline, en }: Props, t: number) {
  const first = run.floor ?? run.auto
  const person = run.people[MARKED]
  const base = baseline.people[MARKED]
  const picked = run.people.find(p => p.from === first && p.car === 1 && p.board >= DECISION)
  const displaced = baseline.people.find(p => p.car === 1 && p.from === baseline.auto && p.board >= DECISION)
  if (t < DECISION) return en ? 'Watch A leave the lobby full.' : '留意满载离开大堂的 A 梯。'
  if (t < person.board) {
    if (first !== baseline.auto && displaced && t >= displaced.board) {
      return en ? `B went to floor ${first}. The rider on floor ${displaced.from} would already be aboard with nearest pickup.`
        : `B 梯先去 ${first} 层。按就近方案，${displaced.from} 层那位乘客这时已经上车了。`
    }
    if (picked && t >= picked.board) return en ? 'B has picked up its first group. Mina is still waiting.'
      : 'B 梯接到了人，小满还在大堂等。'
    return en ? `B is heading to floor ${first}. Watch the yellow marker on floor 1.`
      : `B 梯正赶往 ${first} 层。留意 1 层的黄色标记。`
  }
  const saved = base.wait - person.wait
  if (t < person.exit) {
    if (!saved) return en ? 'Mina boarded at the same time as with nearest pickup. How about the others?'
      : '小满和就近方案同时上车。其他人呢？'
    return en ? `Mina boards ${Math.abs(saved)} s ${saved > 0 ? 'sooner' : 'later'} than with nearest pickup. Who else was affected?`
      : `比起就近派梯，小满${saved > 0 ? '少' : '多'}等了 ${Math.abs(saved)} 秒。还有谁受影响？`
  }
  return en ? 'Mina has arrived. Finish the rush to include everyone still waiting.'
    : '小满到了。等最后一个人到站，才能算清全楼的等待。'
}

export function detailStory({ run, baseline, en }: Props) {
  const { later, sooner, worst } = change(run, baseline)
  const { stats, people } = run
  const rider = people[MARKED]
  return {
    counts: en ? `${people.length} people · ${sooner} sooner · ${later} later · ${stats.unboarded} unboarded`
        : `共 ${people.length} 人 · ${sooner} 人少等 · ${later} 人多等 · ${stats.unboarded} 人未上车`,
    delay: later > 0 ? (en
        ? `Biggest delay · Floor ${worst.person.from} → ${worst.person.to}. This rider waited ${worst.person.wait} s instead of ${baseline.people[worst.person.id].wait} s.`
        : `多等最久的一位从 ${worst.person.from} 层去 ${worst.person.to} 层，等待从 ${baseline.people[worst.person.id].wait} 秒变成 ${worst.person.wait} 秒。`) : null,
    p90: en ? `P90 · ${baseline.stats.p90} → ${stats.p90} s. At least 90% boarded within ${stats.p90} s.`
        : `P90 · ${baseline.stats.p90} → ${stats.p90} 秒。本次至少九成人在 ${stats.p90} 秒内上车。`,
    rider: en ? `Mina waited ${rider.wait} s and rode for ${rider.exit - rider.board} s. Only the wait counts. Initial riders are included.`
        : `小满等了 ${rider.wait} 秒，乘梯 ${rider.exit - rider.board} 秒。只统计上车前的等待，含开场已在梯内的人。`,
    rules: en ? `Synthetic rush #${run.seed}. Four per lift, 2 s per floor, 4 s for doors and boarding. Priority after 30 s. Diagram not to scale.`
        : `教学客流 #${run.seed}。限乘 4 人，每层 2 秒，开关门和上下客共 4 秒，等满 30 秒优先。画面为示意。`,
  }
}
