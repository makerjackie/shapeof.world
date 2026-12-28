import * as T from 'three'
import type { Hours } from './day'

/** One clock behind every window, lamp and shutter. Uniforms, so that nothing is rebuilt as the day goes by. */
export const clockwork = {
  hour: { value: 6 }, dark: { value: 0 }, seconds: { value: 0 },
  /** Haze over the streets outside the wall. The compound itself stays clear. */
  haze: { value: 0 },
  /** 1 with mains power, 0 in a cut. The town outside keeps its own supply. */
  power: { value: 1 },
  /** Height the water reaches in the tower, and how much the picture is about water. */
  water: { value: 0 }, wet: { value: 0 },
}

/** Glass that is dark and sky-coloured by day and warm when somebody is in. */
export function windowGlass(watery = false) {
  const m = new T.MeshStandardMaterial({ color: 0xffffff, roughness: .13, metalness: .46 })
  m.userData.live = true
  m.userData.noBatch = true
  m.customProgramCacheKey = () => 'nh-window-' + watery
  m.onBeforeCompile = shader => {
    shader.uniforms.uHour = clockwork.hour
    shader.uniforms.uDark = clockwork.dark
    shader.uniforms.uSeconds = clockwork.seconds
    shader.uniforms.uPower = clockwork.power
    shader.uniforms.uWater = clockwork.water
    shader.uniforms.uWet = clockwork.wet
    shader.vertexShader = `attribute vec4 hours;
attribute vec2 cloth;
uniform float uHour, uPower;
varying float vLit, vHeight;
varying vec2 vPane, vCloth;
` + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
  float late = uHour < 4. ? uHour + 24. : uHour;
  float evening = smoothstep(hours.x, hours.x + .006, late) * (1. - smoothstep(hours.y, hours.y + .006, late));
  float morning = smoothstep(hours.z, hours.z + .006, uHour) * (1. - smoothstep(hours.w, hours.w + .006, uHour));
  vLit = max(evening, morning) * uPower;
  vPane = uv; vCloth = cloth;`).replace('#include <project_vertex>', `#include <project_vertex>
  vec4 stands = vec4(transformed, 1.);
  #ifdef USE_INSTANCING
    stands = instanceMatrix * stands;
  #endif
  vHeight = (modelMatrix * stands).y;`)
    shader.fragmentShader = `uniform float uDark, uSeconds, uWater, uWet;
varying float vLit, vHeight;
varying vec2 vPane, vCloth;
` + shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
  float drawn = .5 - vCloth.x * .44;
  float curtain = vCloth.x > 0. ? smoothstep(drawn - .02, drawn + .02, abs(vPane.x - .5)) : 0.;
  vec3 fabric = mix(vec3(.62, .55, .45), vec3(.40, .47, .49), step(.55, vCloth.y));
  float folds = .84 + .16 * sin(vPane.x * 74. + vCloth.y * 20.);
  diffuseColor.rgb = mix(diffuseColor.rgb, fabric * folds, curtain * .86);`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
  metalnessFactor *= 1. - curtain;
  roughnessFactor = mix(roughnessFactor, .8, curtain);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
  vec3 bulb = mix(vec3(1., .56, .22), vec3(1., .78, .52), vCloth.y * vCloth.y);
  float screen = step(.93, fract(vCloth.y * 7.7));
  bulb = mix(bulb, vec3(.44, .66, 1.) * (.82 + .18 * sin(uSeconds * 5.3 + vCloth.y * 40.) * sin(uSeconds * 2.1)), screen);
  float room = .5 + .62 * smoothstep(.05, .96, vPane.y);
  totalEmissiveRadiance += bulb * vLit * mix(room, .56 * folds, curtain) * mix(.62, 1.42, uDark);
  ${watery ? `float full = uWet * (1. - smoothstep(uWater - .5, uWater + .5, vHeight));
  float ripple = .82 + .18 * sin(vHeight * 5.2 - uSeconds * 3.1 + vPane.x * 6.);
  totalEmissiveRadiance = mix(totalEmissiveRadiance, vec3(.03, .33, .80) * ripple * mix(1.05, .8, uDark), full * .94);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.02, .09, .16), full * .9);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.44, .43, .41), uWet * (1. - full) * .62);
  totalEmissiveRadiance *= mix(1., .25, uWet * (1. - full));` : ''}`)
  }
  return m
}

/** Flat panes for the neighbours: four corners, a tint, a household and its curtains. */
export class Panes {
  private pos: number[] = []; private tint: number[] = []; private uv: number[] = []
  private hours: number[] = []; private cloth: number[] = []; private index: number[] = []
  private c = new T.Color()
  add(corners: [number, number, number][], color: number, hours: Hours, cloth: number, hue: number) {
    const i = this.pos.length / 3
    this.c.setHex(color)
    corners.forEach((p, k) => {
      this.pos.push(...p); this.tint.push(this.c.r, this.c.g, this.c.b)
      this.uv.push(k === 1 || k === 2 ? 1 : 0, k > 1 ? 1 : 0)
      this.hours.push(...hours); this.cloth.push(cloth, hue)
    })
    this.index.push(i, i + 1, i + 2, i, i + 2, i + 3)
  }
  build(parent: T.Object3D, material: T.MeshStandardMaterial) {
    const g = new T.BufferGeometry()
    const set = (name: string, data: number[], size: number) => g.setAttribute(name, new T.Float32BufferAttribute(data, size))
    set('position', this.pos, 3); set('color', this.tint, 3); set('uv', this.uv, 2); set('hours', this.hours, 4); set('cloth', this.cloth, 2)
    g.setIndex(this.index)
    g.computeVertexNormals()
    material.vertexColors = true
    const m = new T.Mesh(g, material)
    m.receiveShadow = true
    m.userData.baked = true
    parent.add(m)
    return m
  }
}

/** The same glass as thin slabs, one draw call for the whole tower. */
export class Slabs {
  private at: number[] = []; private tint: number[] = []; private hours: number[] = []; private cloth: number[] = []
  private c = new T.Color()
  add(x: number, y: number, z: number, w: number, h: number, d: number, color: number, hours: Hours, cloth: number, hue: number) {
    this.at.push(x, y, z, w, h, d)
    this.c.setHex(color)
    this.tint.push(this.c.r, this.c.g, this.c.b); this.hours.push(...hours); this.cloth.push(cloth, hue)
  }
  build(parent: T.Object3D, material: T.Material) {
    const n = this.at.length / 6, g = new T.BoxGeometry()
    g.setAttribute('hours', new T.InstancedBufferAttribute(new Float32Array(this.hours), 4))
    g.setAttribute('cloth', new T.InstancedBufferAttribute(new Float32Array(this.cloth), 2))
    const m = new T.InstancedMesh(g, material, n)
    m.instanceColor = new T.InstancedBufferAttribute(new Float32Array(this.tint), 3)
    const local = new T.Matrix4()
    for (let i = 0, k = 0; i < n; i++, k += 6) {
      local.makeScale(this.at[k + 3], this.at[k + 4], this.at[k + 5]).setPosition(this.at[k], this.at[k + 1], this.at[k + 2])
      m.setMatrixAt(i, local)
    }
    m.receiveShadow = true
    m.userData.baked = true
    m.computeBoundingSphere()
    parent.add(m)
    return m
  }
}
