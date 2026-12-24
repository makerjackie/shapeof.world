/** The drawer of old phones: as many as it takes to get one gram of gold, and that gram beside them. */
import * as T from 'three'
import { lump, sunlit } from './bench'
import { ball, GRAM } from './numbers'
import type { Quarry } from './quarry'

const rand = (n: number) => { const s = Math.sin(n * 57.3 + 1.9) * 43758.5453; return s - Math.floor(s) }
const BACKS = ['#16181c', '#e8e6e0', '#24405e', '#7d1f2b', '#c9a48a', '#2f4d3f', '#9aa1ab', '#50426a', '#d9b84a', '#16181c', '#c8cdd4', '#16181c']
export const PILE = { across: 4, deep: 2, high: 20 } as const

function slab(w: number, h: number, r: number, thick: number, bevel: number) {
  const s = new T.Shape(), x = w / 2 - bevel, y = h / 2 - bevel; s.moveTo(-x + r, -y); s.lineTo(x - r, -y); s.quadraticCurveTo(x, -y, x, -y + r); s.lineTo(x, y - r); s.quadraticCurveTo(x, y, x - r, y); s.lineTo(-x + r, y); s.quadraticCurveTo(-x, y, -x, y - r); s.lineTo(-x, -y + r); s.quadraticCurveTo(-x, -y, -x + r, -y)
  const g = new T.ExtrudeGeometry(s, { depth: thick - 2 * bevel, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1, curveSegments: 4 }); g.rotateX(-Math.PI / 2); g.translate(0, bevel, 0); g.setAttribute('aOpen', new T.BufferAttribute(new Float32Array(g.getAttribute('position').count).fill(0.8), 1)); return g
}
export class OldPhones {
  readonly group = new T.Group()
  constructor(quarry: Quarry, env: T.Texture) {
    const n = GRAM.phones, look = (color: string, roughness: number, metalness: number) => sunlit(new T.MeshStandardMaterial({ color, roughness, metalness, envMap: env }), quarry)
    const body = new T.InstancedMesh(slab(7.1, 14.8, 1.0, 0.80, 0.09), [look('#ffffff', 0.24, 0), look('#a7a9ac', 0.3, 0.9)], n), bump = new T.InstancedMesh(slab(2.6, 2.6, 0.5, 0.16, 0.04), look('#15161a', 0.16, 0.2), n), M = new T.Matrix4(), q = new T.Quaternion(), up = new T.Vector3(0, 1, 0), one = new T.Vector3(1, 1, 1), c = new T.Color()
    for (let i = 0; i < n; i++) {
      const level = Math.floor(i / 8), k = i % 8, turn = (rand(i) - 0.5) * 0.14 + (rand(i * 3.3) < 0.12 ? (rand(i * 5) - 0.5) * 0.5 : 0), x = (k % 4 - 1.5) * 10.2 + (rand(i * 7) - 0.5) * 0.8 + (rand(k) - 0.5) * 2, z = (k < 4 ? -1 : 1) * 8.6 + (rand(i * 11) - 0.5) * 0.9
      q.setFromAxisAngle(up, turn + (rand(k * 31) - 0.5) * 0.3); const at = new T.Vector3(x, level * 0.96 + 0.05, z); body.setMatrixAt(i, M.compose(at, q, one)); body.setColorAt(i, c.set(BACKS[Math.floor(rand(i * 1.7) * BACKS.length)])); bump.setMatrixAt(i, M.compose(at.add(new T.Vector3(-1.8, 0.80, -5.6).applyQuaternion(q)), q, one))
    }
    const gold = new T.Mesh(lump(3), look('#ffbe3d', 0.17, 1)), r = ball(1, 19.3) / 2; gold.geometry.setAttribute('aOpen', new T.BufferAttribute(new Float32Array(gold.geometry.getAttribute('position').count).fill(1), 1)); gold.scale.setScalar(r); gold.position.set(-29, r * 0.9, 20); gold.name = 'gram'
    for (const m of [body, bump, gold]) { m.frustumCulled = false; this.group.add(m) } this.group.visible = false
  }
  dispose() { this.group.traverse(o => { const m = o as T.Mesh; if (m.isMesh) { m.geometry.dispose(); for (const k of [m.material].flat()) k.dispose() } }) }
}
