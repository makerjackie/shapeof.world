/** The cabin behind the windows: a room rendered once for every direction light comes from (tools/cabin.py), added up here with the light of the moment. */
import { isCompiled, makeProgram, useProgram, type Program } from './gl'
import { quadVS } from './backdrop-shaders'
import type { GasView } from './engine'
import { dot, type V3 } from './turns'
import shape from './assets/cabin.json'
import suns0 from './assets/cabin-data-0.webp?url&no-inline'
import suns1 from './assets/cabin-data-1.webp?url&no-inline'
import suns2 from './assets/cabin-data-2.webp?url&no-inline'
import tints from './assets/cabin-tint-mask.webp?url&no-inline'

/** Directions of the window: right, up, out. */
export type Window = { x: V3; y: V3; z: V3 }
/** `push`: 1 when the eye has just come in at the back of the room, 0 at the window. `sway`: the head drifts, in degrees. */
export type Inside = { window: Window; push: number; sway: readonly [number, number] }
/** Choices of taste: the room is lit up like the hull, only a little less, and its own lamps are turned down. */
export const ROOM = { key: 1, sky: 1, lamp: .05 }
/** The seven strips of light in tools/cabin.py stand 20 degrees apart. */
export const FAN = [70 * Math.PI / 180, .62] as const

const FS = `#version 300 es
precision highp float; in vec2 vP; out vec4 o;
uniform sampler2D uA, uB, uC, uD, uLight; uniform mat3 uCam; uniform vec2 uTan, uShift, uReach, uSway; uniform float uPush, uGain, uKeyGain, uSkyGain, uLamp; uniform float uScale[9];
vec3 squeeze(vec3 c){ return c/(1.+max(c.r,max(c.g,c.b))); }
float un(float v, int k){ return pow(max(v,0.),2.2)*uScale[k]; }
void main(){
  vec3 d=uCam*vec3((vP-uShift)*uTan,1.); d.xy=d.xy*(1.+1.5*uPush)+uSway*d.z; d=normalize(d);
  vec2 u=vec2(atan(d.x,d.z),asin(clamp(d.y,-1.,1.)))/uReach, uv=vec2(u.x,-u.y)*.5+.5; float edge=1.-smoothstep(.94,1.,max(abs(u.x),abs(u.y)));
  vec3 a=texture(uA,uv).rgb, b=texture(uB,uv).rgb, c=texture(uC,uv).rgb; vec4 t=texture(uD,uv);
  float s[9]=float[9](un(a.r,0),un(a.g,1),un(a.b,2),un(b.r,3),un(b.g,4),un(b.b,5),un(c.r,6),un(c.g,7),un(c.b,8));
  vec3 light=vec3(0.); for(int i=0;i<7;i++) light+=texelFetch(uLight,ivec2(i,2),0).rgb*.3183*uKeyGain*s[i];
  light+=texelFetch(uLight,ivec2(0,1),0).rgb*.2820948*.3183*3.1415927*uSkyGain*s[7]; light=light*uGain+vec3(1.,.86,.68)*uLamp*s[8];
  vec3 tint=pow(max(t.rgb,0.),vec3(2.2)); tint/=max(dot(tint,vec3(.2126,.7152,.0722)),.02);
  // The glass reflects about 2% at normal incidence. The layers were baked
  // separately, so do not let dust in those HDR maps glow like painted steel.
  float hull=smoothstep(.12,.95,t.a), grazing=1.-max(0.,d.z);
  float glass=.014+.08*grazing*grazing+.03*min(t.a,.1);
  vec3 pane=min(light*.06,vec3(.018))*vec3(.76,.87,1.);
  o=vec4(squeeze(mix(pane,light*tint,hull))*edge,mix(1.,mix(glass,t.a,hull),edge)); }`

export class Cabin {
  ready = false
  private asked = false
  private readonly stop = new AbortController()
  private readonly program: Program
  private readonly pictures: WebGLTexture[] = []
  constructor(private readonly gl: WebGL2RenderingContext, private readonly small: boolean) { this.program = makeProgram(gl, 'cabin', quadVS, FS) }

  /** Fetches the room, once. */
  async load() {
    if (this.asked) return
    this.asked = true
    const gl = this.gl, { signal } = this.stop
    // Keep decoded images alive only while uploading. A visit can end while
    // the maps are in flight or while the GPU is still compiling the shader.
    const images: ImageBitmap[] = []
    try {
      await Promise.all([suns0, suns1, suns2, tints].map(async (url, i) => {
        const answer = await fetch(url, { signal })
        if (!answer.ok) throw new Error(`${url}: ${answer.status}`)
        const image = await createImageBitmap(await answer.blob(), {
          colorSpaceConversion: 'none', premultiplyAlpha: 'none',
          ...(this.small ? { resizeWidth: shape.width / 2, resizeHeight: shape.height / 2, resizeQuality: 'high' as const } : {}),
        })
        if (signal.aborted) image.close()
        else images[i] = image
      }))
      while (!signal.aborted && !gl.isContextLost() && !isCompiled(gl, [this.program])) await new Promise(done => setTimeout(done, 40))
      if (signal.aborted || gl.isContextLost()) return
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
      for (const image of images) {
        const t = gl.createTexture()!
        this.pictures.push(t)
        gl.bindTexture(gl.TEXTURE_2D, t)
        gl.texStorage2D(gl.TEXTURE_2D, 4, gl.RGBA8, image.width, image.height)
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, image)
        gl.generateMipmap(gl.TEXTURE_2D)
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
      }
      this.ready = true
    } catch (error) {
      if (signal.aborted) return
      this.stop.abort()
      throw error
    } finally {
      images.forEach(image => image.close())
    }
  }

  dispose() {
    this.stop.abort()
    this.pictures.forEach(texture => this.gl.deleteTexture(texture))
  }

  /** Draws the room into the bound target; clear where a window is. */
  draw(view: GasView, inside: Inside, aspect: number, light: WebGLTexture, gain: number) {
    const gl = this.gl, { x, y, z } = inside.window, own = (v: V3) => [dot(v, x), dot(v, y), dot(v, z)], [a, b, c, d] = this.pictures
    useProgram(gl, this.program, { uA: a, uB: b, uC: c, uD: d, uLight: light, uCam: [...own(view.r), ...own(view.u), ...own(view.f)], uTan: [view.tanY * aspect, view.tanY], uShift: view.shift, uReach: [shape.across * Math.PI / 360, shape.up * Math.PI / 360], uSway: inside.sway.map(v => v * Math.PI / 180), uPush: inside.push, uGain: gain, uKeyGain: ROOM.key, uSkyGain: ROOM.sky, uLamp: ROOM.lamp, 'uScale[0]': shape.scale })
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }
}
