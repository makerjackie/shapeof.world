import type { SystemId } from './anatomy'
import type { Atlas, Piece } from './atlas-file'

/** What a stage of the body shows: `on` as solid, `glass` as a clear shell. */
export type StageId = 'skin' | 'muscle' | 'vessels' | 'organs' | 'bones'
export const STAGES: readonly StageId[] = ['skin', 'muscle', 'vessels', 'organs', 'bones']
const ALL: SystemId[] = ['skeletal', 'muscular', 'cardiac', 'sensory', 'arterial', 'venous', 'nervous', 'respiratory', 'digestive', 'urinary', 'lymphatic', 'endocrine', 'connective']
export const SHOWN: Record<StageId, readonly SystemId[]> = {
  skin: ['integumentary', 'sensory'], muscle: ['muscular', 'connective', 'skeletal', 'sensory'], vessels: ['arterial', 'venous', 'nervous', 'cardiac', 'sensory'],
  organs: ['cardiac', 'respiratory', 'digestive', 'urinary', 'lymphatic', 'endocrine', 'nervous', 'sensory'], bones: ['skeletal', 'connective'],
}
/** The clear skin keeps the outline of the body where nothing else does. */
export const GLASS: readonly StageId[] = ['vessels', 'organs']
/** The opening view, from the viewer's left to right. */
export const SLICES: readonly (readonly SystemId[])[] = [SHOWN.skin, SHOWN.muscle, ['skeletal', 'connective', 'arterial', 'venous', 'nervous', 'cardiac', 'respiratory', 'sensory']]
export const APART: readonly SystemId[] = [...ALL, 'reproductive']

/** The bones of both hands (27 each) and both feet (26 each), without the small sesamoid bones. */
const HAND_FOOT = /phalanx|metacarpal|metatarsal|calcaneus|talus|cuboid|cuneiform bone|navicular bone|capitate|hamate|lunate|pisiform|scaphoid|trapezium|trapezoid|triquetral/i
export const handsAndFeet = (atlas: Atlas) => atlas.pieces.filter(p => p.system === 'skeletal' && HAND_FOOT.test(p.name)).map(p => p.index)

type Tint = [test: RegExp, color: string]
const TINTS: Partial<Record<SystemId, Tint[]>> = {
  digestive: [[/gallbladder|biliary|hepatic duct|cystic duct|duct of caudate/i, '#7f9a55'], [/liver|hepatovenous/i, '#7a3527'], [/colon|rectum|append|taenia|ileocecal/i, '#c58d76'], [/ileum|jejunum|duodenum/i, '#dba08c'], [/mesenter|mesocolon|mesoappendix/i, '#e6c78f'], [/stomach/i, '#d28f80'], [/pancrea/i, '#d9b071'], [/tongue|esophagus/i, '#c97a74']],
  urinary: [[/kidney/i, '#a04d40'], [/bladder|ureter|urethra/i, '#dcb77c']], lymphatic: [[/spleen/i, '#8c4660']], endocrine: [[/./, '#dda75c']],
  nervous: [[/gyrus|lobe|lobule|insula|cerebellum/i, '#dfaea0'], [/ventricle|plexus|canal|aqueduct|foramen/i, '#8fb9c9'], [/white matter|callosum|commissure|fornix|capsule/i, '#efe2cc']],
  sensory: [[/lens$/i, '#15171a'], [/sclera|chamber|vitreous|cornea|ligament/i, '#e9ecea'], [/iris|ciliaris/i, '#5b7f93'], [/choroid|retina/i, '#b5664f'], [/ear/i, '#d9a48b'], [/./, '#dcb9a6']],
  integumentary: [[/hair|brow/i, '#3a2c26'], [/lip/i, '#b87063']], muscular: [[/heart|ventricle/i, '#b9584e']],
  skeletal: [[/tooth/i, '#f6f3ea'], [/gingiva/i, '#cf8580'], [/cartilage/i, '#c6d6d8']], connective: [[/cartilage|disk/i, '#bcd0d3']],
}
export const BASE: Record<SystemId, string> = { skeletal: '#e6dcc4', muscular: '#964238', cardiac: '#98392f', sensory: '#dcb9a6', arterial: '#b8291f', venous: '#36599c', nervous: '#e8c069', respiratory: '#d99d96', digestive: '#d29a80', urinary: '#a04d40', lymphatic: '#7f9a6a', endocrine: '#dda75c', reproductive: '#c9a08f', integumentary: '#bd8468', connective: '#dcd6c4' }
export const tintOf = (p: Piece) => TINTS[p.system]?.find(([re]) => re.test(p.name))?.[1] ?? BASE[p.system]

/** Pieces that never appear until someone asks for the whole system by name. */
export const RESERVED = /pubic hair/i
/** Clear parts of the eye: drawn solid they would hide the iris, so they show only when taken apart or picked. */
export const CLEAR = /cornea$|anterior chamber/i
