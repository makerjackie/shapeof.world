export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x))
export const mix = (a: number, b: number, k: number) => a + (b - a) * k
export const smooth = (a: number, b: number, x: number) => { const k = clamp((x - a) / (b - a)); return k * k * (3 - 2 * k) }
export const damp = (now: number, to: number, pace: number, delta: number) => mix(now, to, 1 - Math.exp(-pace * delta))
/** The same dice every time. */
export function dice(seed: number) { let s = seed >>> 0; const next = () => { s = s + 0x6d2b79f5 >>> 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 }; return Object.assign(next, { from: (a: number, b: number) => a + (b - a) * next(), bell: () => Math.sqrt(-2 * Math.log(next() + 1e-9)) * Math.cos(6.28318 * next()) }) }
