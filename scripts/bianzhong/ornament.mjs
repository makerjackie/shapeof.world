// Original relief and gold-wire drawings. Coordinates of the unfolded cheek
// span 1,000 units horizontally and 1,000 downwards from the shoulder.
import { createRequire } from 'node:module'
import { mkdirSync } from 'node:fs'
import { resolve } from 'node:path'

const root = resolve(import.meta.dirname, '../..')
// Resolve through the project's pnpm dependency tree without pinning its store path.
const sharp = createRequire(import.meta.resolve('vite'))('sharp')
const art = root + '/src/components/experiences/worlds/bianzhong/art'
mkdirSync(art, { recursive: true })

const gray = level => '#' + Math.round(level).toString(16).padStart(2,'0').repeat(3)
const group = (tr, content) => `<g transform="${tr}">${content}</g>`
const stroke = (d, width, level = 255) => `<path d="${d}" fill="none" stroke="${gray(level)}" stroke-width="${width}"/>`
const dot = (x,y,r,level) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${gray(level)}"/>`
const stamp = (id,tr) => `<use xlink:href="#${id}" transform="${tr}"/>`
const repeat = (n,draw) => Array.from({ length:n }, (_, i)=>draw(i)).join('')
const mirror = s => s + group('translate(1000 0) scale(-1 1)',s)
const line = (p,w=10,h=194) =>
  stroke(p,w+3,32) + stroke(p,w,105) + stroke(p,w*.76,h*.81) + stroke(p,w*.47,h)
const pearl = (x,y,r,h=235) =>
  dot(x,y,r+1,27) + dot(x,y,r,106) + dot(x,y,.76*r,.73*h) + dot(x,y,.5*r,h)
const curl = (x,y,size,turn=0,sign=1,h=180) => {
  let d=''
  for(let j=0; j<=40; j++){
    const t=j/40, r=size*(1-.92*t), a=turn + 9.65*t*sign
    d += (j===0?'M':'L') + (x+Math.cos(a)*r).toFixed(2) + ',' + (y+Math.sin(a)*r).toFixed(2)
  }
  return line(d,size*.33,h)
}

// A casting block: the arched back of a horned creature returns as a hooked
// snout. Opposed pairs sit in the narrow horizontal registers.
const block = [
  line('M4 43 Q4 18 28 16 S63 45 84 25 Q93 15 81 10 Q69 5 66 18',10),
  line('M10 39 Q17 20 33 24 C48 26 59 52 84 38',6,170),
  line('M3 6 L17 6 Q28 6 35 13 C42 20 44 23 51 20 Q59 17 52 13',5,151),
  line('M27 52 Q51 43 36 31 Q25 21 16 35 T5 50',7,202),
  line('M74 50 Q97 50 95 29 Q88 41 76 35 L65 24',5,171),
  curl(25,40,9,0,1,205),
  curl(75,17,8,.3,-1,214),
  curl(48,13,8,.6,-1,176),
  pearl(53,34,5), pearl(91,9,4), pearl(8,11,4), pearl(60,48,3.3),
  ...[0,1,2,3].map(i=>dot(39+6*i,20+4*i,1.3,52)),
].join('')
const tile = `<g id="stamp">${block}</g>`
const braid = (path,w) => stroke(path,w+7,28)+stroke(path,w+4,82)+stroke(path,w+1,158)+stroke(path,w-3,194)+stroke(path,1.5,100)

function band(y, width, start, count) {
  const dx = (start-13)/count, sy = (width-8)/56
  return stroke(`M6 ${y}H${start}`,width,63).replace('<path','<path stroke-linecap="butt"')
    + repeat(count,i=>stamp('stamp',`translate(${10+i*dx} ${y+(i%2?1:-1)*(width-8)*.5}) scale(${dx/100} ${sy*(i%2?-1:1)})`))
    + [-1,1].map(s=>braid(`M4 ${y+s*width/2}H${start+1}`,6)).join('')
}

