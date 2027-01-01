import * as T from 'three'
import { jewel } from './jewels'
import { burnish } from './tools'

// Common face © European Union. Flat illustration for the screen only.
// No national side. The picture does not displace either vertices or
// normals. See SOURCES.md for OJ 2011/C 41/03 and the ECB reference.
export function commonFace() {
  const c = document.createElement('canvas')
  c.width = c.height = 960
  const g = c.getContext('2d')!
  g.scale(960 / 540, 960 / 540)
  g.fillStyle = '#808080'
  g.fillRect(0, 0, 540, 540)
  const dark = '#171717',
    paper = '#edecec'
  function ink(p: string, grain = false) {
    g.save()
    const shape = new Path2D(p)
    g.translate(2.93, 2.05)
    g.strokeStyle = dark
    g.lineWidth = 1.84
    g.fillStyle = dark
    g.fill(shape, 'evenodd')
    g.stroke(shape)
    g.translate(-4.36, -3.23)
    g.strokeStyle = paper
    g.lineWidth = 2.04
    g.stroke(shape)
    g.translate(1.43, 1.18)
    g.fillStyle = grain ? '#ababab' : '#bfbfbf'
    g.fill(shape, 'evenodd')
    if (grain) {
      g.clip(shape, 'evenodd')
      for (let j = 0; j < 81; j++)
        for (let i = 0; i < 56; i++) {
          const x = 232 + i * 4.2 + (j % 2 ? 2.1 : 0),
            y = 104 + j * 3.59
          g.fillStyle = '#454545'
          g.fillRect(x, y, 1.63, 2.43)
          g.fillStyle = paper
          g.fillRect(x - 0.93, y - 1, 1.35, 1.95)
        }
    }
    g.restore()
  }
  // Six meridians, with a star at either end.
  for (let i = 0; i < 6; i++) {
    const x = 362 + i * 19.67
    const y = [76, 88, 104, 120, 142, 167][i]
    for (let s of [-1, 1]) {
      const at = s > 0 ? 537 - y : y
      g.save()
      g.translate(x + (s > 0 ? 4 : 0), at)
      g.rotate(-0.04)
      ink(
        'M-1 ' +
          -s * 29 +
          'h1 v' +
          s * 16 +
          'h-1Z M-1 ' +
          s * 13 +
          'h1 v' +
          s * (i === 0 ? 77 : i === 5 ? 71 : 41) +
          'h-1Z',
      )
      let d = ''
      for (let k = 0; k < 10; k++) {
        const r = k % 2 ? 4.1 : 10.2,
          a = (k / 5 - 0.5) * Math.PI
        d += (k === 0 ? 'M' : 'L') + Math.cos(a) * r + ' ' + Math.sin(a) * r
      }
      ink(d + 'Z')
      g.restore()
    }
  }
  // Geographical common side introduced in 2007.
  ink(
    'M247 353L254 336L249 324L263 308L285 318L296 301L287 284L297 269L323 267L339 252L354 247L367 251L382 243L388 246L395 238L410 240L421 229L398 224L412 213L422 218L432 204L427 197L441 180Q467 251 447 318L432 350L422 351L419 334L403 321L394 326L379 315L379 320L399 344L394 355L390 349L392 339L371 330L358 314L348 310L343 317L329 315L324 328L306 334L297 344L299 352L285 362L260 363Z',
    true,
  )
  ink(
    'M350 193L359 183L357 172L368 159L374 142L389 121L402 132L396 139L394 152L389 156L389 167L379 179L379 188L389 193L381 212L383 221L372 215L364 192L352 205ZM400 161L404 143L416 151L422 169L409 181L408 171L399 168Z',
    true,
  )
  ink(
    'M274 244L271 230L278 230L283 222L289 224L285 241ZM296 206L301 199L307 206L303 217L311 224L311 234L321 246L315 257L296 252L297 239L304 234ZM353 225L361 215L365 232L361 238ZM350 342L354 335L355 350L351 349ZM375 365L393 360L392 368Z',
    true,
  )
  ink(
    'M91 361C124 355 139 345 148 317L187 169Q196 143 169 143L143 142L147 138Q205 132 243 107L190 315Q177 359 239 361L236 370L88 370Z',
  )
  // The four letters cross the bimetal seam.
  ink(
    'M304 263H343L342 276H339L337 267H320L317 286H330L334 280H336L334 297H331L330 290H316L312 312H329L339 302H341L337 315H295L296 313L302 311L310 267L304 265Z',
  )
  ink(
    'M356 263H374L373 265L368 267L362 300C360 317 384 318 387 298L392 267L386 265L387 263H403L403 265L398 267L392 300C389 320 350 323 353 299L358 267L354 265Z',
  )
  ink(
    'M410 263H434C453 263 450 285 434 289L444 310L450 313L449 315H435L424 291H420L417 311L421 313V315H401L402 313L407 311L415 267L410 265Z M425 266L421 288C437 289 444 263 425 266Z',
  )
  ink(
    'M487 261C519 261 510 317 478 317C445 317 457 261 487 261Z M486 265C468 265 460 313 479 313C497 313 506 265 486 265Z',
  )
  ink('M475 350L478 333H481L479 348H483V350H475ZM484 352L486 340H488L487 350H492V352Z')
  const map = new T.CanvasTexture(c)
  map.anisotropy = 4
  return map
}
export const twoMetals =
  jewel +
  burnish +
  /* glsl */ `
uniform sampler2D uStamp;
void main(){
  vec3 p=vRaw,V=normalize(cameraPosition-vP),N=normalize(vN);
  float k=floor(vKind+.5);
  bool silver=k==141.;
  vec2 uv=p.xy;
  float d=length(uv);
  float fine=grain(uv*32.);
  float stain=smoothstep(.304,.886,clouds(uv*1.95));
  vec3 base=silver?vec3(.578,.606,.617):vec3(.775,.509,.164);
  vec3 c=metalwork(N,V,base*(1.-.279*stain),uv,.21,1.,.37);
  if (p.z>.98&&d<10.958&&vFace.z>.41) {
    float mark=texture2D(uStamp,uv/23.25+.5).r-.502;
    c*=1.+1.81*min(mark,0.);
    c+=base*max(0.,mark)*(.83+.31*fine);
    c*=1.-.719*exp(-abs(d-8.28)*23.);
    c+=.066*abs(sin(d*528.))*.29*base*fine;
  }
  gl_FragColor=vec4(rolled(c),1.);
}
`
