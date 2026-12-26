import * as T from 'three'
import { seeded, texture } from './workshop'

/** A blue-hour sky and the warm ribbon of the harbour reflected in metal. */
export function buildSky(scene: T.Scene, renderer: T.WebGLRenderer) {
  const fog = new T.FogExp2(0x506c83, .0056)
  scene.fog = fog
  scene.background = new T.Color(0x152a3b)
  const time = { value: 0 }, overcast = { value: 0 }, gallery = { value: 0 }
  const sky = new T.Mesh(new T.SphereGeometry(800, 30, 16), new T.ShaderMaterial({
    side: T.BackSide, depthWrite: false, depthTest: true, toneMapped: false,
    uniforms: { overcast, gallery, time },
    vertexShader: `
      varying vec3 vRay;
      void main() {
        vRay = position;
        vec4 p = projectionMatrix * viewMatrix * vec4(position + cameraPosition,1.);
        gl_Position = p.xyww;
      }
    `,
    fragmentShader: `
      varying vec3 vRay;
      uniform float overcast, gallery, time;
      float rnd(vec2 p) {
        vec3 q = fract(p.xyx*vec3(.1031,.103,.0973)); q += dot(q, q.yzx + 33.33);
        return fract((q.x+q.y)*q.z);
      }
      float noise(vec2 p){
        vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
        return mix(mix(rnd(i),rnd(i+vec2(1,0)),f.x),mix(rnd(i+vec2(0,1)),rnd(i+1.),f.x),f.y);
      }
      void main() {
        vec3 d = normalize(vRay);
        float h = max(0.,d.y);
        vec2 uv = d.xz * 2.1 / (h+.09) + vec2(time*.005, 1.8);
        float cloud = .56*noise(uv) + .28*noise(uv*2.07+125.) + .13*noise(uv*4.18) + .06*noise(uv*8.3);
        float sun = pow(max(dot(d,normalize(vec3(.62,.12,-.86))),0.),6.);
        vec3 horizon = mix(vec3(.20,.37,.47),vec3(.92,.54,.25),sun*(1.-overcast*.82));
        vec3 c = mix(vec3(.015,.054,.12),horizon,exp(-3.9*h));
        c = mix(c,vec3(.056,.094,.149),smoothstep(.26,.68,cloud)*smoothstep(.0,.45,h)*.93);
        c *= 1.-overcast*.42;
        vec3 low = mix(vec3(.0013,.0036,.009), vec3(.025,.075,.108),pow(1.-abs(d.y-.08)*.91,4.));
        c = mix(low,c,smoothstep(-.25,.04,d.y)*(1.-gallery*.79));
        gl_FragColor = vec4(c+(rnd(gl_FragCoord.xy)-.5)*.0007,1.);
        #include <colorspace_fragment>
      }
    `,
  }))
  sky.name = 'Tidewater Bay · dusk'
  sky.frustumCulled = false
  sky.renderOrder = 1000
  scene.add(sky)
  const dome = texture(512, 256, c => {
    const rnd = seeded(6061)
    const grad = c.createLinearGradient(0, 0, 0, 256)
    for (const [a, color] of [[0, '#55769c'], [.4, '#c5e4ff'], [.5, '#ffdea3'], [.51, '#6c7c88'], [.67, '#233b48'], [1, '#263a46']] as const) grad.addColorStop(a, color)
    c.fillStyle = grad; c.fillRect(0, 0, 512, 256)
    for (let i = 0; i < 512;) {
      const h = rnd()*68 + 14, w = Math.floor(rnd()*36) + 6
      c.fillStyle = rnd() < .5 ? '#283445' : '#102835'
      c.fillRect(i, 130-h, w, h)
      for (let j = i+1; j < i+w; j += 4) {
        for (let y = 132-h; y < 128; y += 5) {
          c.fillStyle = rnd() < .3 ? '#ffc587' : '#577a99'
          if (rnd() < .54) c.fillRect(j, y, 2, 3)
        }
      }
      i += w+3
    }
    c.fillStyle = '#fff6e9'
    c.fillRect(22, 42, 156, 12)
    c.fillRect(332, 62, 96, 7)
    c.fillRect(234, 110, 88, 3)
    c.fillRect(155, 114, 8, 38)
    c.fillRect(417, 107, 12, 45)
  })
  dome.mapping = T.EquirectangularReflectionMapping
  const baker = new T.PMREMGenerator(renderer)
  const env = baker.fromEquirectangular(dome)
  scene.environment = env.texture
  dome.dispose()
  baker.dispose()
  const hemisphere = new T.HemisphereLight(0xb7dfff, 0x5c687b, 1.73)
  const key = new T.DirectionalLight(0xffedd9, 1.73)
  key.position.set(45, 72, 38)
  const far = new T.DirectionalLight(0x78baff, 1.19)
  far.position.set(-20, 32, -36)
  scene.add(hemisphere, key, far)
  const horizon = new T.Color(0x607d96), shade = new T.Color(0x142636)
  return {
    update(t: number, cut: number, weather: number, dark: number, distance: number) {
      time.value = t; overcast.value = weather; gallery.value = dark
      key.intensity = 1.67 + cut * .36 - .45 * weather
      hemisphere.intensity = 1.8 - weather * .3
      fog.color.copy(horizon).lerp(shade, dark)
      // At miniature scale keep the haze proportional to the framed city.
      fog.density = (.0076 - cut * .0039 + .001 * weather) * Math.min(1,86/Math.max(1,distance))
    },
    dispose() { env.dispose() },
  }
}
