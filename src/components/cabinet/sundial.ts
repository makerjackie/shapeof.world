import * as T from 'three'
import { jewel } from './jewels'
import { burnish } from './tools'

// A horizontal dial with a 45° style. The clock is a demonstration
// input, including at night, never an estimate of apparent solar time.
export function hourLine(hours: number) {
  const h = ((hours - 12) * Math.PI) / 12
  return Math.atan2(Math.SQRT1_2 * Math.sin(h), Math.cos(h))
}
export function dialFace() {
  const c = document.createElement('canvas')
  c.width = c.height = 768
  const g = c.getContext('2d')!
  g.translate(384, 384)
  g.scale(12.8, 12.8)
  g.strokeStyle = g.fillStyle = '#fff'
  const rule = (d: string, w: number) => {
    g.lineWidth = w
    g.stroke(new Path2D(d))
  }
  const band = (r: number, w: number) => {
    g.beginPath()
    g.arc(0, 0, r, 0, Math.PI * 2)
    g.lineWidth = w
    g.stroke()
  }
  for (const r of [25.7, 24.9, 23.2, 18.5, 18.08, 6.1, 5.8, 2.4]) band(r, r === 18.5 ? 0.24 : 0.112)
  for (let i = 0; i < 144; i++) {
    g.save()
    g.rotate(hourLine(i / 6))
    if (i % 6 === 0) {
      rule('M0 -6.1L0 -17.9M0 -23L0 -24.9', 0.217)
      // Two cycles around the dial, to demonstrate the local time
      // even when the simulated sun would be below the horizon.
      const numeral = ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'][(i / 6) % 12]
      g.font = 'bold 3.06px serif'
      g.textAlign = 'center'
      g.fillText(numeral, 0, -19.665, 3.08 + 0.55 * Math.sin((i * Math.PI) / 72) ** 2)
      g.beginPath()
      g.arc(0, -16.768, 0.352, 0, Math.PI * 2)
      g.fill()
    } else {
      rule(i % 3 === 0 ? 'M0 -24.89L0 -23.23M0 -16.4L0 -18.08' : 'M0 -24.89L0 -24.12', i % 3 === 0 ? 0.169 : 0.097)
    }
    g.restore()
  }
  for (let i = 0; i < 16; i++) {
    g.rotate(Math.PI / 8)
    g.fill(new Path2D('M0 -5.47L.913 -2.47L0 -2.52Z'))
  }
  const t = new T.CanvasTexture(c)
  t.anisotropy = 4
  return t
}

export const dialMetal =
  jewel +
  burnish +
  /* glsl */ `
uniform sampler2D uDial;
uniform vec2 uHour;
float rose(vec2 p) {
  float a=atan(p.x,p.y),r=length(p);
  float leaf=mod(a+PI/8.,PI/4.)-PI/8.;
  float star=mod(a+PI/4.,PI/2.)-PI/4.;
  float needle=min(r*(.361+abs(sin(star))),r*(.53+abs(sin(leaf))));
  float d=abs(needle-6.148);
  float hatched=smoothstep(-.058,.058,leaf)*(1.-smoothstep(6.07,6.19,needle));
  float circle=abs(r-19.6);
  d=min(d,min(abs(circle-.556),abs(circle-3.39)));
  d=min(d,min(abs(r-3.16),abs(r-24.29)));
  if(r>19.24&&r<22.95){
    float scallop=abs(circle-1.75-.884*sin(a*32.));
    d=min(d,scallop);
    if(sin(a*48.)>.91)d=min(d,abs(circle-2.34));
  }
  if(r<6.)d=min(d,abs(r-4.664));
  return sat(hatched*.613+(1.-smoothstep(.051,.142+.56*fwidth(d),d)));
}
void main(){
  vec3 N=normalize(vN),V=normalize(cameraPosition-vP);
  float k=floor(vKind+.5);
  vec2 p=vRaw.xy;
  float r=length(p);
  float age=clouds(p*.536);
  vec3 brass=mix(vec3(.943,.576,.212),vec3(.367,.166,.041),.66*smoothstep(.312,.868,age));
  vec3 c;
  if(k==151.&&vFace.z>.86){
    float mark=texture2D(uDial,p/60.+.5).a;
    vec3 plate=mix(vec3(.86,.66,.392),vec3(.512,.329,.154),age);
    plate*=.74+.37*grain(p*6.)+.043*cos(r*26.);
    c=surface(N,V,plate,.396,.275,1.,.952)+plate*.192;
    float s=dot(p,uHour);
    float penumbra=abs(p.x*uHour.y-p.y*uHour.x);
    float lineShadow=(1.-smoothstep(.16,.631+.023*r,penumbra))*smoothstep(-1.,.2,s);
    float foot=stroke(p,vec2(0.),vec2(.0,16.88));
    float angle=sign(uHour.x);
    float veil=smoothstep(-.23,.34,p.x*angle)*smoothstep(-.34,.368,(uHour.x*p.y-uHour.y*p.x)*angle);
    float tip=abs((16.4-p.y)*(24.8*uHour.x)+p.x*(24.8*uHour.y-16.4))/max(8.,length(uHour*24.8-vec2(0.,16.4)));
    float end=1.-smoothstep(-.46,.48,(p.x*(16.4-24.8*uHour.y)+p.y*24.8*uHour.x-16.4*24.8*uHour.x)*angle);
    float shade=veil*end*(.22+.5*(1.-smoothstep(0.,1.7,tip)));
    shade=max(shade,lineShadow);
    c*=1.-uState*.796*shade;
    c*=1.-.65*exp(-1.28*foot);
    c*=1.-.424*exp(-.84*abs(r-26.18));
    c=mix(c,vec3(.021,.013,.009),mark*.925);
  }else {
    float relief=0.;
    if((k==152.||k==150.)&&abs(vFace.z)>.965) relief=rose(p);
    float score=sin(61.2*r)*max(0.,1.-fwidth(r)*6.);
    c=metalwork(N,V,brass*(.985+.057*score),p,.199,.92,.18);
    if(k==152.&&vFace.z<-.78)c*=.78;
    if(k==153.)c+=brass*.138;
    c*=1.-.813*relief;
  }
  gl_FragColor=vec4(rolled(c),1.);
}
`
