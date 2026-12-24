// trial.mjs [seed]: runs one division and says what happened when
import { Mitosis } from '../mitosis.ts'
const m = new Mitosis(Number(process.argv[2] ?? 7)), t0 = performance.now(); let next = -1200, steps = 0
while (m.time < 90 * 60 && !(m.since > 2400)) {
  m.step(1); steps++
  if (m.time >= next) { next += m.since > 0 && m.since < 700 ? 60 : 180
    let tight = 0; for (let c = 0; c < 46; c++) if (m.tight(c)) tight++
    let mono = 0, same = 0, mixed = 0; for (let c = 0; c < 46; c++) { const [a, b] = [m.hooks[c * 2].held, m.hooks[c * 2 + 1].held], A = a[0] + a[1], B = b[0] + b[1]; if ((a[0] && a[1]) || (b[0] && b[1])) mixed++; else if (!A !== !B) mono++; else if (A && B && (a[0] > 0) === (b[0] > 0)) same++ }
    let off = 0, ten = 0, far = 0; for (let i = 0; i < 92; i++) { const c = m.chains[i]; off += Math.abs(m.at[(c.start + c.waist) * 3]); ten += m.hooks[i].tension / Math.max(1, tight * 2) * 92 } for (let b = 0; b < m.beads; b++) far = Math.max(far, Math.hypot(m.at[b * 3 + 1], m.at[b * 3 + 2]))
    let left = 0; for (const c of m.chains) if (m.sideOf(c) < 0) left++
    console.log((m.time / 60).toFixed(1).padStart(6), 'since', Math.max(-9, m.since / 60).toFixed(1), 'waiting', m.waiting, 'tight', tight, 'mono', mono, 'same', same, 'mixed', mixed, 'half', m.half.toFixed(1), '|x|', (off / 92).toFixed(2), 'gap', (ten / 92).toFixed(2), 'far', far.toFixed(1), 'left', left, 'lobe', m.shape.lobe.toFixed(1), 'reach', m.shape.reach.toFixed(1)) }
}
console.log('beads', m.beads, 'steps', steps, 'ms/step', ((performance.now() - t0) / steps).toFixed(2), 'released', (m.released / 60).toFixed(1))
