import type { Color } from 'three'

const hsl = { h: 0, s: 0, l: 0 }
/** Rooms are built like architects' models: plaster, pale wood and steel. Only blood, skin and lamplight keep their colour. */
export function quiet<C extends Color>(c: C): C {
  c.getHSL(hsl)
  const { h, s, l } = hsl
  if (h > .17 && h < .93) return c.setHSL(.53, Math.min(.09, s * .16), l > .3 && l < .8 ? l * .72 + .2 : l) as C
  if (h > .055) return c.setHSL(h, s * (l > .72 ? .7 : .55), l) as C
  return c
}
