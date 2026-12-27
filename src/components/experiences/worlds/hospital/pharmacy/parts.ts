import * as THREE from 'three'
import { Batch, type Point } from '../imaging/mesh'

export const ivory = 0xf1efe6
export const sea = 0x087976
export const slate = 0x324553
export const gasket = 0x182834
export const nickel = 0xa0b2b8
export const glow = 0x79ffe0
export const warm = 0xffb650

export function drum(b: Batch, center: Point, r: number, depth: number, tint: number, axis: 'x' | 'y' | 'z', sides = 12) {
  const g = new THREE.CylinderGeometry(r, r, depth, sides, 1)
  if (axis === 'x') g.rotateZ(Math.PI / 2)
  if (axis === 'z') g.rotateX(Math.PI / 2)
  b.add(g.translate(...center), tint)
}

export function powder(metalness = 0.09, roughness = 0.44) {
  return new THREE.MeshStandardMaterial({ vertexColors: true, metalness, roughness })
}

export function lit() {
  return new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false })
}

export function plus(b: Batch, x: number, y: number, z: number, size: number, tint: number) {
  b.box([x, y, z], [size, size * 0.32, 0.006], tint)
  b.box([x, y, z - 0.0005], [size * 0.32, size, 0.006], tint)
}
