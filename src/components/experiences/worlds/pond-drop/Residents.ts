/**
 * The neighbours that share the drop with the Paramecium. Lengths are
 * micrometres. Sizes are measured or typical; how the inside is laid out is
 * drawn after photographs. See SOURCE.md.
 */
import { Group, Mesh } from 'three'
import { createDiatoms } from './Diatoms'
import { createEuglena } from './Euglena'
import type { ResidentId } from './model'
import type { glow, Optics } from './optics'
import type { Resident } from './resident'
import { createTardigrade } from './Tardigrade'
import { createVolvox } from './Volvox'
import { createVorticella } from './Vorticella'
import { createWeed } from './Weed'

/** Those seen from outside are there at once; the others are made one by one while nobody is waiting, or the moment they are asked for. */
export function createResidents(shared: Optics, detail: number) {
  const group = new Group(), all: Resident[] = [], threads: ReturnType<typeof createWeed>['threads'] = []
  const makers = new Map<ResidentId | 'weed', () => { group: Group }>([
    ['volvox', () => createVolvox(shared, detail)], ['diatom', () => createDiatoms(shared)], ['euglena', () => createEuglena(shared)],
    ['weed', () => createWeed(shared, detail)], ['vorticella', () => createVorticella(shared, detail)], ['tardigrade', () => createTardigrade(shared)],
  ])
  const make = (id: ResidentId | 'weed') => {
    const made = makers.get(id)?.()
    if (!made) return
    makers.delete(id)
    group.add(made.group)
    if ('threads' in made) threads.push(...(made as ReturnType<typeof createWeed>).threads)
    else all.push(made as Resident)
    return made.group
  }
  make('volvox'); make('diatom')
  return {
    group, all, threads,
    find(id: ResidentId) { make(id); return all.find(resident => resident.id === id)! },
    /** Makes the next one that is missing, if any. */
    more() { const [next] = makers.keys(); return next && make(next) },
    dispose() { group.traverse(object => { if (object instanceof Mesh) { object.geometry.dispose(); (object.material as ReturnType<typeof glow>).dispose() } }) },
  }
}
