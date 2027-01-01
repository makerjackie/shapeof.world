import type { Bay, Chest, Piece } from '~/lib/cabinet'
import { spanOf, tray } from './placement.ts'

/** One dimensioned elevation per chest and view. All cuts are centre
 * lines. The same split makes a physical board, two openings, two touch
 * bounds and a pair of correctly positioned sun-bleached silhouettes. */
type Part = Bay | 'doors' | ['x' | 'y', number, Part, Part]
const x = (u: number, left: Part, right: Part): Part => ['x', u, left, right]
const y = (v: number, below: Part, above: Part): Part => ['y', v, below, above]
function elevation(chest: Chest, tall: boolean, root: Part) {
  const half = tall ? 332 : 599,
    top = tall ? 1640 : 840
  const nature = chest === 'nature'
  const rails: number[][] = [],
    stiles: number[][] = [],
    drawers: number[][] = []
  const places: Record<string, number[]> = {},
    cells: Record<string, number[]> = {}
  const trays: Piece[] = []
  let doors: number[] = [],
    moon: number[] = []
  function cut(part: Part, l: number, r: number, b: number, t: number) {
    if (typeof part === 'string') {
      const slot = [l, r, b, t]
      if (part === 'doors') {
        doors = slot
        return
      }
      if (part === (nature ? 'snowflake' : 'watch-movement')) moon = slot
      if (tray(part)) {
        drawers.push(slot)
        trays.push(part as Piece)
      }
      places[part] = [(l + r) / 2, b, t, spanOf(part)]
      cells[part] = slot
      return
    }
    const [axis, at, low, high] = part
    if (axis === 'x') {
      stiles.push([at, b, t])
      cut(low, l, at - 6, b, t)
      cut(high, at + 6, r, b, t)
    } else {
      rails.push([l, r, at])
      cut(low, l, r, b, at - 6)
      cut(high, l, r, at + 6, t)
    }
  }
  cut(root, -half, half, 56, top)
  return {
    half,
    top,
    chest,
    tall,
    rails,
    stiles,
    drawers,
    doors,
    moon,
    trays,
    places,
    cells,
    pencil: tall ? [-43, 208, 0.223] : nature ? [228, 273, -0.29] : [-311, 282, 0.505],
    cup: tall || nature ? [] : [-897, 112],
    frame: tall ? [783, 2052] : [1550, 1186],
    target: tall ? [-4, 829, -45] : [nature ? -11 : 23, 423, -54],
    eye: tall ? [753, 1915, 5390] : [nature ? -679 : 864, 1512, 4632],
  }
}
const machines = x(143, 'car-teardown', 'ev-battery')
const fork = x(465, y(165, 'tshirt-world', 'radio-spectrum'), 'ear')
const wide = elevation(
  'craft',
  false,
  x(
    -32,
    x(-360, y(401, y(202, 'doors', 'power-grid'), 'sewing-machine'), y(453, 'campfire', 'watch-movement')),
    x(299, y(562, y(162, 'qingming-scroll', machines), 'lock'), y(536, fork, 'earth-spin-orbit')),
  ),
)
const tall = elevation(
  'craft',
  true,
  x(
    33,
    y(
      957,
      y(856, y(502, y(240, 'doors', 'power-grid'), 'campfire'), 'qingming-scroll'),
      y(1352, 'watch-movement', 'lock'),
    ),
    y(
      845,
      y(536, x(198, y(168, 'tshirt-world', 'radio-spectrum'), 'ear'), 'earth-spin-orbit'),
      y(1261, 'sewing-machine', x(193, 'car-teardown', 'ev-battery')),
    ),
  ),
)
const maple = elevation(
  'nature',
  false,
  x(
    30,
    x(
      -341,
      y(551, y(336, y(190, 'doors', 'volcano'), 'bee-swarm'), 'moon-voyage'),
      y(424, y(166, 'vegetation-atlas', 'heartbeat'), 'snowflake'),
    ),
    x(293, y(314, 'rainbow', 'typhoon-eye'), y(614, y(412, x(455, 'deep-dive', 'hospital'), 'teeth'), 'eye')),
  ),
)
const upright = elevation(
  'nature',
  true,
  x(
    33,
    y(
      875,
      y(563, y(446, y(242, 'doors', 'heartbeat'), 'vegetation-atlas'), 'moon-voyage'),
      y(1261, 'snowflake', x(-154, 'deep-dive', 'hospital')),
    ),
    y(816, y(576, y(364, x(170, 'volcano', 'teeth'), 'rainbow'), 'eye'), y(1161, 'bee-swarm', 'typhoon-eye')),
  ),
)
export default { wide, tall, maple, upright }
