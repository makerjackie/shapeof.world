import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { PICK } from './motion'

/** Draw the foil bands, print blocks and scan marks once. No brands or medicine names. */
function printAtlas() {
  const stride = 512
  const pixels = new Uint8Array(stride * 512 * 4)
  const inks = [0x209798, 0x5689c6, 0xc97069, 0x7c80b3, 0x7daa61, 0xff701b]
  const pencilled = 0x3a5669
  inks.forEach((ink, i) => {
    const x0 = (i % 2) * 256, y0 = Math.floor(i / 2) * 128
    const active = i === 5
    const paper = active ? 0xffc245 : 0xf6f5ea
    const rect = (x: number, y: number, w: number, h: number, c: number) => {
      for (let j = y; j < y + h; j++) {
        let offset = 4 * ((y0 + j) * stride + x + x0)
        for (let k = 0; k < w; k++) {
          pixels[offset++] = c >> 16
          pixels[offset++] = (c >> 8) & 255
          pixels[offset++] = c & 255
          pixels[offset++] = 255
        }
      }
    }
    rect(0, 0, 256, 128, paper)
    rect(0, 0, 256, 16 + (i % 3) * 4, ink)
    rect(12, 25, 32, 103, ink)
    rect(20, 66, 16, 32, 0xfffdf8)
    rect(59, 90, 84 + (i % 3) * 9, 11, active ? 0x803315 : ink)
    rect(59, 79, 54 + 4 * i, 4, pencilled)
    for (let k = 0; k < 3; k++) rect(59, 37 + k * 10, 62 + ((k + i * 3) % 4) * 11, 3, pencilled)
    rect(169, 29, 77, 41, 0xfffef9)
    for (let x = 174; x < 240;) {
      const w = 1 + ((x * 37 + i * 3) % 4)
      rect(x, 34, w, 31, 0x253d51)
      x += w + 1 + x % 3
    }
    rect(204, 83, 39, 24, ink)
    rect(210, 92, 26, 4, 0xfffdf8)
    // Die-cut fold, scored edge and a subdued paper grain for the travelling close-up.
    rect(250, 3, 2, 122, active ? 0xd78732 : 0xc5ccc3)
    rect(248, 3, 1, 122, active ? 0xffda80 : 0xfffff8)
    rect(4, 123, 246, 2, active ? 0xffd06a : 0xfffffc)
    for (let j = 0; j < 128; j++) for (let k = 0; k < 256; k++) {
      const offset = 4 * ((y0 + j) * stride + x0 + k)
      const shade = ((j * 43 + k * 13 + j * k) % 7) - 3
      for (let c = offset; c < offset + 3; c++) pixels[c] = Math.min(255, Math.max(0, pixels[c] + shade))
    }
  })
  const map = new THREE.DataTexture(pixels, stride, stride)
  map.colorSpace = THREE.SRGBColorSpace
  map.magFilter = THREE.LinearFilter
  map.minFilter = THREE.LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.needsUpdate = true
  return map
}

function carton(style: number) {
  const box = style === 5
    ? new RoundedBoxGeometry(PICK.width, PICK.height, PICK.depth, 1, 0.0018)
    : new THREE.BoxGeometry()
  const { uv, normal } = box.attributes
  for (let k = 0; k < uv.count; k++) {
    const side = Math.abs(normal.getX(k)) > 0.9
    const top = style !== 5 && Math.abs(normal.getY(k)) > 0.9
    const u = (style % 2) * 256 + (side ? 163 : 3) + uv.getX(k) * (side ? 86 : 250)
    const v = Math.floor(style / 2) * 128 + (top ? 74 : 3) + uv.getY(k) * (top ? 49 : 122)
    uv.setXY(k, u / 512, v / 512)
  }
  return box
}

export const rowY = (j: number) => PICK.shelfY - PICK.height / 2 + (j - 8) * 0.18
export const columnX = (i: number) => PICK.onShelf + (i - 5) * 0.3

export function fillRacks(root: THREE.Group) {
  const material = new THREE.MeshStandardMaterial({ map: printAtlas(), roughness: 0.56 })
  const styles: THREE.Matrix4[][] = [[], [], [], [], []]
  const pos = new THREE.Vector3()
  const pitch = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), PICK.pitch)
  for (let j = 0; j < 11; j++) {
    for (let i = 0; i < 16; i++) {
      const id = (i + 3) * (j + 7) + i * i * 5 + 7 * j
      const selected = i === 5 && j === 8
      if (selected || id % 19 === 2 || id % 11 === 3) continue
      // Several rows intentionally have a gap or only one carton remaining.
      const style = (Math.floor(i / 2) + j + Math.floor(id / 17)) % styles.length
      const height = 0.074 + (id % 4) * 0.014
      const size = new THREE.Vector3(0.169 + ((id + j) % 4) * 0.018, height, PICK.depth)
      for (let n = 0; n < 1 + id % 3; n++) {
        const distance = n * 0.155
        pos.set(columnX(i), rowY(j) + height / 2 + distance * Math.tan(PICK.pitch), PICK.shelfZ - distance)
        styles[style].push(new THREE.Matrix4().compose(pos, pitch, size))
      }
    }
  }
  styles.forEach((transforms, i) => {
    const packs = new THREE.InstancedMesh(carton(i), material, transforms.length)
    packs.name = 'Stock ' + (i + 1)
    transforms.forEach((matrix, k) => packs.setMatrixAt(k, matrix))
    root.add(packs)
  })
  const parcel = new THREE.Mesh(carton(5), material)
  parcel.name = 'Selected carton'
  root.add(parcel)
  return parcel
}
