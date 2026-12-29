/** Openings along the south front and in the side walls: from, to, sill, head (metres). */
export const frontBays = [
  [-5.35, -2.65, .96, 2.53], [-1.8, 2.4, 0, 2.55], [3.06, 5.47, .96, 2.53],
] as const
export const sideBays = [
  [-3.32, -1.82, 1.22, 2.46], [-1.01, .73, .96, 2.50],
] as const
/** The east home is the west one seen in a mirror. */
export const mirror = (x: number, west: boolean) => west ? x : 12 - x
