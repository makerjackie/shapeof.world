import * as T from 'three'
import { seeded, texture } from './workshop'

/** The avenue, 13 m wide, running over the bridge to the far edge of the
 * block. Dry it is a pale grey. In the rain it darkens and picks up the sky. */
export function makeAsphalt(surface: T.Object3D) {
  const random = seeded(9919)
  const grain = texture(512, 512, c => {
    const image = c.createImageData(512, 512)
    for (let i = 0; i < image.data.length; i += 4) {
      image.data[i] = random() * 255
      image.data[i + 1] = random() * 255
      image.data[i + 2] = random() * 255
      image.data[i + 3] = 255
    }
    c.putImageData(image, 0, 0)
  })
  grain.wrapS = grain.wrapT = T.RepeatWrapping
  grain.colorSpace = T.NoColorSpace
  grain.anisotropy = 8
  const uniforms = { clock: { value: 0 }, wet: { value: 0 }, rain: { value: 0 }, roadGrain: { value: grain } }
  const mat = new T.MeshStandardMaterial({ roughness: .93, metalness: 0, envMapIntensity: .9 })
  mat.addEventListener('dispose', () => grain.dispose())
  mat.customProgramCacheKey = () => 'avenue-asphalt'
  mat.onBeforeCompile = p => {
    Object.assign(p.uniforms, uniforms)
    p.vertexShader = 'varying vec2 street;\n' + p.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      street = (modelMatrix * vec4(position, 1.)).xz;
    `)
    p.fragmentShader = `
      uniform float clock, wet, rain;
      uniform sampler2D roadGrain;
      varying vec2 street;
      float puddled;
      float mottle(vec2 v) {
        vec2 i = floor(v), f = fract(v);
        return texture2D(roadGrain, (i + f*f*(3.-2.*f) + .5)/512.).r;
      }
      float ink(float d, float aa) { return 1.-smoothstep(-aa, aa, d); }
      // Integral of a train of rectangular paint strokes. The mean over
      // the pixel also works when several gaps fit inside one footprint.
      float integral(float x, float period, float width) {
        x += .5*width;
        return floor(x/period)*width + min(mod(x,period),width);
      }
      float stripes(float x, float period, float width, float pixel) {
        return (integral(x+.5*pixel,period,width)-integral(x-.5*pixel,period,width))/pixel;
      }
      float paint(float d, float width, float px) {
        return clamp((.5*(px+width)-abs(d))/px,0.,min(1.,width/px));
      }
      float rings(vec2 p, float ts) {
        vec2 ix = floor(p);
        vec3 rnd = textureLod(roadGrain, (ix + .5)/512., 0.).xyz;
        vec2 q = fract(p) - .21 - .58 * rnd.xy;
        float t = fract(rnd.z + ts), r = length(q), a = t*.67 - r;
        return sin(69.*a)*smoothstep(-.036,.028,a)*(1.-t)*(1.-smoothstep(.03,.27,a))*(1.-smoothstep(.16,.38,r));
      }
    ` + p.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      vec2 p = street;
      float az = abs(p.y), ax = abs(p.x);
      vec2 footprint = max(vec2(.003), fwidth(p)*1.08);
      float aa = .55*footprint.x, bb = .55*footprint.y;
      float near = 1.-smoothstep(.014,.108,max(aa,bb));
      // Asphalt chips, longer roller streaks, a fine film of road dust
      // nearest the kerb and paired, burnished wheel paths in each lane.
      vec3 chips = texture2D(roadGrain,p*.163).rgb;
      float grit = dot(chips, vec3(.6,.25,.15));
      float broad = mottle(p*vec2(.93,1.69))*.4 + mottle(p*vec2(.15,.71))*.44 + mottle(p*5.5)*.16;
      float tracks = 1.-smoothstep(.055,.59+bb,abs(abs(abs(az-3.25)-1.61)-.81));
      float ravel = mottle(p*vec2(.38,5.2));
      float dust = smoothstep(5.62,6.49,az)*(.24+.76*ravel);
      vec3 road = vec3(.105,.116,.128)*(.61+.43*grit+.40*broad+.12*ravel);
      road *= 1.-.156*tracks;
      road += vec3(.08,.068,.047)*dust;
      // Two faded resurfacing passes, ragged at the seam.
      vec2 joint = abs(p-vec2(17.,2.9))-vec2(2.6,1.1);
      vec2 repair = abs(p+vec2(31.,4.4))-vec2(3.4,1.);
      float cut = min(max(joint.x,joint.y),max(repair.x,repair.y))+.044*(ravel-.5);
      road *= 1.-.14*ink(cut,max(aa,bb))-.19*paint(cut,.023,max(aa,bb)*2.);
      float yellow = (paint(p.y-.133,.112,footprint.y)+paint(p.y+.133,.112,footprint.y))*(1.-ink(ax-3.1,aa));
      float bars = ink(ax-2.,aa)*stripes(p.y+.002,.81,.476,footprint.y)*ink(az-6.12,bb);
      float lane = paint(az-3.25,.124,footprint.y)*stripes(p.x,6.,3.1,footprint.x)*(1.-ink(ax-3.65,aa));
      float stopbar = paint(p.x+sign(p.y)*3.33,.334,footprint.x)*ink(az-6.05,bb)*smoothstep(.12-bb,.15+bb,az);
      float edge = paint(az-6.2,.12,footprint.y);
      float wear = (.90 + .09*grit - tracks*.108 - .085*ravel) *
                   (1.-near*.49*(1.-smoothstep(.16,.34,grit+.13*(broad-.5))));
      road = mix(road, vec3(.76,.744,.68)*(.78+.39*grit), max(max(bars,edge),max(lane,stopbar))*wear);
      road = mix(road, vec3(.89,.545,.087), yellow*wear);
      float pool = 1.-smoothstep(.47,.66,broad+.10*(1.-smoothstep(2.,5.,az)));
      puddled = wet*mix(.52,1.,pool);
      road *= mix(1.,.46,puddled);
      float drops = near*rain*wet*(rings(p*vec2(3.1,3.5),clock*1.33)+.7*rings(p*vec2(5.1,4.7)+13.3,clock*1.52));
      road += .30*max(0.,drops);
      road *= mix(.80,1.,smoothstep(0.,.34,6.5-az));
      diffuseColor.rgb = road;
    `).replace('#include <roughnessmap_fragment>', `
      #include <roughnessmap_fragment>
      roughnessFactor = mix(.96-.11*grit-.12*tracks, mix(.42,.16,pool), puddled);
    `)
  }
  const road = new T.Mesh(new T.PlaneGeometry(140, 13), mat)
  road.rotation.x = -Math.PI / 2
  road.position.x = 10
  road.receiveShadow = true
  road.name = 'Avenue'
  surface.add(road)
  return (t: number, wet: number, rain: number) => {
    uniforms.clock.value = t
    uniforms.wet.value = wet
    uniforms.rain.value = rain
  }
}
