// Two looks for the same instrument. A theme is pure data: the 3D scene, the post grade and the tablature
// all read from the current one, and switching is instant at runtime.
import type { EnvSpec } from './ukulele-textures'

export type ThemeId = 'amber' | 'neon'

export type Theme = {
  id: ThemeId
  /** Chinese label; the interface translates it with `tx()`. */
  label: string
  bg: number
  env: EnvSpec
  /** Light from everywhere: sky, ground, strength. */
  hemi: readonly [sky: number, ground: number, intensity: number]
  /** The one lamp. */
  key: readonly [color: number, intensity: number]
  topTint: number
  woodTint: number
  table: number
  string: number
  /** Light of a sounding string, G C E A. */
  strings: ReadonlyArray<string>
  fret: number
  finger: number
  post: {
    shadow: readonly [number, number, number]
    sat: number
    high: readonly [number, number, number]
    ca: number
    bloom: number
    threshold: number
    vig: number
  }
  hud: {
    /** r,g,b triplets for canvas rgba() strings */
    accent: string
    ink: string
    dim: string
    paper: string
    note: string
    noteInk: string
    hotInk: string
    /** Canvas font for chord names; `{s}` is replaced by the pixel size. Only fonts the site already loads. */
    chordFont: string
    perString: boolean
  }
}

export const THEMES: Record<ThemeId, Theme> = {
  // late sun through one window
  amber: {
    id: 'amber',
    label: '琥珀',
    bg: 0x0b0704,
    env: { window: [0xffdcae, 9], edge: [0xffb878, 1.3], bounce: [0xc87a3c, 0.3], bg: 0x0a0603 },
    hemi: [0xffd9ae, 0x2a1408, 0.32],
    key: [0xffd3a0, 6.2],
    topTint: 0xffffff,
    woodTint: 0xffffff,
    table: 0xffffff,
    string: 0xf4e8d0,
    strings: ['#ffb861', '#ffb861', '#ffb861', '#ffb861'],
    fret: 0xffa04a,
    finger: 0xd9661a,
    post: { shadow: [0.012, 0.006, 0.002], sat: 1.06, high: [1, 0.995, 0.98], ca: 0, bloom: 0.26, threshold: 1.05, vig: 0.42 },
    hud: { accent: '240,160,80', ink: '243,207,166', dim: '201,171,134', paper: '16,10,7', note: '26,18,12', noteInk: '#f5e6cf', hotInk: '#1a0e06', chordFont: "italic 500 {s}px 'Cormorant Garamond', Georgia, serif", perString: false },
  },
  // a club stage at midnight: every string has its own colour
  neon: {
    id: 'neon',
    label: '霓虹',
    bg: 0x05040c,
    env: { window: [0x8fb4ff, 7], edge: [0xff3fb0, 3], bounce: [0x1fd6ff, 0.4], bg: 0x040312 },
    hemi: [0x9ab0ff, 0x1a0a2c, 0.5],
    key: [0xc0b8ff, 5.4],
    topTint: 0x8f86b8,
    woodTint: 0x8478a8,
    table: 0x5a5490,
    string: 0xe8f0ff,
    strings: ['#b6ff5a', '#ff4fd1', '#3ee6ff', '#ffd64a'],
    fret: 0x3ee6ff,
    finger: 0xff4fd1,
    post: { shadow: [0.006, 0.004, 0.03], sat: 1.15, high: [0.97, 0.99, 1.04], ca: 0.2, bloom: 0.5, threshold: 0.9, vig: 0.44 },
    hud: { accent: '62,230,255', ink: '226,236,255', dim: '150,160,210', paper: '10,8,28', note: '14,12,36', noteInk: '#e6eeff', hotInk: '#05040c', chordFont: "700 {s}px Manrope, system-ui, sans-serif", perString: true },
  },
}

export const hexRgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(',')
