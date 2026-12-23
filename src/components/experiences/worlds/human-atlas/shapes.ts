import type { SystemId } from './anatomy'
import type { Atlas, Piece } from './atlas-file'

/** What a stage of the body shows: `on` as solid, `glass` as a clear shell. */
export type StageId = 'skin' | 'muscle' | 'vessels' | 'organs' | 'bones'
export const STAGES: readonly StageId[] = ['skin', 'muscle', 'vessels', 'organs', 'bones']
const ALL: SystemId[] = ['skeletal', 'muscular', 'cardiac', 'sensory', 'arterial', 'venous', 'nervous', 'respiratory', 'digestive', 'urinary', 'reproductive', 'breast', 'lymphatic', 'endocrine', 'connective']
export const SHOWN: Record<StageId, readonly SystemId[]> = {
  skin: ['integumentary', 'clothing', 'sensory'], muscle: ['muscular', 'connective', 'skeletal', 'sensory', 'breast', 'reproductive'], vessels: ['arterial', 'venous', 'nervous', 'cardiac', 'sensory'],
  organs: ['cardiac', 'respiratory', 'digestive', 'urinary', 'reproductive', 'lymphatic', 'endocrine', 'nervous', 'sensory'], bones: ['skeletal', 'connective'],
}
/** The clear skin keeps the outline of the body where nothing else does. */
export const GLASS: readonly StageId[] = ['vessels', 'organs']
/** The opening view, from the viewer's left to right. */
export const SLICES: readonly (readonly SystemId[])[] = [SHOWN.skin, SHOWN.muscle, ['skeletal', 'connective', 'arterial', 'venous', 'nervous', 'cardiac', 'respiratory', 'sensory', 'reproductive', 'urinary']]
export const APART: readonly SystemId[] = ALL
/** Seen around the face of a cut. */
export const OUTSIDE: readonly SystemId[] = ['integumentary', 'clothing', 'sensory']

/** Two places in the colour table that are not pieces: what fills the gaps, and the inside of tubes. */
export const FAT = 4095, HOLLOW = 4094
export const isHollow = (p: Piece) => p.system === 'arterial' || p.system === 'venous' || p.system === 'cardiac' && !/septum|papillary|valve/i.test(p.name) || p.system === 'respiratory' && /trachea|bronch|carina|cricoid|larynx/i.test(p.name) || p.system === 'digestive' && /colon|cecum|rectum|stomach|esophagus|duoden|jejunum|ileum|appendix|gallbladder/i.test(p.name) || /bladder|uterus|vagina/i.test(p.name)

/** The bones of both hands (27 each) and both feet (26 each), without the small sesamoid bones. */
const HAND_FOOT = /phalanx|metacarpal|metatarsal|calcaneus|talus|cuboid|cuneiform bone|navicular bone|capitate|hamate|lunate|pisiform|scaphoid|trapezium|trapezoid|triquetral/i
export const handsAndFeet = (atlas: Pick<Atlas, 'pieces'>) => atlas.pieces.filter(p => p.system === 'skeletal' && HAND_FOOT.test(p.name)).map(p => p.index)

