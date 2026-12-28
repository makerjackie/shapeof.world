/** Printing inks of the sample tickets. */
export type ProfileId = 'cn' | 'us'
/** Where money ends up. China splits surplus into profit and depreciation; the U.S. tables do not. */
export type Dest = 'wages' | 'profit' | 'depreciation' | 'surplus' | 'tax' | 'imports'

export const NOTE_INK: Record<ProfileId, { ink: string; deep: string; tint: string }> = {
  cn: { ink: '#b4313d', deep: '#6d1626', tint: '#f3d6cf' },
  us: { ink: '#2c6a4c', deep: '#173d2b', tint: '#d8e6d2' },
}

export function rgba(hex: string, alpha: number): string {
  const value = hex.replace('#', '')
  const r = parseInt(value.slice(0, 2), 16)
  const g = parseInt(value.slice(2, 4), 16)
  const b = parseInt(value.slice(4, 6), 16)
  return `rgba(${r}, ${g}, ${b}, ${alpha})`
}

export function mix(a: string, b: string, t: number): string {
  const pa = a.replace('#', '')
  const pb = b.replace('#', '')
  const channel = (i: number) => {
    const va = parseInt(pa.slice(i, i + 2), 16)
    const vb = parseInt(pb.slice(i, i + 2), 16)
    return Math.round(va + (vb - va) * t).toString(16).padStart(2, '0')
  }
  return `#${channel(0)}${channel(2)}${channel(4)}`
}
