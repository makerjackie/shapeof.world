import { readNumber, readOption } from '~/lib/share-state'
import { pairs } from './litho'
import { places } from './places'

/** Only a fresh visit starts on the wafer. A shared place keeps its own entry point. */
export function readVisit(source: Record<string, string>) {
  return {
    place: readOption(source, 'place', ['', ...places] as const, ''),
    mode: readOption(source, 'mode', ['slow', 'play', 'fast'] as const, 'slow'),
    at: readNumber(source, 'at', -1, { min: -1, max: 20 }),
    filling: readOption(source, 'filling', ['vacuum', 'air', 'glass'] as const, 'vacuum'),
    machine: readOption(source, 'machine', ['duv', 'low', 'high'] as const, 'low'),
    pattern: readOption(source, 'pattern', ['lines', 'circuit', 'own'] as const, 'lines'),
    count: readNumber(source, 'count', 12, { min: pairs.least, max: pairs.most }),
  }
}
