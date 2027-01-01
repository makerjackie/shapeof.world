// Slots are stable world IDs. The order here is also the order of the
// silhouettes in each atlas. An uncommissioned slot has no storage key.
export const contents = {
  craft: [
    'lock',
    'sewing-machine',
    'watch-movement',
    'qingming-scroll',
    'power-grid',
    'ear',
    'car-teardown',
    'campfire',
    'tshirt-world',
    'earth-spin-orbit',
  ],
  nature: [
    'snowflake',
    'typhoon-eye',
    'teeth',
    'bee-swarm',
    'vegetation-atlas',
    'moon-voyage',
    'rainbow',
    'volcano',
    'deep-dive',
    'heartbeat',
  ],
} as const
export type Chest = keyof typeof contents
export const pieces = [...contents.craft, ...contents.nature] as const
export type Piece = (typeof pieces)[number]
export const bays = {
  craft: [...contents.craft, 'ev-battery', 'radio-spectrum'],
  nature: [...contents.nature, 'hospital', 'eye'],
} as const
export type Bay = (typeof bays)[Chest][number]
export const chestOf = (id: Bay): Chest => (bays.nature.some((x) => x === id) ? 'nature' : 'craft')
export const isPiece = (id: Bay): id is Piece => pieces.some((x) => x === id)
export type Slide = { id: 'snowflake'; day: string; sky: string }
export type Keepsake = { id: Exclude<Piece, 'snowflake'>; day: string } | Slide
export type Collection = Partial<Record<Piece, Keepsake>> & { nextSnowflake?: Slide }

export const cabinetKey = 'oneworld.cabinet.v1'
export const specimen = 'vsvtvttrsrsrvrvrwrwPwVwWtjs9s7trtLtPtIuxvuuvtwtwtKtNuOsQsQti'
export function localDay(date: Date) {
  const pair = (n: number) => String(n).padStart(2, '0')
  return [date.getFullYear(), pair(date.getMonth() + 1), pair(date.getDate())].join('-')
}

function isDay(day: unknown): day is string {
  if (typeof day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return false
  const date = new Date(day + 'T00:00:00Z')
  return Number.isFinite(date.getTime()) && date.toISOString().startsWith(day)
}

function readSlide(item: Partial<Slide> | undefined): Slide | undefined {
  if (
    item?.id === 'snowflake' &&
    isDay(item.day) &&
    typeof item.sky === 'string' &&
    /^(?:[0-9a-zA-Z_-]{2}){1,30}$/.test(item.sky)
  )
    return { id: 'snowflake', day: item.day, sky: item.sky }
}

export function unpack(raw: string | null): Collection {
  const out: Collection = {}
  if (!raw) return out
  try {
    const obj = JSON.parse(raw)
    for (const id of pieces) {
      const item = obj?.[id]
      if (item?.id !== id || !isDay(item.day)) continue
      if (id === 'snowflake') {
        const slide = readSlide(item)
        if (!slide) continue
        out[id] = slide
        const next = readSlide(obj.nextSnowflake)
        if (next && slide.sky !== next.sky) out.nextSnowflake = next
      } else out[id] = { id, day: item.day }
    }
  } catch {
    /* A missing or corrupt record leaves the shelf empty. */
  }
  return out
}

/** A director's preview occupies no space in the visitor's collection. */
export function preview(fill: string | null, day: string): Collection | null {
  if (fill === null) return null
  const want = fill === '1' ? pieces : fill.split(',')
  const out: Collection = {}
  for (const id of pieces)
    if (want.includes(id)) out[id] = id === 'snowflake' ? { id, day, sky: specimen } : { id, day }
  return out
}
