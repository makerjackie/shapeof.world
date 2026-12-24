import { Mitosis } from '../mitosis.ts'
const m = new Mitosis(7); while (m.time < 40 * 60) m.step(1)
for (let c = 0; c < 46; c += 2) { const o = []; for (const i of [c * 2, c * 2 + 1]) { const n = m.chains[i], j = (n.start + n.waist) * 3, h = m.hooks[i]; let mx = 0; for (let k = 0; k < n.count; k++) mx += m.at[(n.start + k) * 3] / n.count; o.push(`x ${m.at[j].toFixed(2)} r ${Math.hypot(m.at[j + 1], m.at[j + 2]).toFixed(1)} arms ${mx.toFixed(2)} ${h.held} ${h.pulling ? 'P' : '-'} t${h.tension.toFixed(2)}`) } console.log(c, o.join(' | ')) }
