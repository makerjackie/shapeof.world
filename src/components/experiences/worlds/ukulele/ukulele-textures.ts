// The rosette and the room the varnish reflects. Everything is generated at start-up, so the world ships no
// image files; the wood is in ukulele-wood.ts.
import * as THREE from 'three'

const PI_2 = Math.PI / 2

function rng(seed: number): () => number {
  let a = seed | 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function canvasTexture(
  w: number,
  h: number,
  draw: (g: CanvasRenderingContext2D, w: number, h: number) => void,
  opts: { repeat?: boolean; srgb?: boolean } = {},
): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  draw(c.getContext('2d')!, w, h)
  const t = new THREE.CanvasTexture(c)
  if (opts.srgb !== false) t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  t.wrapS = t.wrapT = opts.repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping
  return t
}

// ---- rosette -----------------------------------------------------------------------------------
// A polar strip: u = angle, v = radius across the ring (inner edge at the bottom). Drawn at high
// resolution and wrapped onto a ring mesh around the soundhole so the mosaic stays crisp.
export function rosetteTexture(): THREE.CanvasTexture {
  return canvasTexture(
    4096,
    256,
    (g, w, h) => {
      const rr = rng(91)
      const band = (v0: number, v1: number, col: string) => {
        g.fillStyle = col
        g.fillRect(0, h * (1 - v1), w, h * (v1 - v0))
      }
      band(0, 1, '#241711')
      band(0.0, 0.22, '#130b06')
      band(0.22, 0.34, '#f0e4c8')
      band(0.34, 0.8, '#2a1b12')
      band(0.8, 0.9, '#f0e4c8')
      band(0.9, 1.0, '#130b06')
      // shell mosaic between the white lines: little rectangles in muted sea-shell tones
      const y0 = h * (1 - 0.8)
      const y1 = h * (1 - 0.34)
      const hues = [24, 190, 205, 34, 12, 165]
      for (let i = 0; i < 2400; i++) {
        const x = rr() * w
        const y = y0 + rr() * (y1 - y0)
        const hue = hues[Math.floor(rr() * hues.length)]
        g.fillStyle = `hsla(${hue},${22 + rr() * 26}%,${36 + rr() * 30}%,${0.55 + rr() * 0.4})`
        const ww = 6 + rr() * 12
        const hh = 6 + rr() * 9
        g.fillRect(x, y, ww, hh)
        if (x + ww > w) g.fillRect(x - w, y, ww, hh)
      }
      // fine pinstripes
      g.fillStyle = 'rgba(255,240,210,0.35)'
      g.fillRect(0, h * (1 - 0.34) - 2, w, 2)
      g.fillRect(0, h * (1 - 0.8), w, 2)
    },
    { repeat: true },
  )
}

// ---- the room ------------------------------------------------------------------------------------
// A dark room with one tall window beside the lamp, baked to a PMREM. The window is what shows up as the
// long highlight on the varnish; the narrow strips only give the frets and pegs an edge.
export type EnvSpec = {
  window: readonly [color: number, light: number]
  edge: readonly [color: number, light: number]
  bounce: readonly [color: number, light: number]
  bg: number
}

export function makeEnvironment(renderer: THREE.WebGLRenderer, e: EnvSpec): THREE.WebGLRenderTarget {
  const scene = new THREE.Scene()
  scene.background = new THREE.Color(e.bg)
  const box = (w: number, h: number, [color, light]: readonly [number, number], at: [number, number, number], turn = 0) => {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(light), side: THREE.DoubleSide, toneMapped: false }),
    )
    m.position.set(...at)
    m.lookAt(0, 0, 0)
    m.rotateZ(turn)
    scene.add(m)
  }
  box(0.62, 3.4, e.window, [1.75, 4.4, 0.75], 0.5)
  box(0.34, 3.4, e.window, [2.75, 4.0, 0.45], 0.5)
  box(1.0, 5.0, e.edge, [0.4, 1.7, -4.4], PI_2)
  box(1.0, 5.0, e.edge, [-4.2, 1.5, 0.6], PI_2)
  box(6.0, 2.0, e.bounce, [0, -2.4, 2.0])
  const pm = new THREE.PMREMGenerator(renderer)
  const rt = pm.fromScene(scene, 0.02)
  pm.dispose()
  scene.traverse((o) => {
    const mesh = o as THREE.Mesh
    mesh.geometry?.dispose()
    ;(mesh.material as THREE.Material | undefined)?.dispose()
  })
  return rt
}