// An intertwined pair of panlong. The band narrows into curling tails.
// A double spine, fine ribs and small bosses give each coil a different
// depth and catch separate parts of the window reflection.
function spine(d,width,high=216){
  return stroke(d,width+5,27)+stroke(d,width+2,84)+stroke(d,width,168)
    +stroke(d,width-4,119)+stroke(d,width-8,high)+stroke(d,width-13,102)
    +stroke(d,2.6,high+13)
}
const dragon = [
  // The far coils cross behind the one poised to spring.
  line('M202 696 C215 653 222 609 254 589 Q283 567 284 607 Q325 576 341 609 Q369 563 419 601 L477 626 L482 549 L308 547 Q242 562 226 626 Z',14,124),
  ...[[267,613,26,0],[285,579,19,2],[459,574,23,-1],[390,628,22,0],[363,579,30,.4],
    [331,610,22,-.3],[266,651,13,.4],[311,551,13,.7],[226,654,16,2.1],[397,553,10,1],
    [440,643,20,0],[477,623,17,.3],[470,682,11,-.2],[356,641,12,.8]].map(c=>curl(...c)),
  spine('M481 562 C477 534 435 539 427 564 C418 591 446 625 424 648 C394 680 357 663 355 633 C352 584 325 572 297 598 C282 611 298 646 269 653 C231 664 196 664 204 723',21,211),
  spine('M206 697 C210 671 252 674 264 632 C273 601 249 582 268 563 C285 542 327 545 342 570 C355 593 373 600 399 587 Q423 574 420 547',18,218),
  spine('M300 583 C266 570 235 592 243 625 C250 658 302 670 321 635 C342 600 310 561 344 552 C380 540 400 570 389 604 C382 627 354 637 330 650 Q313 663 319 680',22,192),
  line('M363 646 Q381 643 390 629 Q411 606 410 580 M322 679 C313 658 278 672 281 650',8,232),
  // Tail, claws and beaded borders.
  line('M205 720 C190 709 196 688 207 680 C214 700 219 716 206 752 C219 727 232 714 221 696',9,182),
  line('M229 691 C246 677 264 696 258 708 Q259 687 244 701 Q254 687 235 692',6,221),
  line('M293 644 Q282 624 263 634 L276 619 Q302 609 301 629 L315 615',8,217),
  curl(300,683,12,.6,-1,214),curl(386,661,14,1,1,222),curl(331,625,13,-1,1,214),
  ...[[264,595,8],[237,667,6],[300,553,7],[337,587,9],[370,624,9],[347,655,6],
       [426,605,8],[411,654,9],[220,683,6],[321,657,8],[400,573,6],[281,645,7]].map(c=>pearl(...c)),
  // Brow, jaws and swept horn at the inner end.
  spine('M385 563 Q451 555 431 613 Q416 659 447 670 C469 676 491 663 488 642 Q486 621 468 628',21),
  line('M391 545 Q405 578 435 578 L451 566 Q464 552 489 560 L468 567 Q438 588 420 581 Q400 573 391 545',8,232),
  line('M442 621 Q420 600 442 583 Q469 561 475 588 L491 599 L486 619 L478 611 Q480 598 469 600 L449 618Z',14,235),
  curl(454,592,16,1.7,-1,242),
  pearl(456,590,8,252),dot(456,590,3.8,65),
  line('M476 608 Q461 611 460 622 Q471 615 477 618 Q493 630 496 606 M464 641 Q438 643 438 625 L429 640',7,223),
  curl(452,648,14,-.8,1,237),pearl(485,596,5,249),
  ...[0,1,2,3,4].map(j=>pearl(312+j*6,560+j*j*.68,2.5,243)),
  ...[0,1,2,3,4].map(j=>pearl(412+j*5,668-j*j*.66,2.5,236)),
  ...[0,1,2,3,4,5,6].map(j=>dot(251+2*j,615-2.3*j,1.45,234)),
].join('')

const cheek = [
  band(38,62,500,5),
  band(219,61,437,5),
  band(383,61,427,5),
  stroke('M2 477 V11',17,89),
  repeat(15,i=>curl(9,28+i*31,7,.55*i)),
  // Rails outline the pips and taper beside the dedicatory panel.
  braid('M3 70 H500 M3 527 H500',8),
  braid('M450 71 L420 527',8),
  braid('M7 72 V526',6),
  repeat(24,i=>dot(450-1.22*i,82+i*18.7,1.6,239)),
  repeat(19,i=>pearl(19+i*25,515,2.1,208)),
  stroke('M26 90H441 M24 174H438 M22 263H433 M22 339H429 M20 426 H424 M20 503H420',2,110),
  repeat(3,i=>repeat(3,j=>{
    const x=500-([.47,.868,1.278][j]+i*.012*(1-j/2))*1000/Math.PI, y=140+i*162
    return dot(x,y,43,87)+dot(x,y,38,35) + repeat(13,k=>pearl(x+Math.cos(k*.483)*39,y+Math.sin(k*.483)*38,2.15,182))
  })),
  dragon,
  repeat(4,i=>curl(61+i*32,552,12,-.8,1,165)),
  stroke('M4 535 L180 535 Q220 535 225 569 L210 583',5,117),
  line('M25 562 Q37 571 53 569 L158 569 Q179 566 190 578',3,150),
].join('')

