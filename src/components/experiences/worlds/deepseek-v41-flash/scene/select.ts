import type { NetworkFrame } from '../mini/network-types'

export function nodeKey(column: number, index: number) {
  return 1000 * column + index
}

/** Resolve a user's tap without ever inventing a connection. A node tap selects
 * its strongest incoming contribution (or outgoing if it is an input), while an
 * explicit wire tap is anchored at its destination. Both IDs are zero-based. */
export function resolveFocus(net: NetworkFrame, node = -1, edge = -1): {node:number; edge:number} {
  const { columns, edges, op } = net
  const forced = edges[edge]
  if (forced) {
    // An input node owns its strongest outgoing edge. Resolving an already
    // selected pair again (e.g. after changing its gain) must keep that node.
    const source = nodeKey(forced.from, forced.i)
    return { node: node === source ? source : nodeKey(forced.to, forced.j), edge }
  }

  let column = Math.floor(node / 1000)
  let row = node % 1000
  if (!Number.isInteger(node) || columns[column]?.values[row] === undefined) {
    // With a whole expert muted there is no active Down output to rank.
    // Reopen the declared mask operation, also for a deep link with no pick.
    if (op === 'expert' && net.facts.muted === 1) {
      const mask = columns.findIndex(c => c.id === 'silu')
      const unit = net.facts.coordinate >= 0 ? net.facts.coordinate : net.facts.channel
      if (Number.isInteger(unit) && columns[mask]?.values[unit] !== undefined) {
        return resolveFocus(net,nodeKey(mask,unit))
      }
    }
    // The Q/K post-rotation column contains only two mixed coordinates. Start
    // one step earlier so a tap immediately exposes a complete projection row.
    const project = ['encQ', 'encK', 'encV', 'decQ', 'decK', 'decV', 'globalK', 'globalV'].includes(op)
    column = project ? Math.min(1, columns.length - 1) : columns.length - 1
    const col = columns[column]
    if (!col?.values.length) return { node: -1, edge: -1 }
    let best = -Infinity
    row = 0
    for (let i = 0; i < col.values.length; i++) {
      if (col.active?.[i] === false) continue
      const score = op === 'head' ? col.values[i] : Math.abs(col.values[i])
      // Ties keep the earlier entry in the original vocabulary or channel order.
      if (score > best) { best = score; row = i }
    }
    node = nodeKey(column, row)
  }

  let incoming = -1, outgoing = -1
  for (let k = 0; k < edges.length; k++) {
    const e = edges[k]
    if (e.to === column && e.j === row && (incoming < 0 || Math.abs(e.term) > Math.abs(edges[incoming].term))) incoming = k
    if (e.from === column && e.i === row && (outgoing < 0 || Math.abs(e.term) > Math.abs(edges[outgoing].term))) outgoing = k
  }
  return { node, edge: incoming !== -1 ? incoming : outgoing }
}
