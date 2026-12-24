import type { Air } from './press'

/** Colours are added: real proteins are smaller than light and have none. */
export const airs = {
  /** The watery inside of the cell. */
  cell: { top: '#a9ddd0', middle: '#69b7b6', bottom: '#1f6a7c', lit: '#e9f6d8', from: 62, reach: 105, ink: '#4b4a7a', shade: '#5b6fa8' },
  nucleus: { top: '#f3c48c', middle: '#d98a63', bottom: '#7d3f4c', lit: '#ffe9bd', from: 60, reach: 120, ink: '#5a3a5e', shade: '#8a5f86' },
  /** One whole cell, seen from outside. */
  tissue: { top: '#a4dccf', middle: '#62b0b3', bottom: '#1c6379', lit: '#eaf7d8', from: 74, reach: 60, ink: '#46467a', shade: '#5b6fa8' },
  you: { top: '#9ad4cb', middle: '#4f9dac', bottom: '#1b566f', lit: '#e6f3d2', from: 120, reach: 150, ink: '#3f4272', shade: '#5b6fa8' },
} satisfies Record<string, Air>

export const dyes = {
  road: ['#fff2d2', '#e6e6bd'], head: ['#ea3f2a', '#ff8a3c'], neck: ['#c9342b', '#f0603c'], grip: '#b72e4c',
  skin: '#f3b13f', skinPale: '#ffdf8c',
  pump: ['#c8568a', '#f0b8c4', '#8a4c93', '#e7d3a8'], gate: ['#3b8fa3'], rab: ['#5a9e54', '#a9c969'], syt: ['#e98a72'],
  atp: '#ffe14a',
  /** The letters of the message and of DNA; U and T share one. */
  letters: { A: '#f8c33c', U: '#ee5b49', T: '#ee5b49', G: '#27a58c', C: '#3f86dd' },
  opener: ['#6f63b4', '#8f86cf', '#b06a9b', '#5f8fb8', '#4f7fa8', '#7a5a8f', '#a08ac0'], leader: ['#3f8f86', '#5aa79a', '#8cc0a2', '#6fae92'], lagger: ['#4c86b8', '#6b9fc8', '#93bfd6', '#78abc9'], writer: ['#5e8f5a', '#87ad66', '#a9c27a', '#6f9f7c', '#4f7f6a'], reel: ['#f0dcb4', '#a86a8e', '#c58aa4'],
  /** Backbones: the old strands, the new ones, and RNA. */
  spine: ['#38508f', '#ffd45e', '#e8472c'],
} as const

/** The crowd: two or three tones for each kind. */
export const crowds: Record<string, { tones: string[]; share: number }> = {
  gapdh: { tones: ['#5c8fc7', '#7aa8d6'], share: 9 }, enolase: { tones: ['#7f79bd', '#9f97d0'], share: 10 }, aldolase: { tones: ['#3f9a94', '#62b5a6'], share: 8 }, ldh: { tones: ['#6aa5a0', '#90c0ae'], share: 7 },
  pyruvate: { tones: ['#4f77b5', '#6f95ca'], share: 7 }, tag: { tones: ['#a9b56b', '#c3ca86'], share: 8 }, ferritin: { tones: ['#8c6aa8', '#a88bc2'], share: 2 }, proteasome: { tones: ['#7d5b9e', '#b586b5', '#5f73b3', '#9aa7d4'], share: 2 },
  reel: { tones: ['#f6e2ba', '#b0698c', '#d093a8'], share: 0 },
  tric: { tones: ['#3d7f9e', '#5da0b4'], share: 1.6 }, hsp90: { tones: ['#c08aa6', '#d3a6b8'], share: 6 }, hsp70: { tones: ['#7fb58c', '#9ccaa0'], share: 9 },
}
