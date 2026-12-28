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
  grain.anisotropy = 4
  const uniforms = { clock: { value: 0 }, wet: { value: 0 }, rain: { value: 0 }, roadGrain: { value: grain } }
  const mat = new T.MeshStandardMaterial({ roughness: .93, metalness: 0, envMapIntensity: .9 })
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
      float rings(vec2 p, float ts) {
        vec2 ix = floor(p);
        vec3 rnd = texture2D(roadGrain, (ix + .5)/512.).xyz;
        vec2 q = fract(p) - .21 - .58 * rnd.xy;
        float t = fract(rnd.z + ts), r = length(q), a = t*.67 - r;
        return sin(69.*a)*smoothstep(-.036,.028,a)*(1.-t)*(1.-smoothstep(.03,.27,a))*(1.-smoothstep(.16,.38,r));
      }
    ` + p.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      vec2 p = street;
      float az = abs(p.y), ax = abs(p.x);
      float aa = clamp(fwidth(p.x)*.57,.003,.2), bb = clamp(fwidth(p.y)*.57,.003,.2);
      float near = 1.-smoothstep(.02,.14,max(aa,bb));
      float grit = mix(.5, mottle(p*41.)*.5+texture2D(roadGrain,p*.269).g*.5, near);
      float broad = mottle(p*1.42)*.4+mottle(p*.37)*.4+mottle(p*6.1)*.2;
      vec3 road = vec3(.152,.156,.160)*(.70+.36*grit+.26*broad);
      road *= .90+.10*smoothstep(.05,.7,abs(abs(az-3.2)-.8));
      // Two old patches and a sealed joint.
      road *= 1.-.13*ink(max(abs(p.x-17.)-2.6,abs(p.y-2.9)-1.1),aa);
      road *= 1.-.10*ink(max(abs(p.x+31.)-3.4,abs(p.y+4.4)-1.),aa);
      float yellow = ink(abs(az-.133)-.056,bb)*(1.-ink(ax-3.1,aa));
      float bars = ink(ax-2.,aa)*ink(abs(mod(p.y+.407,.81)-.405)-.238,bb)*ink(az-6.12,bb);
      float lane = ink(abs(az-3.25)-.062,bb)*ink(abs(mod(p.x+3.,6.)-3.)-1.55,aa)*(1.-ink(ax-3.65,aa));
      float stopbar = ink(abs(p.x+sign(p.y)*3.33)-.167,aa)*ink(az-6.05,bb)*smoothstep(.12,.15,az);
      float edge = ink(abs(az-6.2)-.06,bb);
      float wear = mix(.92, smoothstep(.14,.32,grit*.8+.2*broad), near);
      road = mix(road, vec3(.80,.79,.75)*(.86+.2*grit), max(max(bars,edge),max(lane,stopbar))*wear);
      road = mix(road, vec3(.86,.55,.12), yellow*wear);
      float pool = smoothstep(.66,.47,broad+.10*smoothstep(5.,2.,az));
      puddled = wet*mix(.52,1.,pool);
      road *= mix(1.,.46,puddled);
      float drops = near*rain*wet*(rings(p*vec2(3.1,3.5),clock*1.33)+.7*rings(p*vec2(5.1,4.7)+13.3,clock*1.52));
      road += .30*max(0.,drops);
      road *= mix(.80,1.,smoothstep(0.,.34,6.5-az));
      diffuseColor.rgb = road;
    `).replace('#include <roughnessmap_fragment>', `
      #include <roughnessmap_fragment>
      roughnessFactor = mix(.93-.05*grit, mix(.38,.10,pool), puddled);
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
