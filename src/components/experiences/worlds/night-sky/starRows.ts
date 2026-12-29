export const RECORD = 15

/** Invert the column shuffle in scripts/night-sky/stars.mjs. The first
 * two 24-bit fields are byte differences. Preserve the exact row order
 * because the separately loaded parallaxes use the same index. */
export async function starRows(bytes: Uint8Array) {
  let columns = bytes
  if (bytes[0] === 0x1f && bytes[1] === 0x8b) {
    const data = new Response(new Uint8Array(bytes)).body!.pipeThrough(new DecompressionStream('gzip'))
    columns = new Uint8Array(await new Response(data).arrayBuffer())
  }
  if (columns.length !== 19054 * RECORD) throw Error('Incomplete Hipparcos catalogue')
  const rows = new Uint8Array(columns.length)
  let at = 0
  for (let i = 0; i < RECORD; ++i) {
    let previous = 0
    for (let j = i; j < rows.length; j += RECORD) {
      rows[j] = columns[at++] + previous
      if (i < 6) previous = rows[j]
    }
  }
  return rows.buffer
}
