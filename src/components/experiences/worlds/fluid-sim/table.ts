/**
 * Draws the breakfast table. The room, the wood and the china are pictures rendered once in Blender
 * (art/table.blend.py): one with coffee and honey in the cups and one with both cups full of milk, in the
 * same light. The live milk decides, pixel by pixel, how much of the second shows through the first,
 * so it lies in the same sun and the same shadows as everything else.
 */
import spoonUrl from './art/spoon.webp?url'
import tallMilkUrl from './art/tall-milk.webp?url'
import tallUrl from './art/tall.webp?url'
import wideMilkUrl from './art/wide-milk.webp?url'
import wideUrl from './art/wide.webp?url'

import { LAYOUTS, type Spot, type View } from './cup-model'
import { FIELD, type fillCup, type Kit } from './fluid'

/** A spoon: where its bowl is, 1 = in the drink and 0 = on the table, and how far it leans round. */
export type Spoon = Spot & { dip: number; turn: number }

const PICTURES = { wide: [wideUrl, wideMilkUrl], tall: [tallUrl, tallMilkUrl] } as const

const tableShader = `
  precision highp float;
  precision highp sampler2D;
  varying vec2 vUv;
  uniform vec4 view;
  uniform vec4 box;
  uniform sampler2D uTable;
  uniform sampler2D uMilk;
  uniform sampler2D uSpoon;
  uniform sampler2D uDye0;
  uniform sampler2D uDye1;
  uniform sampler2D uFlow0;
  uniform sampler2D uFlow1;
  uniform vec2 cup0;
  uniform vec2 cup1;
  uniform vec4 spoon0;
  uniform vec4 spoon1;

  // The handle points this way in the picture; the sun stands at SUN, so shadows fall the other way.
  const vec2 HANDLE = vec2(0.3746, 0.9272);
  const vec2 SUN = vec2(1.334, 0.770);

  vec3 drink(vec3 base, vec2 P, vec2 q, float d, sampler2D dyes, sampler2D flows, vec3 thin) {
    vec2 at = 0.5 + q * ${FIELD.toFixed(2)};
    // The window's reflection shivers where the surface moves.
    vec2 flow = texture2D(flows, at).xy;
    vec2 wave = clamp(flow * 0.00028, -0.05, 0.05) * (1.0 - smoothstep(0.72, 0.95, d));
    base = texture2D(uTable, (P + wave - box.xy) / box.zw).rgb;
    vec3 milk = 1.0 - exp(-texture2D(dyes, at).rgb * 2.3);
    float amount = clamp(max(milk.r, max(milk.g, milk.b)), 0.0, 1.0) * (1.0 - smoothstep(0.985, 1.012, d));
    vec3 lit = texture2D(uMilk, (P - box.xy) / box.zw).rgb;
    return mix(base, lit * mix(thin, vec3(1.0, 0.985, 0.955), smoothstep(0.1, 0.95, amount)), amount);
  }

  vec4 silver(vec2 p) {
    vec2 uv = (p - vec2(-1.7, -0.6)) / vec2(3.0, 3.2);
    if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) return vec4(0.0);
    return texture2D(uSpoon, uv);
  }
  float outline(vec2 p) {
    vec2 uv = (p - vec2(-1.7, -0.6)) / vec2(3.0, 3.2);
    if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) return 0.0;
    return texture2D(uSpoon, uv, 3.0).a;
  }

  vec3 spoonOver(vec3 col, vec2 P, vec4 s, vec2 cup) {
    float dip = s.z, size = mix(0.92, 1.0, dip);
    float c = cos(s.w), n = sin(s.w);
    vec2 p = P - s.xy;
    p = vec2(c * p.x + n * p.y, -n * p.x + c * p.y) / size;
    // Flat on the table the shadow hugs the spoon; held up it runs away from it.
    float slope = mix(0.03, 0.554, dip), low = mix(0.05, 0.1, dip) + 1.6 * dip * (1.0 - dip);
    vec2 sun = vec2(c * SUN.x + n * SUN.y, -n * SUN.x + c * SUN.y);
    float along = dot(sun, HANDLE);
    float s1 = (dot(p, HANDLE) + low * along) / (1.0 - slope * along);
    float shade = outline(p + (low + s1 * slope) * sun);
    float bright = dot(col, vec3(0.3, 0.6, 0.1));
    col *= mix(vec3(1.0), vec3(0.5, 0.46, 0.46), shade * smoothstep(0.1, 0.42, bright));
    vec4 metal = silver(p);
    // The tip is under the surface.
    float dry = smoothstep(0.02, 0.36, dot(p, HANDLE));
    metal *= mix(1.0, mix(0.3, 1.0, dry), dip);
    return col * (1.0 - metal.a) + metal.rgb;
  }

  void main () {
    vec2 P = view.xy + vUv * view.zw;
    vec3 col = texture2D(uTable, (P - box.xy) / box.zw).rgb;
    vec2 a = P - cup0, b = P - cup1;
    float da = length(a), db = length(b);
    if (da < 1.02) col = drink(col, P, a, da, uDye0, uFlow0, vec3(0.86, 0.60, 0.36));
    if (db < 1.02) col = drink(col, P, b, db, uDye1, uFlow1, vec3(1.0, 0.84, 0.56));
    col = spoonOver(col, P, spoon1, cup1);
    col = spoonOver(col, P, spoon0, cup0);
    gl_FragColor = vec4(col, 1.0);
  }
`

