import * as T from 'three'
import { ripples } from './ripples'
import { seeded } from './workshop'

/** The shutter streaks are in street coordinates and end at the ground. */
export function makeRain(parent: T.Group, mobile: boolean) {
  const rand = seeded(42803), count = mobile ? 3200 : 9000
  const seeds = new Float32Array(count * 2 * 3), end = new Float32Array(count * 2)
  for (let i = 0; i < count; i++) {
    const x = rand(), y = rand(), z = rand()
    seeds.set([x,y,z, x,y,z], i * 6)
    end[i * 2] = 1
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.BufferAttribute(seeds, 3))
  geo.setAttribute('tip', new T.BufferAttribute(end, 1))
  const uniforms = { time: { value: 0 }, strength: { value: .4 }, centre: { value: 0 }, reach: { value: 45 } }
  const rain = new T.LineSegments(geo, new T.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, toneMapped: false,
    vertexShader: `
      attribute float tip;
      uniform float time, strength, centre, reach;
      varying float opacity;
      void main(){
        float speed = 5.1 + 4.1 * position.z;
        float far = smoothstep(40.,110.,reach);
        float height = mix(15., 26., far);
        float fall = height * fract(position.y - time * speed * mix(1.6,2.4,far) / height);
        vec2 sheet = (position.xz-.5)*vec2(reach, 47.);
        float w = 1. + .62 * strength;
        vec3 p = vec3(sheet.x + centre, fall, sheet.y - 14.5);
        if (p.x < -58. || p.x > 78.) p.y = -90.;
        float d = distance(p, cameraPosition);
        p.y += tip*(.10 + .3 * position.x + d*.006);
        p.x += p.y*.131*w;
        p.z += p.y*.043;
        vec4 mv = modelViewMatrix*vec4(p,1.);
        float spec = .66+.42*sin(position.x*131.+time*4.);
        opacity = (.17 + .37*strength) * spec * (.5+.5*tip)
                 * smoothstep(.56,2.2,-mv.z);
        gl_Position = projectionMatrix*mv;
      }
    `,
    fragmentShader: `
      varying float opacity;
      void main(){
        gl_FragColor = vec4(.86,.92,.95,opacity);
        #include <colorspace_fragment>
      }
    `,
  }))
  rain.frustumCulled = false
  rain.name = 'Wind-blown rain'
  parent.add(rain)
  return (t: number, strength: number, x: number, reach: number) => {
    uniforms.time.value = t
    uniforms.strength.value = strength
    uniforms.centre.value = x
    uniforms.reach.value = Math.min(140, Math.max(24, reach * 1.5))
    geo.setDrawRange(0, Math.floor(count * Math.min(1, strength * 1.5)) * 2)
    rain.visible = strength > .01
  }
}

