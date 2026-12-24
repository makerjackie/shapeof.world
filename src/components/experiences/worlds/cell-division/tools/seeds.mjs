import { Mitosis } from '../mitosis.ts'
for (let seed = 1; seed <= 24; seed++) { const m = new Mitosis(seed); let one = 0, few = NaN, last = -1; while (m.time < 5400 && Number.isNaN(m.tied)) { m.step(1); let n = 0, w = -1; for (let c = 0; c < 46; c++) if (!m.settled(c)) { n++; w = c } if (n < 6 && Number.isNaN(few)) few = m.time; if (n === 1) { one = w === last ? one + 1 : 1; last = w } }
  console.log(seed, 'five left', (few / 60).toFixed(1), 'tied', (m.tied / 60).toFixed(1), 'last', last, 'alone for', one, 's') }
