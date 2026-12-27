/** Tiny nonzero weights must remain distinguishable from future masked positions. */
export function pct(p: number) {
  if (p > 0 && p < .001) return '<0.1%'
  if (p < 1 && p > .999) return '>99.9%'
  return (100 * p).toFixed(1) + '%'
}
