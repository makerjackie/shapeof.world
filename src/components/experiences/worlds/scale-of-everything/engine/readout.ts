/**
 * What the corner readout calls the frame, from the node the HUD picked (label.ts) and the
 * frame's real height in metres. A node's bounding sphere can be far larger than what the
 * frame shows (the heliosphere node spans 120 au, so it was named over a frame holding only
 * the Earth and the Moon); here the name follows what is actually in the frame.
 *
 * Pure (no three.js, no DOM), shared with tests.
 */
import type { NodeId } from './scale-graph'

export interface Bilingual {
  zh: string
  en: string
}
export interface ReadoutName {
  label: Bilingual
  note?: Bilingual
}

const AU = 1.495978707e11
const MPC = 3.0856775814913673e22

/** Frame heights (m) where the solar-system names change (the heliopause is 240 au across). */
export const SOLAR_BANDS = {
  earthMoon: 5e9,
  inner: 1.2e12,
  planets: 2.5e13,
  oort: 4e14,
}

/** The Local Group (5.1 Mpc across) is named while the frame is at most this tall. */
export const LOCAL_GROUP_MAX_FIELD_M = 4 * MPC

/** The DNA double helix is the frame's subject between these frame heights (m). */
export const DNA_FIELD_M: readonly [number, number] = [0.9e-9, 8e-9]

export function readoutName(level: NodeId, fieldM: number, base: ReadoutName): ReadoutName {
  if (level === 'heliosphere' || level === 'sun') {
    // The Moon (384,000 km out) is inside the frame once the frame is ~6e8 m tall.
    if (fieldM < 6e8) return { label: { zh: '地球', en: 'The Earth' }, note: { zh: '月球在 38 万公里外，还在画面之外', en: 'The Moon is 384,000 km away, still outside the frame' } }
    if (fieldM < SOLAR_BANDS.earthMoon) return { label: { zh: '地球与月球', en: 'The Earth and the Moon' }, note: { zh: '月球轨道：38 万公里', en: "The Moon's orbit: 384,000 km" } }
    if (fieldM < SOLAR_BANDS.inner) return { label: { zh: '内太阳系', en: 'Inner solar system' }, note: { zh: '地球轨道：1 天文单位（1.5 亿公里）；黄道尘埃盘亮度已提高（示意）', en: "The Earth's orbit: 1 au (150 million km); the zodiacal dust is brightened (schematic)" } }
    if (fieldM < SOLAR_BANDS.planets) return { label: { zh: '太阳系', en: 'The solar system' }, note: { zh: '行星轨道按 2026-10-15 的星历；尘埃盘亮度已提高（示意）', en: 'Planet orbits from the ephemeris for 2026-10-15; dust brightened (schematic)' } }
    if (fieldM < SOLAR_BANDS.oort) return { label: { zh: '日球层', en: 'The heliosphere' }, note: { zh: '太阳风吹出的泡，边界约 120 天文单位；肉眼看不见，这里不画', en: 'The bubble blown by the solar wind, edge ~120 au; invisible to the eye, so not drawn' } }
    return { label: { zh: '奥尔特云（示意）', en: 'The Oort cloud (schematic)' }, note: { zh: '彗星的远方仓库，约 2,000–100,000 天文单位；从未被直接看到，范围与亮度为示意', en: 'The distant store of comets, ~2,000–100,000 au; never seen directly, extent and brightness are schematic' } }
  }
  // α Centauri (1.34 pc) enters the frame when the frame is ~1.5e17 m tall: before that only the
  // Oort cloud is there to name.
  if (level === 'solar-neighbourhood' && fieldM < 1.5e17) {
    return { label: { zh: '奥尔特云（示意）', en: 'The Oort cloud (schematic)' }, note: { zh: '彗星的远方仓库，约 2,000–100,000 天文单位；从未被直接看到，范围与亮度为示意', en: 'The distant store of comets, ~2,000–100,000 au; never seen directly, extent and brightness are schematic' } }
  }
  // Past the first sink (s < −4.25) the dead layer has gone and the living cells fill the frame.
  if (level === 'corneocytes' && fieldM < 3.9e-5) return { label: { zh: '活细胞层', en: 'Living cell layer' }, note: { zh: '细胞排列为示意', en: 'Cell arrangement is schematic' } }
  if (level === 'local-group' && fieldM > LOCAL_GROUP_MAX_FIELD_M) return cosmicWeb()
  if (level === 'laniakea') return cosmicWeb()
  if (level === 'observable-universe') {
    return { label: base.label, note: { zh: '以观察者为中心；边缘是宇宙微波背景（WMAP 实测，颜色与对比为约定）', en: 'Centred on the observer; the edge is the cosmic microwave background (WMAP data; colours and contrast are a convention)' } }
  }
  if ((level === 'nucleosome' || level === 'atoms' || level === 'chromatin' || level === 'carbon') && fieldM >= DNA_FIELD_M[0] && fieldM <= DNA_FIELD_M[1]) {
    return { label: { zh: 'DNA 双螺旋', en: 'The DNA double helix' }, note: { zh: '宽 2 纳米，每个碱基对升高 0.34 纳米；结构来自 PDB 1KX5 / 1BNA，颜色是约定', en: '2 nm wide, 0.34 nm per base pair; structure from PDB 1KX5 / 1BNA, colours are a convention' } }
  }
  if (level === 'atoms' && fieldM > DNA_FIELD_M[1]) {
    return { label: { zh: '核小体：DNA 缠绕组蛋白', en: 'Nucleosome: DNA wound on histones' }, note: { zh: '结构来自 PDB 1KX5；颜色是约定（分子没有颜色）', en: 'Structure from PDB 1KX5; colours are a convention (molecules have none)' } }
  }
  if (level === 'carbon' && fieldM < 2.5e-11) {
    return { label: base.label, note: { zh: '电子云是概率，不是物质；亮度已调低，中间的亮点是原子核（直径约为原子的七万分之一：碳原子范德华直径 0.34 纳米，原子核电荷直径约 5 飞米）', en: 'The electron cloud is a probability, not matter; exposure is lowered; the bright point is the nucleus (about 1/70,000 of the atom across: carbon’s van der Waals diameter 0.34 nm, its nuclear charge diameter about 5 fm)' } }
  }
  return base
}

function cosmicWeb(): ReadoutName {
  return { label: { zh: '宇宙网', en: 'The cosmic web' }, note: { zh: '统计示意，不是真实天图：星系沿纤维和墙分布，中间是空洞', en: 'A statistical illustration, not the real sky: galaxies along filaments and walls around voids' } }
}

export { AU }
