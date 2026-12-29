/** From one feature on a die to the machine. The point under the hair stays put. */
import { Group, Mesh, PlaneGeometry, ShaderMaterial } from 'three'
import { field, firstField, overviewShot } from './machine'
import { mix, smooth, zoom } from './math'
import { sizes } from './model'
import { noise } from './noise'
import type { Size } from './places'
import type { Shot } from './rig'
import { centre, createStrand } from './strand'

export const travelSeconds = 1.6
export function openingShot(size: Size, progress: number): Shot {
  const end = overviewShot(size), upright = size.upright
  const k = smooth(0, 1, progress), tall = zoom(upright ? 3.05e-4 : 1.81e-4, end.tall, k)
  // Start square to the die, lower the eye to clear the mirrors, then take
  // in the whole beam. Keep the focal point on the wafer until it fits.
  const chip = smooth(Math.log(0.008), Math.log(0.24), Math.log(tall))
  const hall = smooth(Math.log(upright ? 0.68 : 0.38), Math.log(end.tall), Math.log(tall))
  const at = firstField.clone().lerp(end.at, hall)
  at.y += 0.000036 * (1 - smooth(0, 0.001, tall))
  return {
    at, tall, fov: mix(16, end.fov, chip),
    pitch: mix(mix(1.27, 0.38, chip), end.pitch, hall),
    yaw: mix(upright ? 1.27 : 0.35, end.yaw, chip),
    x: mix(upright ? 0.5 : 0.68, end.x, k), y: mix(upright ? 0.626 : 0.49, end.y, k),
  }
}

function surface() {
  const wafer = new PlaneGeometry(field.long * 0.984e6, field.wide * 0.979e6)
  wafer.rotateX(-Math.PI / 2)
  const paint = new ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { uTall: { value: 0 } },
    vertexShader: /* glsl */ `
      varying vec2 vPosition;
      void main() {
        vPosition = position.xz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: /* glsl */ `${noise}${centre}
      varying vec2 vPosition; uniform float uTall;
      vec3 field(vec2 p, float size, float gutter, float pixel, float seed) {
        vec2 st = p / size;
        st.x += hash(vec3(floor(st.y), seed, .1)) * 3.;
        vec2 id = floor(st);
        vec2 edge = abs(fract(st) - .5);
        float w = pixel / size;
        float visible = smoothstep(.5 - gutter - w, .5 - gutter, max(edge.x, edge.y));
        float tint = hash(vec3(id, seed));
        return mix(vec3(1.), (.72 + .55 * tint) * (1. - visible * .54)
          * mix(vec3(.87, .85, .91), vec3(.93, .86, .7), tint), 1. - smoothstep(.008, .12, w));
      }
      void main() {
        vec2 p = vPosition;
        float x = p.x, z = p.y, pixel = fwidth(x);
        float away = smoothstep(.0002, .0016, uTall);
        vec3 die = field(p + 1440., 2650., .009, pixel, 1.)
                 * field(p + 270., 385., .019, pixel, 2.) * field(p + 28., 57., .052, pixel, 3.);
        vec3 metal = mix(vec3(.021, .026, .031), vec3(.090, .10, .17), away);
        metal += vec3(.035, .035, .037) * exp(-pow(abs(x - 15. + z * .27) / 113., 2.)) * (1. - away);
        vec2 track = fract(p / vec2(780., 390.));
        float traces = step(.56, track.x) * step(.09, track.y) * step(track.y, .85);
        float stripes = smoothstep(.38, .5, abs(fract(p.y / 38.) - .5));
        die *= 1. + traces * (.32 - stripes * .52 * (1. - smoothstep(.4, 2., pixel)));
        metal *= mix(vec3(1.), die * 1.5, away);
        float dx = x - bow(z);
        float under = smoothstep(0., 54., abs(dx)), shade = smoothstep(12., 64., abs(dx - 24.));
        metal *= mix(.07, 1., under * (.26 + .74 * shade));
        // A 13 nm line is below one pixel. Filter its centreline and mark
        // the enlargement on screen. Keep the surrounding field unmarked.
        float width = max(${(sizes.line * 1e6).toFixed(3)}, pixel * .91);
        float line = 1. - smoothstep(width * .05, width * .98, abs(x - 47.));
        metal += vec3(.84, .38, .07) * line * (1. - smoothstep(.00038, .0014, uTall));
        gl_FragColor = vec4(metal, 1. - smoothstep(.003, .018, uTall));
      }`,
  })
  const mesh = new Mesh(wafer, paint)
  mesh.renderOrder = -1
  return mesh
}

export function createOpening(detail: number) {
  const group = new Group(), hair = createStrand(detail), die = surface()
  group.position.copy(firstField)
  group.position.y += 0.000004
  group.scale.setScalar(1e-6)
  group.add(die, hair)
  return {
    group,
    update(tall: number) {
      group.visible = tall < 0.018
      hair.visible = tall < 0.014
      hair.material.uniforms.uCoverage!.value = 1 - smooth(0.003, 0.014, tall)
      die.material.uniforms.uTall!.value = tall
    },
    dispose() {
      for (const mesh of [die, hair]) { mesh.geometry.dispose(); mesh.material.dispose() }
    },
  }
}
