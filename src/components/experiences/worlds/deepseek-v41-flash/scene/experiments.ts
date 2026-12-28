import type { SceneProps } from '../contract'
import { pct } from '../percent'
import { chip, cobalt, cyan, dim, gold, ice, light, mint, navy, newModel, path, periwinkle, piece, plate, solid } from './parts'
import { add, clamp, curve, tint, type Assembly, type V } from './space'

function vector(m: Assembly, x: number, width: number, values: readonly number[], hue: number, label: string,
  max: number, reference?: readonly number[], y = 1.26) {
  const step = width / values.length
  const height = (v: number) => v / max * 1.35
  const axis: V = [x, y, -.09]
  solid(m, axis, [width + .2, .046, .23], hue)
  values.forEach((v, i) => {
    const delta = height(v)
    const dx = (i + .5) * step - width / 2
    const origin = add(axis, [dx, delta / 2, 0])
    if (v !== 0) solid(m, origin, [step * .66, Math.abs(delta), .15], tint(hue, v < 0 ? .64 : .93))
    // A short tick gives the other signed value, even if it is zero. Keep
    // the tick just in front of the bar face on the same coordinate scale.
    if (reference) solid(m, add(axis, [dx, height(reference[i]), .102]), [step * .84, .05, .045], 0xffcf72)
  })
  plate(m, [x, y + 1.65, 0], [1.97, .53, .12], { title: label, mono: true }, tint(hue, .4))
}
export function context(p: SceneProps, aspect: number): Assembly {
  const m = newModel(.11, .14, -.018)
  // On short viewports spend spare width on spacing and wider touch targets.
  // The vertical calibration never depends on the values or token count.
  const tall = aspect < .94
  const spread = clamp(aspect / 1.55,1,1.55)
  const centre = tall ? 0 : 2.24 * spread, width = tall ? 6.76 : 3.56 * spread
  // RMS normalisation bounds each coordinate by sqrt(d). Never rescale E in
  // response to a new H or token count. The two vectors share one fixed ruler.
  m.bounds = tall ? [[0,.36,.04],[8.84,11.55,1.52]] : [[0,.17,.04],[9.48 * spread,6.26,1.37]]
  const max = Math.sqrt(Math.max(1, p.embedding.length))
  vector(m, -centre, width, p.embedding, mint, 'E · ' + p.embedding.length, max,p.reference?.embedding,tall ? 3.84 : 1.26)
  vector(m, centre, width, p.hidden, periwinkle, 'H · ' + p.hidden.length, max,p.reference?.hidden,tall ? .46 : 1.26)
  const at: V = [0,tall ? -1.93 : -.27,1.12]
  const target = add(at, [0, -.51, -.28])
  m.lookAt = [0, .48, .25]
  const count = p.tokens.length + (p.imageWeight ? 1 : 0)
  const stride = Math.min(1.64,(tall ? 8.16 : 9.05) / count) * spread
  const y = tall ? -4.61 : -2.5
  const source = (index: number, weight: number) => {
    const x = stride * (index - (count - 1) * .5)
    const arc = (x / spread) ** 2
    const offset: V = [x, y + arc * .023, arc * -.043 + .23]
    if (weight > 0) {
      path(m, curve(offset, add(offset, [0, 1.4, .23]), add(target, [.2 * x, -.75, -.1]), target),
        tint(gold, .59 + .41 * Math.sqrt(weight)), .65 + weight * 7.9, true, 0)
    }
    return offset
  }
  if (p.imageWeight) {
    const photo = source(0, p.imageWeight)
    solid(m, photo, [stride * .91, .79, .18], mint, { photo: { uv: [0, 0, 1, 1] } })
  }
  p.tokens.forEach((token, i) => {
    const weight = i <= p.selected ? p.attention[i] ?? 0 : 0
    const offset = source(i + (p.imageWeight ? 1 : 0), weight)
    const selected = i === p.selected
    const dead = i > p.selected
    const mark = { title: piece(token.text), ink: dead ? 0x6786a1 : undefined }
    plate(m, offset, [stride * .9, .74, .17 + weight * .42], mark,
      selected ? gold : dead ? dim : 0x205874, ['token', i], selected)
    if (weight > 0) solid(m, add(offset, [0, -.43, .11]), [stride * .89 * weight, .065, .075], gold)
  })
  if (tall) {
    path(m,curve([-3.42,3.84,0],[-4.47,3.7,.28],[-4.64,-1.92,.32],at),mint,1.94,true)
    path(m,curve(at,[4.14,-1.91,.32],[4.2,.36,.21],[3.42,.46,0]),periwinkle,1.94,true)
  } else {
    path(m,curve([-centre,1.26,0],[-.83 * spread,1.26,.23],[-1.2,-.36,0],at),mint,1.94,true)
    path(m,curve(at,[1.25,-.36,0],[.88 * spread,1.26,.23],[centre,1.26,0]),periwinkle,1.94,true)
  }
  chip(m, p, at, 1.9)
  light(m, [0, -.6, -.15], 5.1, gold, .17)
  return m
}

