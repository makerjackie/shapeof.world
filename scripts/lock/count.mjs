// node scripts/lock/count.mjs
// Independent direct enumeration. Include leading zeroes in every position.
import assert from 'node:assert/strict'
const ways = [1]
for (let n = 1; n <= 5; n++) {
  let keep = 0
  for (let value = 0; value < 10 ** n; value++) {
    let q = value,
      ok = true
    for (let j = 1; j < n; j++) {
      const next = Math.floor(q / 10)
      if (Math.abs((q % 10) - (next % 10)) > 7) {
        ok = false
        break
      }
      q = next
    }
    if (ok) keep++
  }
  ways.push(keep)
  console.log(n, 'positions,', 10 ** n, 'possible,', 10 ** n - keep, 'excluded,', keep, 'remain')
}
assert.deepEqual(ways, [1, 10, 94, 890, 8420, 79666])
