import * as T from 'three'
import { jewel } from './jewels'

// An original two-ink woodcut printed on uncoated paper. The texture is
// made only when the visitor actually owns a box. No type or brand marks.
export function woodcut() {
  const canvas = document.createElement('canvas')
  canvas.width = 560
  canvas.height = 784
  const g = canvas.getContext('2d')!
  const ink = '#192e2b',
    paper = '#e6c790',
    red = '#b54320'
  const path = (d: string, c = ink) => {
    g.fillStyle = c
    g.fill(new Path2D(d), 'evenodd')
  }
  const line = (d: string, c = paper, w = 2) => {
    g.strokeStyle = c
    g.lineWidth = w
    g.stroke(new Path2D(d))
  }
  const disk = (x: number, y: number, r: number, c = ink) => {
    g.beginPath()
    g.arc(x, y, r, 0, Math.PI * 2)
    g.fillStyle = c
    g.fill()
  }
  function frame(i: number, w: number, c = ink) {
    g.lineWidth = w
    g.strokeStyle = c
    g.strokeRect(i, i, 560 - i * 2, 784 - i * 2)
  }
  g.fillStyle = paper
  g.fillRect(0, 0, 560, 784)
  frame(14, 4)
  frame(28, 14, red)
  frame(41, 3)
  g.save()
  g.beginPath()
  g.rect(48, 48, 464, 688)
  g.clip()
  for (let j = 0; j < 102; j++) {
    const p = ((j + 0.135) * Math.PI * 2) / 102
    const reach = j % 2 ? 192 : 162
    line(
      'M' +
        (298 + reach * Math.cos(p)) +
        ' ' +
        (277 + reach * Math.sin(p)) +
        ' l' +
        280 * Math.cos(p) +
        ' ' +
        280 * Math.sin(p),
      red,
      j % 2 ? 1.5 : 2.8,
    )
  }
  disk(300, 285, 147, red)
  path('M42 372L109 301L123 310L161 267L218 341L236 328L295 395L392 301L425 331L501 224L533 265V513H42Z', paper)
  path(
    'M42 387L111 307L95 351L154 291L102 387L170 332L204 362L209 385L302 427L354 377L389 326L411 380L486 311L450 350L518 283L539 447L83 532Z',
  )
  path('M42 398Q140 358 266 418Q390 453 534 334V766H42Z', paper)
  for (let i = 0; i < 22; i++) {
    const x = 43 + i * 23
    const y = 433 + Math.sin(i * 0.327) * 27
    const r = ((i * 0.371) % 1) * 0.34 + 0.23 + 0.59 * (Math.abs(x - 320) / 246) ** 2
    g.save()
    g.translate(x, y)
    g.scale(r, r)
    path(
      'M-4 146L-5 94L-48 109L-19 70L-43 78L-18 44L-31 50L-10 17L-24 26L-4 -9L-16 -5L-2 -77L14 -11L8 -17L24 24L14 19L31 52L19 43L46 84L23 75L53 109L7 96L6 146Z',
    )
    g.restore()
  }
  path('M37 463Q176 508 287 464Q444 412 531 438V756H37Z')
  // Fire-coloured fox turning to look into the sunrise.
  path(
    'M193 653C221 623 160 571 212 523L282 464L282 389L243 290L317 342L355 279L366 374L419 409L344 435C371 505 326 559 326 637L367 653L362 667L282 668L259 645L256 667L168 667Z',
    paper,
  )
  path(
    'M210 629Q166 559 262 498C302 474 303 427 291 389L258 313L317 359L348 303L358 382L403 410L349 416L317 401L288 397L326 445C303 497 333 578 296 641L308 660H286L274 622L264 553L235 617Z',
    red,
  )
  path('M381 405L411 408L398 416ZM329 387L350 384L345 391ZM272 334L304 372L293 372Z')
  path('M277 588C208 615 177 579 154 530Q106 467 62 495Q99 512 86 560C98 683 177 697 261 661Z', paper)
  path('M262 601C197 617 166 581 150 544L145 571L130 549L120 583L92 553Q117 692 251 655Z', red)
  for (let i = 0; i < 7; i++) {
    const y = 684 + i * 7
    line('M' + (107 + 17 * i) + ' ' + y + ' Q263 ' + (y - 7) + ' ' + (467 - 23 * i) + ' ' + y, paper, i % 2 ? 1.7 : 2.9)
  }
  for (let i = 0; i < 6; i++) line('M' + (124 + i * 8) + ' ' + (604 + i * 8) + ' q18 25 70 24', paper, 1.6)
  for (const x of [107, 188, 391]) line('M' + x + ' 199q15 -8 29 2q12 -17 34 -10', ink, 4)
  g.restore()
  const map = new T.CanvasTexture(canvas)
  map.anisotropy = 4
  return map
}

