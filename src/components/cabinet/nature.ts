import type { contents } from '~/lib/cabinet'
import type { Pattern } from './objects'
import slide from './art/slide.bin?url&no-inline'
import sonde from './art/sonde.bin?url'
import vial from './art/vial.bin?url'
import lapillus from './art/lapillus.bin?url'
import bee from './art/bee.bin?url'
import leaf from './art/leaf.bin?url'
import valve from './art/valve.bin?url'
import tooth from './art/tooth.bin?url'
import prism from './art/prism.bin?url&no-inline'
import reflector from './art/reflector.bin?url&no-inline'
import smallBee from './art/small-bee.bin?url'
import smallTooth from './art/small-tooth.bin?url'
import smallValve from './art/small-valve.bin?url'
import smallSonde from './art/small-sonde.bin?url'
import smallRock from './art/small-lapillus.bin?url'
import { sampleGlass } from './bottle'
import { vesicles } from './vesicles'
import { insect } from './worker'
import { lamina } from './lamina'
import { stellite } from './valve'
import { ivory } from './ivory'
import { facets } from './prism'
import { parachute, specimenGlass } from './jewels'
import { Sediment } from './sediment'
import { handwriting } from './frost'

export const patterns: Record<(typeof contents.nature)[number], Pattern> = {
  snowflake: { url: slide, paint: specimenGlass },
  'typhoon-eye': { url: sonde, shelf: smallSonde, paint: parachute, double: true },
  'deep-dive': { url: vial, paint: sampleGlass, ink: ['uLabel', handwriting], sediment: () => new Sediment() },
  volcano: { url: lapillus, shelf: smallRock, paint: vesicles },
  'bee-swarm': { url: bee, shelf: smallBee, paint: insect, double: true },
  'vegetation-atlas': { url: leaf, paint: lamina, double: true },
  heartbeat: { url: valve, shelf: smallValve, paint: stellite },
  teeth: { url: tooth, shelf: smallTooth, paint: ivory },
  rainbow: { url: prism, paint: facets },
  'moon-voyage': { url: reflector, paint: facets },
}
