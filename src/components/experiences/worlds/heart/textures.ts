import * as THREE from 'three'

export interface HeartTextureSet {
  myocardiumColor: THREE.CanvasTexture
  myocardiumBump: THREE.CanvasTexture
  myocardiumRoughness: THREE.CanvasTexture
  endocardiumColor: THREE.CanvasTexture
  glowSprite: THREE.CanvasTexture
  dispose: () => void
}

function makeCanvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')!
  return [canvas, ctx]
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/**
 * Rich, warm anatomical striated cardiac muscle PBR textures tuned for
 * dark-field medical studio rendering (readable crimson-rose fibers,
 * organic fascia marbling, fine micro-capillaries, controlled sheen).
 */
export function createHeartTextures(): HeartTextureSet {
  const size = 512
  const rng = mulberry32(202607)

  const [colC, col] = makeCanvas(size)
  const baseGrad = col.createLinearGradient(0, 0, size, size)
  baseGrad.addColorStop(0, '#c85258')
  baseGrad.addColorStop(0.5, '#b23e46')
  baseGrad.addColorStop(1, '#9b2f38')
  col.fillStyle = baseGrad
  col.fillRect(0, 0, size, size)

  // Helical myofiber striations
  for (let i = 0; i < 460; i++) {
    const y0 = rng() * size
    const amp = 6 + rng() * 14
    const freq = 0.008 + rng() * 0.012
    const phase = rng() * Math.PI * 2
    const bright = rng() > 0.45
    col.strokeStyle = bright
      ? `rgba(226, 134, 128, ${0.14 + rng() * 0.16})`
      : `rgba(98, 22, 28, ${0.18 + rng() * 0.16})`
    col.lineWidth = 1.0 + rng() * 2.8
    col.beginPath()
    for (let x = 0; x <= size; x += 16) {
      const y = y0 + Math.sin(x * freq + phase) * amp
      if (x === 0) col.moveTo(x, y)
      else col.lineTo(x, y)
    }
    col.stroke()
  }

  // Organic mottling & subtle warm subepicardial adipose tone
  for (let i = 0; i < 90; i++) {
    const x = rng() * size
    const y = rng() * size
    const r = 16 + rng() * 52
    const g = col.createRadialGradient(x, y, 2, x, y, r)
    if (rng() < 0.22) {
      g.addColorStop(0, 'rgba(218, 178, 118, 0.18)')
      g.addColorStop(1, 'rgba(218, 178, 118, 0)')
    } else {
      g.addColorStop(0, `rgba(${188 + Math.floor(rng() * 32)}, 68, 72, 0.14)`)
      g.addColorStop(1, 'rgba(140, 38, 44, 0)')
    }
    col.fillStyle = g
    col.beginPath()
    col.arc(x, y, r, 0, Math.PI * 2)
    col.fill()
  }

  // Fine branching epicardial micro-vessels
  for (let i = 0; i < 42; i++) {
    let x = rng() * size
    let y = rng() * size
    let angle = rng() * Math.PI * 2
    col.strokeStyle = rng() > 0.35 ? 'rgba(90, 18, 32, 0.32)' : 'rgba(232, 92, 92, 0.26)'
    col.lineWidth = 0.8 + rng() * 1.4
    col.beginPath()
    col.moveTo(x, y)
    for (let s = 0; s < 14; s++) {
      angle += (rng() - 0.5) * 0.55
      x += Math.cos(angle) * 14
      y += Math.sin(angle) * 14
      col.lineTo(x, y)
    }
    col.stroke()
  }

  const [bumpC, bump] = makeCanvas(size)
  bump.fillStyle = '#808080'
  bump.fillRect(0, 0, size, size)
  for (let i = 0; i < 650; i++) {
    const y0 = rng() * size
    const amp = 4 + rng() * 12
    const freq = 0.01 + rng() * 0.014
    const phase = rng() * Math.PI * 2
    const v = rng() > 0.5 ? 215 : 48
    bump.strokeStyle = `rgba(${v},${v},${v},${0.18 + rng() * 0.22})`
    bump.lineWidth = 1 + rng() * 2.2
    bump.beginPath()
    for (let x = 0; x <= size; x += 12) {
      const y = y0 + Math.sin(x * freq + phase) * amp
      if (x === 0) bump.moveTo(x, y)
      else bump.lineTo(x, y)
    }
    bump.stroke()
  }

  const [roughC, rough] = makeCanvas(size)
  rough.fillStyle = '#8c8c8c'
  rough.fillRect(0, 0, size, size)
  for (let i = 0; i < 160; i++) {
    const x = rng() * size
    const y = rng() * size
    const r = 10 + rng() * 44
    const lum = Math.floor(110 + rng() * 90)
    const g = rough.createRadialGradient(x, y, 1, x, y, r)
    g.addColorStop(0, `rgba(${lum},${lum},${lum},0.3)`)
    g.addColorStop(1, `rgba(${lum},${lum},${lum},0)`)
    rough.fillStyle = g
    rough.beginPath()
    rough.arc(x, y, r, 0, Math.PI * 2)
    rough.fill()
  }

  const [endoC, endo] = makeCanvas(256)
  endo.fillStyle = '#7e2834'
  endo.fillRect(0, 0, 256, 256)
  for (let i = 0; i < 240; i++) {
    const x0 = rng() * 256
    const y0 = rng() * 256
    endo.strokeStyle = rng() > 0.45 ? 'rgba(186, 76, 84, 0.36)' : 'rgba(66, 16, 24, 0.38)'
    endo.lineWidth = 1.6 + rng() * 3.5
    endo.beginPath()
    endo.moveTo(x0, y0)
    endo.quadraticCurveTo(x0 + (rng() - 0.5) * 60, y0 + (rng() - 0.5) * 60, x0 + (rng() - 0.5) * 90, y0 + (rng() - 0.5) * 90)
    endo.stroke()
  }

  const [glowC, glow] = makeCanvas(128)
  const rad = glow.createRadialGradient(64, 64, 2, 64, 64, 62)
  rad.addColorStop(0, 'rgba(255, 248, 210, 1)')
  rad.addColorStop(0.24, 'rgba(255, 209, 102, 0.85)')
  rad.addColorStop(0.58, 'rgba(255, 174, 66, 0.25)')
  rad.addColorStop(1, 'rgba(255, 174, 66, 0)')
  glow.fillStyle = rad
  glow.fillRect(0, 0, 128, 128)

  const configure = (canvas: HTMLCanvasElement, isColor: boolean, repeat = 2) => {
    const tex = new THREE.CanvasTexture(canvas)
    tex.wrapS = THREE.RepeatWrapping
    tex.wrapT = THREE.RepeatWrapping
    tex.repeat.set(repeat, repeat)
    if (isColor) tex.colorSpace = THREE.SRGBColorSpace
    tex.needsUpdate = true
    return tex
  }

  const myocardiumColor = configure(colC, true, 2)
  const myocardiumBump = configure(bumpC, false, 2)
  const myocardiumRoughness = configure(roughC, false, 2)
  const endocardiumColor = configure(endoC, true, 2)

  const glowSprite = new THREE.CanvasTexture(glowC)
  glowSprite.colorSpace = THREE.SRGBColorSpace
  glowSprite.needsUpdate = true

  return {
    myocardiumColor,
    myocardiumBump,
    myocardiumRoughness,
    endocardiumColor,
    glowSprite,
    dispose: () => {
      myocardiumColor.dispose()
      myocardiumBump.dispose()
      myocardiumRoughness.dispose()
      endocardiumColor.dispose()
      glowSprite.dispose()
    },
  }
}