export const kindling =
  jewel +
  /* glsl */ `
uniform sampler2D uCut;
void main(){
  float k=floor(vKind+.5);
  vec3 N=normalize(vN),V=normalize(cameraPosition-vP);
  vec3 p=vRaw;
  vec2 uv=abs(vFace.z)>.589?p.xy:p.zy;
  float grit=grain(uv*13.4);
  float age=clouds((uv+vWear*3.)*.4);
  float scratches=texture2D(uNoise,uv*.014).b;
  float rough=.77,gloss=.031;
  vec2 grainUV=k==132.&&abs(vFace.y)<.54?uv.yx:uv;
  float fibre=grain(grainUV*vec2(8.79,.6));
  float ring=sin(grainUV.x*4.1+vWear*14.+age*1.6);
  float h=.035*(grit-.5)+.025*(fibre-.5);
  vec3 tint=vec3(.659,.368,.154)*(.73+.456*fibre+.12*ring+.1*grit);
  if(k==133.) {
    // Pumice grains and a pale, worn stripe along the striker.
    float trail=abs(uv.x+1.8-.137*uv.y);
    float spent=exp(-sq(trail/1.32))*(.25+.75*grit);
    float dots=grain(floor(uv*1.2)*1.4);
    tint=mix(vec3(.043,.012,.006),vec3(.217,.078,.021),dots);
    tint*=.94+.513*(grit-.5)-spent*.89;
    h+=.018*(grit+dots);
    rough=.59;
  }
  if(k==134.||k==135.) {
    float edge=max(abs(p.x/24.635),abs(p.y/34.69));
    float stain=clouds(p.xy*.162);
    float fray=smoothstep(.943,.991,edge+.021*(grit-.53)+.032*(stain-.5));
    float speck=smoothstep(.731,.945,grit);
    vec3 ink=texture2D(uCut,p.xy/vec2(49.27,69.38)+.5).rgb;
    vec3 paper=vec3(.713,.51,.269)*(.856+.24*stain);
    tint=mix(paper,pow(ink,vec3(1.866)),step(k,134.1));
    float wear=.417*scratches+.319*speck+fray*.852;
    tint=mix(tint,paper,sat(wear));
    tint*=(.61+.41*stain+.146*age+.163*(grit-.5))*(1.-.28*fray);
    h=.019*(grit-.5)+.014*wear;
    gloss=.022;
  }
  if(k==136.) {
    tint*=vec3(1.18,1.55,1.87)*(.86+.25*vWear);
    tint*=1.-.36*smoothstep(.51,.99,abs(vFace.y));
  }
  if(k==137.) {
    tint=mix(vec3(.212,.031,.007),vec3(.681,.079,.028),age*.7+grit*.3);
    h=.048*(grit-.5);
    rough=.601;
  }
  N=normalBump(vP,N,h*vUnit);
  vec3 c=surface(N,V,tint,rough,gloss,illumination(N),1.136);
  if(k>=136.){
    c*=.265+.735*smoothstep(-9.6,9.43,p.z);
    c*=.096+.904*(1.-smoothstep(-37.,-31.,p.y-46.*uState));
  }
  gl_FragColor=vec4(grade(c),1.);
}
`
