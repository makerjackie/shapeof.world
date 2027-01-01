import type { contents } from '~/lib/cabinet'
import type { Pattern } from './objects'
import key from './art/key.bin?url'
import watch from './art/watch.bin?url'
import coin from './art/coin.bin?url'
import dial from './art/dial.bin?url'
import euro from './art/euro.bin?url'
import matches from './art/matches.bin?url'
import scissors from './art/scissors.bin?url'
import bulb from './art/bulb.bin?url'
import fork from './art/fork.bin?url'
import plug from './art/plug.bin?url'
import smallCoin from './art/small-coin.bin?url'
import smallBulb from './art/small-bulb.bin?url'
import smallPlug from './art/small-plug.bin?url'
import smallScissors from './art/small-scissors.bin?url'
import smallWatch from './art/small-watch.bin?url'
import { metals } from './jewels'
import { toolMetal, envelope } from './tools'
import { dialFace, dialMetal, hourLine } from './sundial'
import { commonFace, twoMetals } from './money'
import { kindling, woodcut } from './print'

export const patterns: Record<(typeof contents.craft)[number], Pattern> = {
  lock: { url: key, paint: metals },
  'watch-movement': { url: watch, shelf: smallWatch, paint: metals },
  'qingming-scroll': { url: coin, shelf: smallCoin, paint: metals },
  'sewing-machine': { url: scissors, shelf: smallScissors, paint: toolMetal, double: true },
  'power-grid': { url: bulb, shelf: smallBulb, paint: toolMetal, double: true, envelope },
  ear: { url: fork, paint: toolMetal, double: true },
  'car-teardown': { url: plug, shelf: smallPlug, paint: toolMetal, double: true },
  'earth-spin-orbit': { url: dial, paint: dialMetal, ink: ['uDial', dialFace], hourLine },
  'tshirt-world': { url: euro, paint: twoMetals, ink: ['uStamp', commonFace] },
  campfire: { url: matches, paint: kindling, ink: ['uCut', woodcut] },
}