const arc = `
  uniform float axleX;
  uniform float amount;
  uniform float ratio, waterline;
  varying float life;
  // Each contact ejects water outward. Car speed and gravity share the same
  // slow-motion time base, so drops don't stay attached to the vehicle.
  vec3 trajectory(float p, float age, float end, float side, float seed, float kick) {
    float hit = axleX + end*1.43 - 9. * age;
    float depth = (1.-smoothstep(1.14,2.78,abs(hit-.2))) * amount;
    float outward = mix(1.4,3.5,p);
    float initial = (.93+2.39*p) * kick * (.84 + .16*sin(seed*91.)) * depth;
    float rise = initial*age - 4.905*age*age;
    float z = 4.8+side*(.805+.081 + outward*age + .08*p);
    float x = hit + age*(3.05 + 1.7*sin(seed*11.+p)) - .055;
    life = step(0.,rise) * depth * smoothstep(.0,.016,age) * (1.-smoothstep(.39,.653,age));
    return vec3(x, waterline+.006+max(0.,rise), z);
  }
`
export function splash(parent: T.Group, mobile: boolean) {
  const random = seeded(8591)
  const uniforms = { axleX: { value: -3.5 }, amount: { value: 1 }, ratio: { value: 1 }, waterline: { value:.011 } }
  const n = mobile ? 4170 : 8900
  const seeds = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) seeds.set([random(),random(),i % 4],i*3)
  const sprayGeom = new T.BufferGeometry()
  sprayGeom.setAttribute('position',new T.BufferAttribute(seeds,3))
  const droplets = new T.Points(sprayGeom, new T.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, toneMapped: false,
    vertexShader: arc + `
      varying float sparkle;
      void main() {
        float end = (mod(position.z,2.)-.5)*2.;
        float side = position.z < 2. ? 1. : -1.;
        float s = position.x;
        float mist = step(.43,fract(s*1183.));
        float t = fract((axleX+3.5)/6.453 + s)*.717;
        t *= 1.-mist*.31;
        float p = position.y;
        vec3 pos = trajectory(p,t,end,side,s, .78 + .72*fract(233.*p));
        pos.x += sin(p*232.) * t * .83;
        pos.z += t*.293*cos(p*157.);
        life *= (1.-mist*.46)*(1.-smoothstep(.35,.712,t));
        vec4 mv = modelViewMatrix*vec4(pos,1.);
        sparkle = .27+.73*fract(73.*p);
        gl_Position = projectionMatrix*mv;
        gl_PointSize = clamp(ratio*(.72+sparkle*1.53)*9.8/max(.3,-mv.z),.88,6.1);
      }
    `,
    fragmentShader: `
      varying float life, sparkle;
      void main(){
        vec2 v = gl_PointCoord*2.-1.;
        float d = length(v);
        if(d>1. || life<.01)discard;
        float shine = pow(max(0.,1.-length(v-vec2(-.26,-.3))),4.);
        gl_FragColor = vec4(mix(vec3(.62,.72,.76),vec3(1.),shine*.9+d*.48),life*min(1.,sparkle+.21)*(1.-smoothstep(.65,1.,d)));
        #include <colorspace_fragment>
      }
    `,
  }))
  const geometry = new T.BufferGeometry()
  const vertices = [], indices = []
  const width = 160, height = 12
  for (let k = 0;k < 4;k++) {
    for(let j=0;j<=height;j++) for(let i=0;i<=width;i++) {
      const id = vertices.length/3
      vertices.push(i/width,j/height,k)
      if (i && j) indices.push(id-1,id-width-2,id,id-width-2,id-width-1,id)
    }
  }
  geometry.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  geometry.setIndex(indices)
  const crest = new T.Mesh(geometry, new T.ShaderMaterial({
    uniforms, transparent:true, depthWrite:false, side:T.DoubleSide, forceSinglePass:true, toneMapped:false,
    vertexShader: arc + `
      varying vec2 coords;
      varying vec3 v;
      void main() {
        float end = (mod(position.z,2.)-.5)*2.;
        float side = position.z < 2. ? 1. : -1.;
        float t = position.x * .435;
        float p = position.y;
        float f = axleX-t*9.;
        coords = vec2(f,p);
        float s = .16+.004*sin(f*7.)+.002*sin(f*17.);
        float crest = .84 + .077*sin(f*4.1+side)+.048*sin(f*17.+end)+.031*sin(f*61.);
        v = trajectory(p,t,end,side,s,crest);
        v.z += t*(.104*cos(17.*p+f*7.)+.044*sin(f*53.+p));
        gl_Position = projectionMatrix*modelViewMatrix*vec4(v,1.);
      }
    `,
    fragmentShader: `
      varying float life;
      varying vec2 coords;
      varying vec3 v;
      uniform float axleX;
      ${ripples}
      void main(){
        vec3 n = normalize(cross(dFdx(v),dFdy(v)));
        float rim = pow(1.-abs(dot(n,normalize(cameraPosition-v))),2.);
        vec2 opt = vec2(coords.x*8.3,coords.y*4.3);
        float ripple = capillary(opt,axleX*.44);
        float lace = wetNoise(opt*vec2(4.83,6.6)+ripple*3.);
        float age = (axleX-coords.x)/3.915;
        float froth = smoothstep(.28,.88,.51*ripple+.49*lace);
        float thin = smoothstep(.57,.97,coords.y+.193*(1.-ripple));
        float opacity = (1.-smoothstep(.43,.98,age))*smoothstep(.02,.31,coords.y);
        opacity *= (1.-smoothstep(.84,.998,coords.y))*(1.-thin*smoothstep(.27,.73,lace));
        opacity *= life*(.14+.31*froth+.32*rim);
        if(opacity<.003) discard;
        vec3 c=mix(vec3(.42,.52,.55),vec3(.92,.97,1.),min(1.,froth*.59+rim*.43+thin*.31));
        gl_FragColor = vec4(c,opacity);
        #include <colorspace_fragment>
      }
    `,
  }))
  crest.name = 'Sheets of displaced water'
  droplets.name = 'Ballistic spray'
  droplets.frustumCulled = crest.frustumCulled = false
  parent.add(droplets, crest)
  return (x: number, depth: number, dpr: number, slow: number) => {
    droplets.visible = crest.visible = x > -4 && x < 10 && depth > 0
    uniforms.amount.value = Math.min(1.18, .66 + depth*24)*Math.min(1,depth/.009)*(1-.68*slow)
    uniforms.waterline.value = depth
    uniforms.axleX.value = x
    uniforms.ratio.value = Math.min(dpr, 1.6)
  }
}
