import cities from './cities.zh.json'
import type { Airport, Network } from './model'

const chinese: Readonly<Record<string, string>> = cities
const aliases: Readonly<Record<string, string>> = {
  CSX: 'Changsha', NGB: 'Ningbo', DYG: 'Zhangjiajie', SFO: 'San Francisco', PEK: 'Beijing Peking',
  ICN: 'Seoul Incheon', JFK: 'NYC New York Kennedy', EWR: 'NYC New York', LGA: 'NYC New York',
  SIN: 'Singapore Changi', BKK: 'Bangkok', TPE: 'Taipei Taoyuan', KIX: 'Osaka', NRT: 'Tokyo Narita',
}
export function nameOf(place: Airport, en: boolean) {
  if (!en && chinese[place.code]) return chinese[place.code]
  if (place.code === 'CSX') return 'Changsha'
  if (place.code === 'NGB') return 'Ningbo'
  return place.city
}

function normalize(value: string) {
  return value.normalize('NFKD').replace(/[\u0300-\u036f\s'.-]/g, '').toLowerCase()
}

export function searchDirectory(net: Network) {
  const rows = net.ranked.map(port => ({
    port, code: port.code.toLowerCase(), city: normalize(nameOf(port, true)),
    label: normalize(nameOf(port, false)), alias: normalize(aliases[port.code] ?? ''),
    name: normalize(port.name), region: normalize(port.region),
  }))
  return (query: string): Airport[] => {
    const key = normalize(query.trim())
    if (!key) return net.ranked
    const groups: Airport[][] = [[], [], [], []]
    for (const row of rows) {
      const rank = row.code === key ? 0 : row.city === key || row.label === key ? 1 :
        row.code.startsWith(key) || row.city.startsWith(key) || row.label.startsWith(key) || row.alias.startsWith(key) ? 2 :
        [row.city, row.label, row.alias, row.name, row.region].some(part => part.includes(key)) ? 3 : -1
      if (rank >= 0) groups[rank].push(row.port)
    }
    return groups.flat()
  }
}
