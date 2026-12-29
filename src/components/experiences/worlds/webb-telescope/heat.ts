import * as T from 'three'
import { ease, SHIELD, SIDES, type Flight } from './model'
import { fabric, filmPoint, foldRow, pallet } from './sunshield'
import type { Ctx } from './starlight'
import type { Section } from './story'

/** Parallel sunlight in a section through the deployed mid-booms.
 * Every ray ends on the day-10 hot face. Depth testing lets the bus and
 * the pallet beams interrupt it. The cue is invisible in other views. */
export function sunlight(direction: T.Vector3) {
  const material = new T.ShaderMaterial({
    uniforms: { sun: { value: direction }, strength: { value: 0 } },
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    blending: T.AdditiveBlending,
    vertexShader: `
      varying vec2 ray;
      uniform vec3 sun;
      void main() {
        ray = vec2(position.x,.5-position.y);
        vec3 p = vec3(ray.x,.139,0.) + ray.y*sun*12.;
        gl_Position = projectionMatrix * viewMatrix * vec4(p,1.);
      }
    `,
    fragmentShader: `
      varying vec2 ray;
      uniform float strength;
      void main() {
        float x = ray.x, t = ray.y;
        float edge = (1.-smoothstep(4.48,7.08,abs(x))) * (1.-smoothstep(.13,.74,t));
        float shaft = pow(.5+.5*cos(2.21*x+.67*sin(x*1.54)),2.);
        float narrow = pow(.5+.5*cos(x*4.79+.95*sin(1.13*x)),18.);
        float body = .128+.084*shaft+.11*narrow;
        float contact = exp(-t*19.)*(.321+.19*shaft);
        float source = exp(-.13*x*x - 5.*(t-.52)*(t-.52));
        vec3 beam = vec3(1.,.72,.421)*(body+source*.24) + vec3(1.,.89,.68)*contact;
        gl_FragColor = vec4(beam,strength*edge);
      }
    `,
  })
  const rays = new T.Mesh(new T.PlaneGeometry(SHIELD.width, 1), material)
  rays.name = 'Sunlight stopped by the first sheet'
  rays.frustumCulled = false
  rays.renderOrder = 10
  rays.visible = false
  return rays
}

/** The IR indication starts at the projected gap. A soft falloff widens
 * away from the rim. The tint does not encode a measured heat flux. */
export function thermalEdges(c: Ctx, w: number, h: number, camera: T.Camera, f: Flight, section: Section) {
  const { lift, tight, isolated } = section
  if (!isolated) return
  const p = new T.Vector3()
  c.globalCompositeOperation = 'lighter'
  const strength = c.globalAlpha * isolated
  for (const side of SIDES) {
    const edges = lift.map((shift, layer) => {
      const m = fabric(side, pallet(1, f), layer, f)
      const [x, y, z] = filmPoint(foldRow(m, 0), 1)
      p.set(x, y + shift, z).project(camera)
      return { x: w * (1 + p.x) * 0.5, y: h * (1 - p.y) * 0.5 }
    })
    const scale = Math.min(w * 0.181, h * 0.261)
    for (let i = 0; i < 4; i++) {
      const open = ease(0.012, 1, tight[i])
      if (!open) continue
      const a = edges[i], b = edges[i + 1]
      const gap = Math.abs(a.y - b.y)
      const reach = scale * (1.07 - i * 0.086) * (0.39 + 0.61 * open)
      c.save()
      c.globalAlpha = strength * open * 0.76 ** i
      c.translate((a.x + b.x) / 2, (a.y + b.y) / 2)
      c.scale(side, 1)
      c.rotate(0.051 * side + 0.072 - 0.029 * i)
      // Start the return well inside the opening, then broaden as the
      // sheet stops confining it. No point source at the corner.
      for (let j = 0; j < 3; j++) {
        c.save()
        c.translate(reach * (0.31 * j - 0.465), 0)
        c.scale(reach * (1.1 - 0.1*j), gap * (0.56 + 0.53 * j))
        const g = c.createRadialGradient(0, 0, 0, 0, 0, 1)
        const opacity = 0.263 * 0.563 ** j
        g.addColorStop(0, 'rgba(255,168,88,' + opacity + ')')
        g.addColorStop(0.46, 'rgba(255,134,58,' + opacity * 0.73 + ')')
        g.addColorStop(0.78, 'rgba(248,96,50,' + opacity * 0.14 + ')')
        g.addColorStop(1, 'rgba(241,87,58,0)')
        c.fillStyle = g
        c.fillRect(-1, -1, 2, 2)
        c.restore()
      }
      c.restore()
    }
  }
}
