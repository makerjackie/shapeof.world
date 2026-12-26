import { clamp01 } from './mesh'

// Coordinates are display units in an original thorax phantom, not acquisition settings.
// Increasing y runs towards the head. +x is the patient's left and +z is anterior.
export const SLICE_COUNT = 96
export const LAYER_STEP = .036
export const sliceIndex = (layer: number) => Math.round(clamp01(layer) * (SLICE_COUNT - 1))
export const heightAt = (index: number) => (index - (SLICE_COUNT - 1) / 2) * LAYER_STEP
export const sliceY = (layer: number) => heightAt(sliceIndex(layer))

export function sliceRange(stack: number, layer: number): [number, number] {
  const extra = sliceIndex(stack)
  const first = Math.max(0, Math.min(SLICE_COUNT - extra - 1, sliceIndex(layer) - Math.floor(extra / 2)))
  return [first, first + extra]
}
