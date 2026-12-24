/** The human chromosomes: name, length in millions of letters, and how far along the waist (centromere) sits. GRCh38, from the UCSC cytoBandIdeo table. */
const kinds: [string, number, number][] = [
  ['1', 249, 123.4], ['2', 242.2, 93.9], ['3', 198.3, 90.9], ['4', 190.2, 50], ['5', 181.5, 48.8], ['6', 170.8, 59.8], ['7', 159.3, 60.1], ['8', 145.1, 45.2],
  ['9', 138.4, 43], ['10', 133.8, 39.8], ['11', 135.1, 53.4], ['12', 133.3, 35.5], ['13', 114.4, 17.7], ['14', 107, 17.2], ['15', 102, 19], ['16', 90.3, 36.8],
  ['17', 83.3, 25.1], ['18', 80.4, 18.5], ['19', 58.6, 26.2], ['20', 64.4, 28.1], ['21', 46.7, 12], ['22', 50.8, 15], ['X', 156, 61],
]
/** The cell shown is a woman's: 22 pairs and two X. */
export const chromosomes = kinds.flatMap(([name, letters, waist], kind) => [0, 1].map(copy => ({ name, kind, copy, letters, waist })))
/** One letter of DNA adds this much to the length of the thread, in nanometres. */
export const RISE = 0.34
/** All the thread in one cell that is not dividing, in metres. */
export const metres = chromosomes.reduce((sum, c) => sum + c.letters, 0) * 1e6 * RISE * 1e-9
/** Packed for division: millions of letters in one micrometre of chromatid. Chromosome 1 comes out at 7.5 µm, close to what is seen under a microscope. */
export const PACKED = 33
/** How many times shorter the packed chromosome is than its own thread. */
export const shorter = PACKED * 1e6 * RISE * 1e-3
