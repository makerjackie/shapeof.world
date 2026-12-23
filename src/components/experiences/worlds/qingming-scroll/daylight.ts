import * as T from 'three'
import type { Look } from './paint'

/** One day in keyframes. Silk and ink stay related at every hour, so noon and midnight still look like the same painting. */
type Hour = { h: number; silk: string; high: string; ink: string; water: string; sun: string; power: number; sky: string; ground: string; fill: number; night: number; mist: number; far: number; up: number; east: number }
const DAY: Hour[] = [
  { h: 5, silk: '#8d93a0', high: '#5f7187', ink: '#1d1b1f', water: '#4f6168', sun: '#e9b9a0', power: 1, sky: '#a9b8cc', ground: '#5d5a58', fill: 1.7, night: 0.6, mist: 1.2, far: 150, up: 0.06, east: 1 },
  { h: 6.3, silk: '#ecd0b0', high: '#a3b9c6', ink: '#2b2018', water: '#68827f', sun: '#ffbe85', power: 4.2, sky: '#cfd8e0', ground: '#8c7860', fill: 1.4, night: 0.08, mist: 1.05, far: 165, up: 0.24, east: 0.9 },
  { h: 8.2, silk: '#e9dfc3', high: '#a9c4c8', ink: '#2a2018', water: '#577f78', sun: '#ffe9c8', power: 4.1, sky: '#d6e2ea', ground: '#958768', fill: 1.55, night: 0, mist: 0.8, far: 205, up: 0.46, east: 0.78 },
  { h: 12.5, silk: '#ece5cc', high: '#9cc0cc', ink: '#292019', water: '#56837e', sun: '#fff3dc', power: 4.3, sky: '#e2eaee', ground: '#a4946f', fill: 1.75, night: 0, mist: 0.75, far: 215, up: 0.86, east: -0.05 },
  { h: 16.6, silk: '#e8c793', high: '#b4c3c4', ink: '#2c2018', water: '#6f8272', sun: '#ffcf8c', power: 4.2, sky: '#ecd8b4', ground: '#97774c', fill: 1.5, night: 0, mist: 0.9, far: 190, up: 0.36, east: -0.86 },
  { h: 18.4, silk: '#efb98c', high: '#6d7ba0', ink: '#2a1a18', water: '#5c6277', sun: '#ff9a52', power: 4.4, sky: '#b7a9bd', ground: '#7a5a4c', fill: 1.35, night: 0.4, mist: 0.75, far: 185, up: 0.17, east: -0.9 },
  { h: 19.6, silk: '#6d6c92', high: '#39456c', ink: '#100f18', water: '#36435a', sun: '#b9b0dc', power: 1.2, sky: '#8b90bc', ground: '#4c4454', fill: 1.55, night: 0.95, mist: 0.75, far: 185, up: 0.3, east: 0.55 },
  { h: 21.5, silk: '#3b4c6c', high: '#1b2847', ink: '#090b13', water: '#1f3045', sun: '#b4c9f2', power: 1.5, sky: '#6d86b8', ground: '#393a4a', fill: 1.5, night: 1, mist: 0.7, far: 190, up: 0.55, east: 0.45 },
  { h: 23.5, silk: '#2f3d5b', high: '#141f39', ink: '#080a11', water: '#1a283c', sun: '#b4c9f2', power: 1.4, sky: '#5f78aa', ground: '#30313f', fill: 1.4, night: 1, mist: 0.7, far: 185, up: 0.72, east: 0.15 },
]
const A = new T.Color(), B = new T.Color()
export function daylight(hour: number, look: Look, sun: T.DirectionalLight, sky: T.HemisphereLight): void {
  const h = Math.min(DAY[DAY.length - 1]!.h, Math.max(DAY[0]!.h, hour)); let i = 0; while (i < DAY.length - 2 && DAY[i + 1]!.h < h) i++
  const a = DAY[i]!, b = DAY[i + 1]!, t = T.MathUtils.smoothstep(h, a.h, b.h), mix = (k: 'power' | 'fill' | 'night' | 'mist' | 'far' | 'up' | 'east') => a[k] + (b[k] - a[k]) * t, tone = (k: 'silk' | 'high' | 'ink' | 'water' | 'sun' | 'sky' | 'ground', to: T.Color) => to.copy(A.set(a[k])).lerp(B.set(b[k]), t)
  tone('silk', look.uSilk.value); tone('high', look.uHigh.value); tone('ink', look.uInk.value); tone('water', look.uWaterColor.value); tone('sun', look.uSunColor.value)
  look.uNight.value = mix('night'); look.uMist.value = mix('mist'); look.uFar.value = mix('far')
  const e = mix('east'), up = mix('up'); look.uSun.value.set(e, up, 0.42 * (1 - Math.abs(e) * 0.45)).normalize()
  sun.color.copy(look.uSunColor.value); sun.intensity = mix('power'); tone('sky', sky.color); tone('ground', sky.groundColor); sky.intensity = mix('fill')
}