const faceRelief = mirror(cheek)+pearl(500,563,11,237)+pearl(500,583,5,217)
  +line('M500 590 Q490 609 500 625 Q510 609 500 590 M500 639L500 664',4,205)

// Five long vertical graphs of the dedication, and the two note marks.
// These paths are pictorial interpretations, not squeezes or font outlines.
const zeng = [
  'M26 4 Q25 14 13 14 M35 5 Q37 14 49 12',
  'M9 21 Q26 18 52 21 M7 39 Q27 45 53 40 M29 21 Q31 27 30 40',
  'M13 25 Q15 32 22 35 M46 26 Q45 32 39 35',
  'M12 24 L10 40 M50 24 Q54 31 50 40 M31 40L30 50',
  'M30 49 C7 47 4 69 19 76 C33 82 51 76 49 62 C48 52 39 49 30 49 M15 64 Q28 62 44 64',
].join(' ')
const hou = [
  'M12 5 Q28 9 45 4 C47 14 37 18 27 23',
  'M9 22 Q12 28 23 24 L44 22 M12 18 Q10 54 7 75',
  'M21 41 Q29 36 31 29 L31 39 L45 36 M16 50 Q36 50 54 46',
  'M30 38 C32 56 28 67 19 76 M32 55 Q41 68 52 74 M32 48 L37 74',
].join(' ')
const yi = 'M20 5 C25 15 45 21 42 34 C41 47 11 55 19 68 Q22 75 30 78'
const zuo = 'M16 6 Q11 19 8 21 Q25 25 49 21 M23 24 Q29 29 29 39 Q32 64 28 78 M30 36 Q37 40 46 35 L43 27 M30 48 Q35 52 43 51'
const chi = [
  'M8 38 C5 19 10 10 18 13 Q23 19 21 38 Q16 42 8 38Z M12 26 L17 26',
  'M35 4 Q41 15 40 21 L29 19 M39 19 L53 16 M34 10L47 9',
  'M30 24 C43 35 42 57 38 69 L33 77 M52 28 C49 47 48 62 54 78',
  'M27 38 Q31 43 38 40 M24 49 Q29 57 38 51',
].join(' ')
const gong = 'M29 3Q30 9 34 11 Q58 17 53 32 L50 75 M30 11 C13 12 7 19 8 34 L11 78 M33 22 C14 21 16 42 30 41 C45 39 45 22 33 22 M30 49 C12 51 16 69 29 69 C44 70 48 46 30 49'
const zhi = 'M11 4L3 19 M16 22L3 42 M10 34L10 76 M24 9L23 21H40L42 8 M32 4L32 20 M20 33L43 29 M32 35L32 65 M23 47L25 65 M19 70L42 62 M52 6Q50 22 43 34 M49 23L60 21 M56 25Q57 54 40 78 M46 36Q49 62 61 73'
function wire(d,x,y,w,h) {
  return group(`translate(${x} ${y}) scale(${w/60} ${h/82})`,stroke(d,3.95,142)+stroke(d,2.3,255))
}
const dedication = [zeng,hou,yi,zuo,chi].map((d,i)=>wire(d,480-i*.85+(i%2),85+i*87,40+i*1.7,74)).join('')
const gold = dedication + wire(gong,486,689,28,44) + wire(zhi,738,698,25,40) + wire(zeng,739,744,23,39)

async function raster(file, drawing, size, depth) {
  const svg=`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${size*2}" height="${size*2}" viewBox="0 0 1000 1000" stroke-linejoin="round" stroke-linecap="round"><defs>${tile}</defs><rect width="1000" height="1000" fill="${gray(depth ? 45 : 0)}"/>${drawing}</svg>`
  const values=await sharp(Buffer.from(svg)).grayscale().resize(size,size).raw().toBuffer()
  const raw={ width:size, height:size, channels:1 }
  const map = () => sharp(values,{raw}).grayscale()
  if(depth){
    // Rounded foundry edges at three scales. Keep the map monochrome so
    // no colour error can turn into a normal discontinuity after packing.
    const fine=await map().blur(.94).raw().toBuffer()
    const wide=await map().blur(3.4).raw().toBuffer()
    for(let i=0;i<values.length;i++)values[i]=Math.round(.13*values[i]+.51*fine[i]+.36*wide[i])
  }
  await map().webp({quality:depth?94:98,effort:6}).toFile(art+'/'+file+'.webp')
}

await raster('cast-height',faceRelief,1792,true)
await raster('gold-mask',gold,1792,false)

