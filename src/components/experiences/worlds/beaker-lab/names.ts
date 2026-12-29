import type { Reagent } from './model'

export const formulas: Record<Reagent, string> = {
  calcium: 'CaCl₂', carbonate: 'Na₂CO₃', bicarbonate: 'NaHCO₃', acid: 'CH₃COOH',
  base: 'NaOH', salt: 'NaCl', water: 'H₂O',
}
/** What is written on the bottles. Household names where the substance has one. */
export const labels: Record<Reagent, { zh: string; en: string }> = {
  calcium: { zh: '氯化钙', en: 'Calcium chloride' },
  carbonate: { zh: '碳酸钠', en: 'Sodium carbonate' },
  bicarbonate: { zh: '小苏打', en: 'Baking soda' },
  acid: { zh: '醋酸', en: 'Acetic acid' },
  base: { zh: '氢氧化钠', en: 'Sodium hydroxide' },
  salt: { zh: '食盐水', en: 'Salt water' },
  water: { zh: '清水', en: 'Water' },
}
