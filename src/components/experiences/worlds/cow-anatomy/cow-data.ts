/**
 * Eleven items from Chaozhou local standard DB4451/T 9—2024 (beef hotpot): where each sits is from its
 * table 2, how long it is dipped from table 5. Each is placed on the large US cut it is part of. Shares are percent of carcass
 * weight, bone in, from University of Tennessee Extension PB1829 (880 lb carcass).
 */
import { LIVE_KG } from './yield-model'

export type Primal = 'offal' | 'chuck' | 'brisket' | 'shank' | 'ribLoin' | 'plateFlank' | 'round'
export type CutId = 'tongue' | 'neck' | 'chuck-flap' | 'chuck-tender' | 'brisket' | 'front-shank' | 'loin' | 'flank' | 'tender' | 'hind-shank' | 'tripe'

export const primals: Record<Primal, { label: string; share: number | null }> = {
  offal: { label: '内脏', share: null },
  chuck: { label: '肩颈', share: 26.8 },
  brisket: { label: '前胸', share: 3.8 },
  shank: { label: '前腿腱', share: 3.1 },
  ribLoin: { label: '肋脊和腰脊', share: 26.8 },
  plateFlank: { label: '腹部', share: 13.5 },
  round: { label: '后腿', share: 22.4 },
}

export type Cut = {
  id: CutId
  label: string
  primal: Primal
  /** Where it sits, from table 2 of the standard. */
  where: string
  /** Column and row on the sheet of plates. */
  atlas: readonly [number, number]
  texture: string
  /** Seconds in the pot, from the standard's demonstration. */
  time: string
}

export const cuts: readonly Cut[] = [
  { id: 'tongue', label: '牛舌', primal: 'offal', where: '一头牛只有这一条', atlas: [0, 0], texture: '细密，略爽脆', time: '15–20 秒' },
  { id: 'neck', label: '脖仁', primal: 'chuck', where: '后颈上常活动的一块', atlas: [1, 0], texture: '雪花多，香滑', time: '10–12 秒' },
  { id: 'chuck-flap', label: '匙仁', primal: 'chuck', where: '脖仁下面的一块，连着肋骨', atlas: [2, 0], texture: '细嫩多汁', time: '10–12 秒' },
  { id: 'chuck-tender', label: '匙柄', primal: 'chuck', where: '匙仁下面的一块', atlas: [3, 0], texture: '中间一条筋，有嚼劲', time: '10–12 秒' },
  { id: 'brisket', label: '胸口朥', primal: 'brisket', where: '前胸上黄里带白的一块', atlas: [0, 1], texture: '筋脂多，脆', time: '3–5 分钟' },
  { id: 'front-shank', label: '三花趾', primal: 'shank', where: '前小腿腱子的芯', atlas: [1, 1], texture: '筋花交织，脆爽', time: '12–15 秒' },
  { id: 'loin', label: '吊龙', primal: 'ribLoin', where: '脊背上的一长条', atlas: [2, 1], texture: '软嫩，肥瘦相间', time: '10–12 秒' },
  { id: 'flank', label: '肥胼', primal: 'plateFlank', where: '肚皮上的夹层肉', atlas: [3, 1], texture: '肥瘦层纹，脂香浓', time: '15–20 秒' },
  { id: 'tripe', label: '牛百叶', primal: 'offal', where: '牛有四个胃，这是第三个', atlas: [2, 2], texture: '叶片薄，清脆', time: '8–10 秒' },
  { id: 'tender', label: '嫩肉', primal: 'round', where: '腰臀上的瘦肉', atlas: [0, 2], texture: '瘦，嫩而有嚼劲', time: '10–12 秒' },
  { id: 'hind-shank', label: '五花趾', primal: 'round', where: '后腿内侧的腱子', atlas: [1, 2], texture: '筋肉相连，弹牙', time: '12–15 秒' },
]
export const cutOf = (id: CutId) => cuts.find(cut => cut.id === id)!

/** What the trade says (澎湃号, 2024): a 500 kg cow yields about 0.5–1 kg of 脖仁. 果壳 (2021) says 700 g at most. */
export const NECK_SOURCE_KG = { low: 0.5, high: 1, cowKg: 500 } as const
/** The same estimate scaled in proportion to the cow on screen. */
export const NECK_KG = {
  low: (NECK_SOURCE_KG.low * LIVE_KG) / NECK_SOURCE_KG.cowKg,
  high: (NECK_SOURCE_KG.high * LIVE_KG) / NECK_SOURCE_KG.cowKg,
  cowKg: LIVE_KG,
} as const
