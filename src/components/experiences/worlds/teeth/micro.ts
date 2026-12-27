import * as T from 'three'
import { occlusal } from './anatomy'
import type { TissueUniforms } from './tissues'

/** The backdrop is lit by the same warm left and cool right soft boxes as
 * the hero. It follows the optical centre, including in portrait framing. */
export function backdrop(u: TissueUniforms) {
  const target = { value: new T.Vector2(0.66, 0.51) },
    aspect = { value: 1 }
  const m = new T.ShaderMaterial({
    uniforms: { grain: u.grain, uPhase: u.uPhase, target, aspect },
    vertexShader: `
      varying vec2 vUv;
      void main(){vUv=uv;gl_Position=vec4(position.xy,.99998,1.);}
    `,
    fragmentShader: `
      uniform sampler2D grain;
      uniform float uPhase,aspect;
      uniform vec2 target;
      varying vec2 vUv;
      void main(){
        vec2 xy=(vUv-target)*vec2(aspect,1.);
        float r=length(xy*vec2(.88,1.));
        vec2 direction=xy+vec2(.18,-.34);
        float caustic = smoothstep(-.4,1.1,.4+direction.y*.76-direction.x*.36);
        vec2 fluid=vec2(xy.x-.57*xy.y,xy.y*.39);
        vec3 g=texture2D(grain,fluid*.025+vec2(.018+uPhase*.00019,-.00017*uPhase)).rgb-.5;
        float dust=texture2D(grain,gl_FragCoord.xy/256.).r-.5;
        float halo=exp(-dot(xy*vec2(1.1,.82),xy)*4.5);
        vec3 c=vec3(.018,.044,.061)+halo*vec3(.079,.174,.192);
        c+=vec3(.142,.127,.089)*exp(-17.*dot(direction,direction));
        c+=vec3(.023,.06,.091)*exp(-18.*pow(abs(xy.x-.46*xy.y-.28),2.))*caustic;
        c+=g*(.007+.009*caustic)+.011*dust;
        c*=1.-.37*smoothstep(.53,1.29,r);
        gl_FragColor=vec4(c,1.);
      }`,
    depthTest: false,
    depthWrite: false,
  })
  const sheet = new T.Mesh(new T.PlaneGeometry(2, 2), m)
  sheet.frustumCulled = false
  sheet.renderOrder = -100
  sheet.raycast = () => {}
  return { sheet, target, aspect }
}

/** Local mineral exchange. Particles are signs for direction only. The
 * surface stays intact in both paths and time is not a dosage scale. */
export function minerals(u: TissueUniforms) {
  const seed: number[] = [],
    sites: number[] = []
  let state = 723001
  const rnd = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 4294967296
  }
  for (let i = 0; i < 66; i++) {
    const a = rnd() * Math.PI * 2,
      r = 0.078 + rnd() * 0.61
    const x = -0.46 + r * Math.cos(a),
      z = 0.1 + r * Math.sin(a)
    sites.push(x, occlusal(x, z).height, z)
    seed.push(rnd(), rnd(), rnd())
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(sites, 3))
  geo.setAttribute('seed', new T.Float32BufferAttribute(seed, 3))
  const direction = { value: 1 },
    intensity = { value: 1 },
    pixels = { value: 1 }
  const mat = new T.ShaderMaterial({
    uniforms: { uPhase: u.uPhase, direction, intensity, pixels },
    transparent: true,
    depthWrite: false,
    vertexShader: `
      attribute vec3 seed;
      varying float opacity;
      uniform float uPhase,direction,intensity,pixels;
      void main() {
        float t=fract(seed.x+uPhase*(.197+seed.z*.11));
        float d=direction>0.?t:1.-t;
        vec3 p=position;
        p.y+=d*(1.2+seed.z*.7);
        p.x+=(seed.y-.5)*d+.12*sin(t*5.+seed.z*11.);
        p.z+=d*(seed.x-.5);
        opacity=sin(t*3.14159)*intensity;
        vec4 pos=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*pos;
        gl_PointSize=clamp((.15+seed.z*.155)*pixels/-pos.z,1.5,32.);
      }`,
    fragmentShader: `
      uniform float direction;
      varying float opacity;
      void main(){
        float r=length(gl_PointCoord-vec2(.5));
        vec3 color=direction>0.?vec3(1.,.63,.105):vec3(.055,.92,.79);
        vec3 edge=direction>0.?vec3(.34,.15,.034):vec3(.013,.29,.31);
        float alpha=.41*(1.-smoothstep(.02,.49,r))+.68*(1.-smoothstep(.11,.27,r));
        color=mix(color,edge,.73*smoothstep(.115,.206,r));
        gl_FragColor=vec4(mix(color,vec3(1.),.5*(1.-smoothstep(.0,.18,r))),opacity*alpha);
      }`,
  })
  const plumes = new T.Points(geo, mat)
  plumes.raycast = () => {}
  plumes.renderOrder = 22
  return { plumes, direction, intensity, pixels }
}