/** A worked 384→6 route is deliberately separate from the small 8→2 forward pass. */
export function experts(p: SceneProps, tall = false): Assembly {
  const m = newModel(-.155, .18, .025)
  const step = .34
  const cols = tall ? 16 : 24
  const { scores, selected, bias, weights } = p.gate
  const rows = Math.ceil(scores.length / cols)
  const ranks = scores.map((s, i) => s + bias[i])
  const high = Math.max(...ranks), low = Math.min(...ranks)
  const center: V = tall ? [0,.1,-.79] : [-.74,.16,-.79]
  solid(m, add(center, [0, 0, -.19]), [(cols + .76) * step, (rows + .76) * step, .24], 0x101e31, { back: true })
  const sum: V = tall ? [-1.39,-4.91,1.31] : [4.45,.41,1.31]
  const shared: V = tall ? [1.55,-4.97,.17] : [4.61,-2.04,.17]
  const token: V = tall ? [-1.44,5.19,.67] : [4.38,2.56,.67]
  chip(m, p, token, 1.83, false)
  plate(m, sum, [1.4, 1.04, .54], { title: 'Σ' }, 0x985e25)
  plate(m, shared, [1.93, .88, .37], { title: '+ 1' }, 0x147060)
  const sumPort = add(sum,tall ? [0,.5,.09] : [-.67,.02,.07])
  const split = add(token,tall ? [0,-.56,.01] : [-.81,-.13,.01])
  path(m,tall ? [add(shared,[-.94,0,0]),add(sum,[.67,0,0])] : [shared,sum],mint,2.2,true)
  const branch = tall
    ? [token,[-3.68,5.06,.48],[-3.68,-5.95,.43],[1.55,-5.95,.41],shared] as V[]
    : curve(token,add(token,[1.68,-.17,.21]),add(shared,[1.52,.24,.18]),shared)
  path(m,branch,mint,1.21,true)
  for (let i = 0; i < scores.length; i++) {
    const active = selected.indexOf(i)
    const picked = i === p.expert
    const row = Math.floor(i / cols), col = i % cols
    const z = (ranks[i] - low) / Math.max(1e-9, high - low)
    const depth = .09 + z * .48 + (active < 0 ? 0 : .47)
    const at = add(center, [(col - (cols - 1) / 2) * step, ((rows - 1) / 2 - row) * step, depth / 2])
    const color = active !== -1 ? gold : tint(cobalt, .47 + z * .53)
    solid(m, at, [step * .865, step * .865, depth], color, {
      surface: active < 0 ? 'metal' : 'foil', pick: ['expert', i], hot: picked || active >= 0,
    })
    const port = add(at, [0, 0, depth / 2])
    if (active !== -1) {
      const weight = weights[active]
      path(m,curve(split,add(split,tall ? [0,-.81,.36] : [-.77,.71,.27]),add(port,[.24,.34,.81]),port),0x78abc9,.84,true)
      const join = add(sumPort,tall ? [at[0]*.38,.71,.28] : [-.91,at[1]*.6,.61])
      path(m,curve(port,add(port,[.47,.24,2.3]),join,sumPort),gold,.51+weight*6.8,true,.05*active)
      light(m, port, .72, gold, .63)
    }
    if (picked) {
      m.lookAt = port
      // Inspection is independent from participation. Keep the six active cells golden.
      const r = step * .51
      const rim: V = [port[0], port[1], port[2] + .069]
      path(m, [add(rim, [-r,r,0]), add(rim, [r,r,0]), add(rim, [r,-r,0]), add(rim, [-r,-r,0]), add(rim, [-r,r,0])], ice, 1.8)
      const label: V = tall ? [1.48,5.2,.9] : [4.25,-3.17,.9]
      plate(m, label, [2.1, .84, .23], { title: '#' + i, mono: true }, 0x1f7089, ['expert', i])
      path(m, curve(port, add(port, [0, .4, 1.2]), add(label, [-.96, -.16, .65]), label), ice, 1.45)
    }
  }
  return m
}