const picture = (url: string) => new Promise<HTMLImageElement>((resolve, reject) => {
  const image = new Image()
  image.decoding = 'async'
  image.onload = () => resolve(image)
  image.onerror = () => reject(new Error(url))
  image.src = url
})

export function layTable(kit: Kit) {
  const { gl } = kit
  const program = kit.make(tableShader)
  if (!program) return null
  const modern = 'texStorage2D' in gl

  async function load(url: string) {
    const image = await picture(url)
    const texture = gl.createTexture()!
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, texture)
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true)
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image)
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false)
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
    // Older browsers cannot shrink pictures of this shape smoothly; they get them as they are.
    if (modern) gl.generateMipmap(gl.TEXTURE_2D)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, modern ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    return texture
  }

  const spoon = load(spoonUrl)
  const sets: Partial<Record<View['layout'], { table: WebGLTexture; milk: WebGLTexture; spoon: WebGLTexture }>> = {}
  const asked = new Set<View['layout']>()

  return {
    /** Fetches the pictures for this shape of page; the other set is only fetched if the page is turned. */
    async fetch(layout: View['layout']) {
      if (asked.has(layout)) return
      asked.add(layout)
      const [table, milk, silver] = await Promise.all([load(PICTURES[layout][0]), load(PICTURES[layout][1]), spoon])
      sets[layout] = { table, milk, spoon: silver }
    },
    ready: (layout: View['layout']) => !!sets[layout],

    draw(view: View, width: number, height: number, cups: readonly [ReturnType<typeof fillCup>, ReturnType<typeof fillCup>], spoons: readonly [Spoon, Spoon]) {
      const set = sets[view.layout]
      if (!set) return
      const { box, coffee, honey } = LAYOUTS[view.layout], u = program.uniforms
      gl.useProgram(program.program)
      const bind = (unit: number, texture: WebGLTexture) => {
        gl.activeTexture(gl.TEXTURE0 + unit)
        gl.bindTexture(gl.TEXTURE_2D, texture)
        return unit
      }
      gl.uniform1i(u.uTable, bind(0, set.table))
      gl.uniform1i(u.uMilk, bind(1, set.milk))
      gl.uniform1i(u.uSpoon, bind(2, set.spoon))
      gl.uniform1i(u.uDye0, cups[0].dye(3))
      gl.uniform1i(u.uDye1, cups[1].dye(4))
      gl.uniform1i(u.uFlow0, cups[0].flow(5))
      gl.uniform1i(u.uFlow1, cups[1].flow(6))
      gl.uniform4f(u.view, view.left, view.bottom, width / view.scale, height / view.scale)
      gl.uniform4f(u.box, box.x0, box.y0, box.x1 - box.x0, box.y1 - box.y0)
      gl.uniform2f(u.cup0, coffee.x, coffee.y)
      gl.uniform2f(u.cup1, honey.x, honey.y)
      gl.uniform4f(u.spoon0, spoons[0].x, spoons[0].y, spoons[0].dip, spoons[0].turn)
      gl.uniform4f(u.spoon1, spoons[1].x, spoons[1].y, spoons[1].dip, spoons[1].turn)
      kit.blit(null)
    },
  }
}
