/** Light and materials for the places built of solid parts. The lamps outside are amber, as they are in a real lithography bay. */
import { BackSide, BoxGeometry, Color, DoubleSide, Mesh, MeshBasicMaterial, MeshPhysicalMaterial, MeshStandardMaterial, PMREMGenerator, Scene, type Material, type WebGLRenderer } from 'three'
import type { Stuff } from './parts'

/** What shiny parts reflect: a dim room with long soft lamps. */
export function createSurroundings(gl: WebGLRenderer, warm = 1) {
  const room = new Scene(), cube = new BoxGeometry(1, 1, 1), made: MeshBasicMaterial[] = []
  const put = (color: string, power: number, [x, y, z]: readonly number[], [w, h, d]: readonly number[], inside = false) => { const paint = new MeshBasicMaterial({ color: new Color(color).multiplyScalar(power), side: inside ? BackSide : DoubleSide }); made.push(paint); const mesh = new Mesh(cube, paint); mesh.position.set(x!, y!, z!); mesh.scale.set(w!, h!, d!); room.add(mesh) }
  put(warm ? '#3c3126' : '#20242e', 0.55, [0, 0, 0], [30, 20, 30], true); put('#0f1016', 1, [0, -9.4, 0], [30, 0.4, 30])
  for (const x of [-9, -4.5, 0, 4.5, 9]) put(warm ? '#ffd9a0' : '#f2f4ff', 7, [x, 9.2, 1], [1.5, 0.1, 17])
  put('#dfe8ff', 5.5, [-12, 3.4, 11], [0.2, 8, 5]); put('#ffe9cc', 3.6, [13, 2, 9], [0.2, 9, 3.4]); put('#8a7dff', 2.2, [2, -1, -13], [13, 3, 0.2]); put('#ffffff', 3, [4, 6, 14], [7, 1.2, 0.2])
  const maker = new PMREMGenerator(gl), target = maker.fromScene(room, 0.035); maker.dispose(); cube.dispose(); for (const paint of made) paint.dispose()
  return target
}

export function createStuffs(): Record<Stuff, Material> {
  const plain = (color: string, metalness: number, roughness: number, more = {}) => new MeshStandardMaterial({ color, metalness, roughness, ...more })
  return {
    white: plain('#d9dee6', 0, 0.42), steel: plain('#aeb5c2', 1, 0.3), dark: plain('#2b303c', 0.75, 0.42), cast: plain('#7d8796', 0.35, 0.5), copper: plain('#cf8f58', 1, 0.28), black: plain('#101217', 0.1, 0.62),
    cut: plain('#e9ebf0', 0, 0.75, { emissive: '#5a5f6e', emissiveIntensity: 0.35 }),
    glass: new MeshPhysicalMaterial({ color: '#d08a34', metalness: 0, roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.08, emissive: '#7a3d08', emissiveIntensity: 0.28 }),
    coat: new MeshPhysicalMaterial({ color: '#c3c4ff', metalness: 1, roughness: 0.07, iridescence: 1, iridescenceIOR: 1.7, iridescenceThicknessRange: [260, 260] }),
    amber: new MeshPhysicalMaterial({ color: '#e8882a', roughness: 0.2, transparent: true, opacity: 0.42, depthWrite: false, side: DoubleSide }),
    screen: new MeshBasicMaterial({ color: new Color('#7fd6ff').multiplyScalar(1.5) }),
  }
}