export function lookup(p: SceneProps): Assembly {
  const m = newModel(.16, .24, -.018)
  const ids = p.ngram
  const buckets = p.buckets ?? []
  const keys: V[] = []
  const gate = clamp(p.memoryGate ?? 0, 0, 1)
  ids.forEach((id, i) => {
    const pos = p.selected - (ids.length - 1) + i
    const at: V = [(i - (ids.length - 1) / 2) * 1.82, 2.55, .2]
    const current = i === ids.length - 1
    keys.push(at)
    const token = p.tokens[pos]
    if (current) chip(m, p, at, 1.57, false)
    else plate(m, at, [1.7, .98, .26],
      { title: token ? piece(token.text) : 'PAD', detail: String(id) }, navy,
      token ? ['token', pos] : undefined)
  })
  const node: V = [0, -2.49, 1.08]
  m.lookAt = [0, -.26, .39]
  let offset = 0
  // Disjoint tables of the toy model, one each for orders 2..4.
  for (const [table, size] of [31, 37, 41].entries()) {
    const x = (table - 1) * 2.73
    const base: V = [x, .13, -.25]
    const value = buckets[table]
    const col = 7
    const step = .306
    const rows = Math.ceil(size / col)
    const entry = add(base, [0, 1.25, .31])
    for (const key of keys.slice(-2 - table)) path(m, [key, entry], 0x4c9db9, 1.14, true)
    for (let k = 0; k < size; k++) {
      const on = k + offset === value
      const loc = add(base, [((k % col) - 3) * step, ((rows - 1) / 2 - Math.floor(k / col)) * step, on ? .35 : .08])
      solid(m, loc, [.249, .249, on ? .6 : .17], on ? mint : 0x26627f, { hot: on })
      if (on) {
        const hit = add(loc, [0, 0, .31])
        path(m, curve(hit, add(hit, [0, -.31, .94]), add(node, [x * .53, .63, .12]), node), mint, 1.9, true)
        light(m, hit, 1, mint, .47)
      }
    }
    plate(m, entry, [1.39, .44, .18], { title: String(table + 2) + '‑gram', mono: true }, navy)
    if (typeof value === 'number') plate(m, add(base, [0, -1.27, 1.44]), [1.48, .48, .11],
      { title: '#' + value, mono: true }, 0x1a665e)
    offset += size
  }
  plate(m, node, [2.2, .87, .32], { title: gate.toFixed(3), mono: true }, 0x216c8f)
  solid(m, add(node, [2.64, 0, 0]), [2.78, .28, .18], dim, { back: true })
  if (gate > 0) solid(m, add(node, [1.25 + 1.39 * gate, 0, .15]), [2.78 * gate, .25, .13], gold)
  return m
}

export function output(p: SceneProps, tall = false): Assembly {
  const m = newModel(.18, .22, -.025)
  const origin: V = tall ? [-1.18,5.75,.19] : [-2.98,.12,.19]
  chip(m, p, origin, 2.03)
  const n = p.candidates.length
  const max = Math.max(1e-6, ...p.candidates.map(c => c.p))
  p.candidates.forEach((candidate, i) => {
    const selected = p.choice === candidate.id
    const y = ((n - 1) / 2 - i) * (tall ? 1.43 : 1.04)
    const at: V = [tall ? -.39 : 1.18, y, selected ? .17 : -.22 + .028 * Math.abs(y)]
    const a = add(origin,[tall ? -.86 : .86,0,0]), b = add(at,[-1.01,0,0])
    const ink = selected ? gold : candidate.p ? cyan : dim
    if (candidate.p > 0 || selected) path(m,curve(a,add(a,[tall ? -1.2 : .97,0,.85]),add(b,[tall ? -1.87 : -.92,0,.56]),b),
      ink, .5 + candidate.p * 7.45, true)
    const ratio = candidate.p / max
    plate(m,at,[2.4,tall ? 1.14 : .86,selected ? .33 : .24],
      { title: piece(candidate.text), detail: pct(candidate.p) },
      selected ? gold : tint(0x267993, .55 + .45 * ratio), ['candidate', candidate.id], selected)
    // Bar length measured against 1, not the most likely word.
    solid(m, add(at, [2.39, 0, -.08]), [2.1, .19, .08], dim, { back: true, pick: ['candidate', candidate.id] })
    if (candidate.p > 0) solid(m, add(at, [1.34 + candidate.p * 1.05, 0, .034]),
      [candidate.p * 2.1, .18, .15], ink, { pick: ['candidate', candidate.id] })
    if (selected) {
      m.lookAt = at
      light(m, at, 2.25, gold, .37)
    }
  })
  return m
}
