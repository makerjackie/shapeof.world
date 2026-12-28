// The rosette and the room the varnish reflects. Everything is generated at start-up, so the world ships no
// image files; the wood is in ukulele-wood.ts.
import * as THREE from 'three'

const PI_2 = Math.PI / 2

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
    2048,
    128,
    (g, w, h) => {
      const band = (v0: number, v1: number, col: string) => {
        g.fillStyle = col
        g.fillRect(0, h * (1 - v1), w, h * (v1 - v0))
      }
      band(0, 1, '#1a0c06')
      band(0.1, 0.17, '#dcc495')
      band(0.83, 0.9, '#dcc495')
      // rope: slanted slips of pale and dark wood, the old way of dressing a ukulele
      const y0 = h * 0.26
      const y1 = h * 0.74
      const n = 48
      for (let i = 0; i <= n; i++) {
        const x = (i / n) * w
        const step = w / n
        const shade = g.createLinearGradient(0, y0, 0, y1)
        shade.addColorStop(0, i % 2 ? '#c79a5c' : '#4a2413')
        shade.addColorStop(1, i % 2 ? '#e3c48e' : '#34170b')
        g.fillStyle = shade
        g.beginPath()
        g.moveTo(x - step * 0.45, y1)
        g.lineTo(x + step * 0.45, y1)
        g.lineTo(x + step * 1.35, y0)
        g.lineTo(x + step * 0.45, y0)
        g.fill()
      }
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

