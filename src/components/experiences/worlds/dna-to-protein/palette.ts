import type { Air } from './press'

/** Colours are added: molecules are smaller than light and have none. Red is kept for the chain and for what it becomes, gold for the one letter and what it changes. */
export const airs = {
  /** Inside the nucleus. */
  nucleus: { top: '#f4e3c6', middle: '#b9a9c9', bottom: '#4b3f7a', lit: '#fff6df', from: 34, reach: 78, ink: '#3c3566', shade: '#6f6aa6' },
  /** The gene laid beside the blood: the same warm light on both. */
  beside: { top: '#ffe9c4', middle: '#f2c3a0', bottom: '#97483f', lit: '#fff8e0', from: 30, reach: 60, ink: '#4a2745', shade: '#85587e' },
  gate: { top: '#f3d9bd', middle: '#cc9fa8', bottom: '#593a6a', lit: '#fff2da', from: 90, reach: 150, ink: '#43305c', shade: '#7a5f98' },
  /** In a young red cell, where the chains are made. */
  cell: { top: '#fbe3c4', middle: '#eeb196', bottom: '#8f3f4d', lit: '#fff4d8', from: 46, reach: 80, ink: '#4a2c4c', shade: '#80598c' },
  /** Packed with haemoglobin. */
  packed: { top: '#f3a284', middle: '#d4604f', bottom: '#6d1c2c', lit: '#ffdcb0', from: 60, reach: 34, ink: '#4a1a30', shade: '#8a3e5c' },
  /** Blood. Whatever the eye looks at counts as 60 away. */
  blood: { top: '#ffe9bb', middle: '#f3bd7d', bottom: '#a34a3f', lit: '#fffae0', from: 72, reach: 90, ink: '#53202e', shade: '#93485a' },
} satisfies Record<string, Air>

export const dyes = {
  /** The four letters; U stands in for T in RNA and shares its colour. */
  letters: { A: '#f7c23a', T: '#ec5a48', U: '#ec5a48', G: '#2aa58d', C: '#3f86dd' },
  /** Backbones: DNA, RNA. */
  spine: ['#3d4f93', '#a23a7a'],
  large: ['#6f8fd6', '#3f5fb0', '#94b2ea', '#5573c4', '#2f4a92'], small: ['#58b5a4', '#2d8a84', '#8fd0b8', '#43a08f', '#1f6d70'],
  trna: '#f6e7bd', carrier: '#8c5fb0', pusher: '#6b4a9c',
  chain: ['#e23b2a', '#f2603f', '#c92f2c', '#ff7f55'], gold: '#ffd23f',
  alpha: '#d8493c', beta: '#ef7a54', haem: '#7a1220',
  writer: ['#5b9a6a', '#8cb56e', '#b3c883', '#6fa587', '#417d6c'], reel: ['#6c7cc0', '#d9a2a8', '#eac3b4'],
  pore: ['#d9896e', '#7f9bc9', '#e8c37d', '#b56a94', '#9a86bd'], wall: '#f0cf9f',
} as const