type Tint = [test: RegExp, color: string]
const TINTS: Partial<Record<SystemId, Tint[]>> = {
  digestive: [[/gallbladder|biliary|hepatic duct|cystic duct|bile duct|duct of caudate/i, '#7f9a55'], [/pancreatic duct/i, '#efe0b8'], [/liver|hepatovenous/i, '#7a3527'], [/parotid|submandibular|sublingual/i, '#d9ab86'], [/colon|colic|cecum|rectum|append|taenia|ileocecal/i, '#c58d76'], [/ileum|jejunum|duoden/i, '#dba08c'], [/mesenter|mesocolon|mesoappendix/i, '#e6c78f'], [/stomach/i, '#d28f80'], [/pancrea/i, '#d9b071'], [/tongue|esophagus/i, '#c97a74']],
  urinary: [[/pyramid/i, '#7d2f2c'], [/papilla/i, '#d59a80'], [/calyx|pelvis/i, '#e9d3a4'], [/kidney|renal/i, '#a04d40'], [/bladder|ureter|urethra/i, '#dcb77c']], lymphatic: [[/spleen/i, '#8c4660'], [/thymus/i, '#d3aa94'], [/tonsil/i, '#c98078']], endocrine: [[/./, '#dda75c']],
  cardiac: [[/valve|cusp|leaflet/i, '#e6d6bd'], [/papillary/i, '#b3614f'], [/atrium/i, '#a4564a'], [/cavity/i, '#5b1f1c'], [/./, '#8f3a30']],
  nervous: [[/ventricle|plexus|canal|aqueduct|foramen/i, '#8fb9c9'], [/gyrus|gyri|lobe|lobule|insula|cerebellum|operculum|pole$|cuneus|cortex|planum/i, '#dfaea0'], [/white matter|callosum|commissure|fornix|capsule|peduncle|tract|radiation/i, '#efe2cc']],
  sensory: [[/lens$|pupil/i, '#15171a'], [/sclera|chamber|vitreous|cornea|ligament|aqueous/i, '#e9ecea'], [/iris|ciliaris/i, '#5b7f93'], [/choroid|retina/i, '#b5664f'], [/ear/i, '#d9a48b'], [/./, '#dcb9a6']],
  integumentary: [[/hair|brow/i, '#3a2c26'], [/lip/i, '#b87063']], muscular: [[/heart|ventricle/i, '#b9584e']],
  skeletal: [[/tooth|teeth/i, '#f6f3ea'], [/gingiva|gum of/i, '#cf8580'], [/cartilage/i, '#c6d6d8']], connective: [[/core of/i, '#e3b06a'], [/cartilage|disk/i, '#bcd0d3']],
  breast: [[/fatty/i, '#d8b87c'], [/lobes/i, '#d9849a'], [/duct|sinus/i, '#f1e4d2'], [/nipple|areol/i, '#b9715d']],
  reproductive: [[/ovary$/i, '#ead2b8'], [/ligament|mes[oa]/i, '#dccdb0'], [/uterus$/i, '#bd6f6b'], [/tube$/i, '#d6928c'], [/testis/i, '#e3cba6'], [/epididymis/i, '#c98f78'], [/deferent/i, '#e8dcc6'], [/vesicle/i, '#d9a96e'], [/prostate/i, '#c9885f'], [/glans/i, '#c78273'], [/penis/i, '#b9685f']],
}
export const BASE: Record<SystemId, string> = { skeletal: '#e6dcc4', muscular: '#964238', cardiac: '#98392f', sensory: '#dcb9a6', arterial: '#b8291f', venous: '#36599c', nervous: '#e8c069', respiratory: '#d99d96', digestive: '#d29a80', urinary: '#a04d40', lymphatic: '#7f9a6a', endocrine: '#dda75c', reproductive: '#c98083', breast: '#d9a08c', integumentary: '#bd8468', clothing: '#3d4d5d', connective: '#dcd6c4' }
/** Her brain comes with its regions, so its folds are coloured alike and only the deep parts stand out. */
const REGION: Record<string, string> = { white: '#efe2cc', water: '#8fb9c9', basal: '#c49a7c', thalamus: '#cc9a7c', hypo: '#c98d88', hippo: '#c9a08c', nigra: '#5b4848', stem: '#dcc9a8' }
export const tintOf = (p: Piece) => p.tint ?? (p.group ? REGION[p.group] ?? '#dfaea0' : TINTS[p.system]?.find(([re]) => re.test(p.name))?.[1]) ?? BASE[p.system]

/** Pieces that never appear until someone asks for the whole system by name. */
export const RESERVED = /pubic hair/i
/** Clear parts of the eye: drawn solid they would hide the iris, so they show only when taken apart or picked. */
export const CLEAR = /cornea$|anterior chamber|aqueous humor/i
/** On the muscles one breast keeps its fat and the other shows what lies inside it. */
export const BARE = /^right fatty tissue of the breast|^right (nipple|areola)$/i
export const isBrain = (p: Piece) => !!p.group || p.system === 'nervous' && /gyrus|cerebell|callosum|thalamus|ventricle|white matter|pons|medulla/i.test(p.name)
