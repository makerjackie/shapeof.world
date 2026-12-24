import type { Air } from './press'

/** Colours are added: real proteins are smaller than light and have none. */
export const airs = {
  /** The watery inside of the cell. */
  cell: { top: '#a9ddd0', middle: '#69b7b6', bottom: '#1f6a7c', lit: '#e9f6d8', from: 62, reach: 105, ink: '#4b4a7a', shade: '#5b6fa8' },
  nucleus: { top: '#f3c48c', middle: '#d98a63', bottom: '#7d3f4c', lit: '#ffe9bd', from: 60, reach: 120, ink: '#5a3a5e', shade: '#8a5f86' },
} satisfies Record<string, Air>

export const dyes = {
  road: ['#fff2d2', '#e6e6bd'], head: ['#ea3f2a', '#ff8a3c'], neck: ['#c9342b', '#f0603c'], grip: '#b72e4c',
  skin: '#f3b13f', skinPale: '#ffdf8c',
  pump: ['#c8568a', '#f0b8c4', '#8a4c93', '#e7d3a8'], gate: ['#3b8fa3'], rab: ['#5a9e54', '#a9c969'], syt: ['#e98a72'],
  atp: '#ffe14a',
  /** The letters of the message and of DNA; U and T share one. */
  letters: { A: '#f8c33c', U: '#ee5b49', T: '#ee5b49', G: '#27a58c', C: '#3f86dd' },
} as const

/** The crowd: two or three tones for each kind. */
export const crowds: Record<string, { tones: string[]; share: number }> = {
  gapdh: { tones: ['#5c8fc7', '#7aa8d6'], share: 9 }, enolase: { tones: ['#7f79bd', '#9f97d0'], share: 10 }, aldolase: { tones: ['#3f9a94', '#62b5a6'], share: 8 }, ldh: { tones: ['#6aa5a0', '#90c0ae'], share: 7 },
  pyruvate: { tones: ['#4f77b5', '#6f95ca'], share: 7 }, tag: { tones: ['#a9b56b', '#c3ca86'], share: 8 }, ferritin: { tones: ['#8c6aa8', '#a88bc2'], share: 2 }, proteasome: { tones: ['#7d5b9e', '#b586b5', '#5f73b3', '#9aa7d4'], share: 2 },
  tric: { tones: ['#3d7f9e', '#5da0b4'], share: 1.6 }, hsp90: { tones: ['#c08aa6', '#d3a6b8'], share: 6 }, hsp70: { tones: ['#7fb58c', '#9ccaa0'], share: 9 },
}
