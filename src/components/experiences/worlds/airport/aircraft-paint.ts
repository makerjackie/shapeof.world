import * as THREE from 'three'
import { ARC, HALF, LENGTH, RZ, rad, sides, hatches, type Face, type Pair } from './aircraft-shapes'

export const liveries = [
  { dark: 0x073d54, sea: 0x087689, trim: 0xf4ae42, name: 'BAY AIR' },
  { dark: 0x74263a, sea: 0xc54046, trim: 0xffb175, name: 'REDWOOD' },
  { dark: 0x1e3971, sea: 0x2c67c3, trim: 0x78d7e2, name: 'AERIS' },
  { dark: 0x273d36, sea: 0x258575, trim: 0xf1ce79, name: 'PINE' },
  { dark: 0x433860, sea: 0x826e9f, trim: 0xe6c18b, name: 'MIRRA' },
]
export type Livery = typeof liveries[number]
const hex = (colour: number) => '#' + colour.toString(16).padStart(6,'0')
type Ctx = CanvasRenderingContext2D

function texture(w: number, h: number, paint: (c: Ctx) => void) {
  const canvas = document.createElement('canvas')
  canvas.width=w
  canvas.height=h
  const c = canvas.getContext('2d')
  if (c) paint(c)
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 8
  return map
}

function bird(c: Ctx, x: number, y: number, size: number, trim: string) {
  c.save()
  c.translate(x,y)
  c.scale(size,size)
  c.fillStyle=trim
  c.beginPath()
  c.moveTo(.48,-.18)
  c.bezierCurveTo(.04,-.10,-.21,.27,-.60,.29)
  c.bezierCurveTo(-.21,.39,.11,.01,.45,-.10)
  c.lineTo(.59,-.09)
  c.lineTo(.52,-.15)
  c.closePath()
  c.fill()
  c.beginPath()
  c.moveTo(.19,-.084)
  c.bezierCurveTo(-.02,-.08,-.24,-.30,-.57,-.58)
  c.bezierCurveTo(-.43,-.28,-.34,-.10,-.15,.10)
  c.lineTo(-.03,.025)
  c.closePath()
  c.fill()
  c.beginPath()
  c.moveTo(.015,.13)
  c.bezierCurveTo(-.13,.22,-.30,.32,-.52,.35)
  c.bezierCurveTo(-.25,.38,-.08,.39,.27,.45)
  c.bezierCurveTo(.16,.37,.095,.25,.015,.13)
  c.fill()
  c.restore()
}

function round(c: Ctx, x: number, y: number, w: number, h: number, r: number) {
  c.beginPath()
  c.roundRect(x-w/2,y-h/2,w,h,r)
}

function portal(c: Ctx, x: number, sill: number, w: number, h: number, cargo: boolean, exit = false) {
  const top = -rad(sill+h)*RZ, bottom = -rad(sill)*RZ, y=(bottom+top)/2
  const height = bottom-top
  c.save()
  c.translate(x,y)
  round(c,0,0,w,height,Math.min(.135,w*.21))
  c.strokeStyle=cargo?'#73868b':'#8e9aa2'
  c.lineWidth=.055
  c.stroke()
  c.lineWidth=.019
  c.strokeStyle='#324758'
  c.stroke()
  if(!exit) {
    round(c,0,.006,w-.065,height-.069,.106)
    c.lineWidth=.022
    c.strokeStyle='rgba(246,249,244,.92)'
    c.stroke()
  }
  if (!cargo) {
    const wy = -rad(4.32)*RZ-y
    round(c, 0,wy,.204,.304,.097)
    c.fillStyle='#334453'
    c.fill()
    c.lineWidth=.023
    c.strokeStyle='#d1d6d7'
    c.stroke()
    c.fillStyle='#25303c'
    c.fillRect(-.074,wy-.06,.148,.08)
    c.fillStyle='#e03e26'
    c.fillRect(-.088,-height*.4,.176,.042)
    c.fillRect(-w*.36,wy+.24,.037,.138)
    c.fillStyle='#b2bdc4'
    c.fillRect(-w*.21,height*.31,w*.42,.049)
    if (!exit) {
      round(c,.069,.232,.295,.108,.038)
      c.fillStyle='#aab4b5'
      c.fill()
      c.fillStyle='#495257'
      c.fillRect(-.041,.21,.226,.037)
      c.fillStyle='#f2eee4'
      c.fillRect(-.041,.21,.226,.019)
      c.strokeStyle='#cf5949'
      c.lineWidth=.014
      c.beginPath()
      c.arc(.098,.19,.138,-Math.PI*.54,.037)
      c.stroke()
      c.fillStyle='#d03825'
      c.fillRect(.181,.042,.086,.024)
      c.fillStyle='#59666d'
      for(let i=0;i<3;i++) c.fillRect(-.307,.262+i*.028,.117,.011)
      for(const sign of sides) {
        c.fillStyle='#ced5d7'
        c.fillRect(w*.47, sign*.68, .093, .091)
        c.fillStyle='#8696a0'
        c.fillRect(w*.46,sign*.68,.018,.092)
      }
    }
  } else {
    for (const sign of sides) {
      c.fillStyle='#2e434f'
      c.fillRect(sign*.63-.07,.37,.14,.036)
      c.fillStyle='#d9dfe2'
      c.fillRect(sign*.63-.056,.40,.115,.018)
    }
    c.fillStyle='#d53a1c'
    c.fillRect(-.123,.43,.246,.045)
    c.fillStyle='#b7c7c6'
    c.fillRect(-.056,.17,.112,.234)
  }
  c.restore()
}

function paintSide(c: Ctx, l: Livery, s: Face, high: boolean) {
  const dark=hex(l.dark), sea=hex(l.sea), gold=hex(l.trim)
  c.fillStyle='#f8f9f7'
  c.fillRect(-HALF,-ARC/2,LENGTH,ARC)

  // The low sweep climbs from the radome around the APU and up onto the fin.
  c.beginPath()
  c.moveTo(15.68,3.18)
  c.bezierCurveTo(9.9,2.12,1.28,1.99,-5.72,1.0)
  c.bezierCurveTo(-13.3,-.03,-12.9,-1.1,-16.23,-3.2)
  c.lineTo(-19,-3.2)
  c.lineTo(-19,3.2)
  c.lineTo(15.68,3.2)
  c.closePath()
  c.fillStyle=dark
  c.fill()
  c.beginPath()
  c.moveTo(15.42,3.11)
  c.bezierCurveTo(8.4,1.84,0,1.76,-6.41,.79)
  c.bezierCurveTo(-10.2,.21,-12.52,-.74,-15.92,-3.14)
  c.lineTo(-17.6,-3.14)
  c.bezierCurveTo(-12.24,.36,-10.92,.41,-6.46,1.2)
  c.bezierCurveTo(3.9,2.57,10.2,2.16,15.42,3.11)
  c.fillStyle=sea
  c.fill()
  c.beginPath()
  c.moveTo(15.1,3.08)
  c.bezierCurveTo(5.56,1.3,-9.7,1.89,-15.49,-3.14)
  c.bezierCurveTo(-10.04,.72,4.63,1.26,15.1,3.08)
  c.fillStyle=gold
  c.fill()
  c.beginPath()
  c.moveTo(-17.94,-3.11)
  c.bezierCurveTo(-17.32,-1.36,-16.26,-.56,-14.27,-.23)
  c.bezierCurveTo(-17.51,-.37,-18.78,-1.93,-18.8,-3.11)
  c.fillStyle=gold
  c.fill()

  if(high) {
    // Fine barrel joins and fasteners are baked into the cylindrical paint atlas.
    c.strokeStyle='rgba(22,52,63,.14)'
    c.lineWidth=.009
    for(const x of [-17.9,-16.5,-14.38,-12.82,-11.56,-9.46,-7.33,-5.2,-2.54,.65,3.85,6.5,9.15,11.25,13.03,14.48,15.82,17.25]) {
      c.beginPath()
      c.moveTo(x,-3.1)
      c.lineTo(x,3.1)
      c.stroke()
      c.fillStyle='rgba(55,85,91,.29)'
      for(let a=-2.85; a<2.85; a+=.093) c.fillRect(x+.019,a,.011,.011)
    }
    for(const y of [-2.38,-1.26,-.538,.57,2.36]) {
      c.beginPath()
      c.moveTo(-14.33,y)
      c.lineTo(14.32,y)
      c.stroke()
    }
    c.fillStyle='#79929c'
    for(let i=0; i<39; i++) c.fillRect(-14.47+i*.031,.94,.018,.34)
    for(let i=0; i<3; i++) {
      round(c,15.35+i*.37,.51,.275,.435,.043)
      c.strokeStyle='#b3bfc2'
      c.lineWidth=.012
      c.stroke()
    }
    // The nonmetallic radome has its own finish and lightning diverter strips.
    c.save()
    c.beginPath()
    c.moveTo(17.62,-3.12)
    c.bezierCurveTo(17.30,-1.46,17.28,1.44,17.53,3.12)
    c.lineTo(18.83,3.12)
    c.lineTo(18.83,-3.12)
    c.closePath()
    const composite=c.createLinearGradient(17.32,0,18.8,0)
    composite.addColorStop(0,'#f4f6f3')
    composite.addColorStop(.75,'#eff2ef')
    composite.addColorStop(1,'#ecefe9')
    c.fillStyle=composite
    c.fill()
    c.strokeStyle='rgba(63,87,103,.46)'
    c.lineWidth=.014
    c.stroke()
    c.clip()
    c.strokeStyle='rgba(86,115,128,.37)'
    c.lineWidth=.01
    for(const t of [-2.41,-1.51,-.329,.867,2.16]) {
      c.beginPath()
      c.moveTo(17.27,t)
      c.lineTo(18.58,t)
      c.stroke()
    }
    c.restore()
    // Faint dirt lines track inspection-panel lips and the wing fairing.
    c.save()
    c.translate(1.815,1.06)
    c.scale(4.913,.783)
    const shade=c.createRadialGradient(0,0,.185,0,0,1)
    shade.addColorStop(0,'rgba(31,50,59,.49)')
    shade.addColorStop(.63,'rgba(41,67,75,.16)')
    shade.addColorStop(1,'rgba(47,67,77,0)')
    c.fillStyle=shade
    c.fillRect(-1,-1,2,2)
    c.restore()
    for(const x of [15.52,15.87,16.27]) {
      c.fillStyle='#929fa5'
      c.fillRect(x,.30,.043,.025)
      c.fillRect(x,.73,.043,.025)
      c.fillStyle='#c34d42'
      c.fillRect(x-.055,.831,.139,.018)
    }
  }

  // The text reads normally on either side even though the painted sweep is mirrored.
  c.save()
  c.translate(8.55,-1.77)
  c.scale(s,1)
  c.transform(1,0,-.19,1,0,0)
  c.fillStyle=dark
  c.font='900 100px Arial, sans-serif'
  c.textAlign='center'
  c.textBaseline='middle'
  const measured=c.measureText(l.name).width || 385
  c.scale((l.name.length > 7 ? 6.66 : 5.96)/measured,.0137)
  c.fillText(l.name,0,3)
  c.restore()
  bird(c,12.464,-1.765,1.19,gold)
  c.save()
  c.translate(-8.41,-1.46)
  c.scale(s,.98)
  c.fillStyle='#304654'
  c.textAlign='center'
  c.textBaseline='middle'
  c.font='600 32px Arial, sans-serif'
  c.scale(.009,.009)
  c.fillText(high ? 'BY-8236' : '',0,0)
  c.restore()
  c.fillStyle=dark
  c.fillRect(-9.93,-1.54,.44,.118)
  c.fillStyle=gold
  c.fillRect(-9.93,-1.43,.44,.075)
  if(high) {
    for(const sgn of sides) {
      const x = sgn > 0 ? 15.2 : -13.35
      c.fillStyle='#9faeb7'
      c.fillRect(x,.012,.48,.042)
      c.fillStyle='#c64535'
      c.fillRect(x+.067,.094,.314,.030)
    }
  }

  // Passenger windows: enamelled frame, rubber seal, dark reveal, staggered sun shades.
  const wy=-rad(4.32)*RZ
  const glazing = c.createLinearGradient(0,wy-.188,0,wy+.188)
  glazing.addColorStop(0,'#172332')
  glazing.addColorStop(.41,'#192c39')
  glazing.addColorStop(.63,'#304857')
  glazing.addColorStop(1,'#66808d')
  for(let i=0; i<=40; i++) {
    const x=12.02-i*.533
    if(Math.abs(4.37-x)<.46 || Math.abs(3.52-x)<.46 || i===13) continue
    round(c,x,wy,.308,.447,.141)
    c.fillStyle='#a9b4b9'
    c.fill()
    round(c,x,wy+.011,.272,.40,.13)
    c.fillStyle='#ebeeeb'
    c.fill()
    round(c,x,wy+.005,.227,.347,.109)
    c.fillStyle=glazing
    c.fill()
    c.save()
    c.clip()
    c.fillStyle='rgba(181,217,236,.35)'
    c.fillRect(x-.095,wy+.085,.19,.024)
    if ((i+3*s)%9===0 || (i+2*s)%17===0) {
      c.fillStyle='#bac4c5'
      c.fillRect(x-.114,wy-.188,.23,(i%2 ? .13 : .28))
    } else if ((i+2*s)%5===0) {
      c.fillStyle='rgba(255,198,127,.6)'
      c.fillRect(x-.087,wy+.015,.17,.047)
    }
    c.restore()
  }
  portal(c,4.37,3.88,.54,.96,false,true)
  portal(c,3.52,3.88,.54,.96,false,true)
  for(const d of hatches) {
    if(d.side===s) portal(c,d.x,d.y,d.width,d.height,d.cargo)
  }
  if(s===-1) portal(c,-10.73,3.45,.81,1.85,false)
  if(s===1) portal(c,-7.49,2.15,.95,.89,true)
}

/** Arc-length mapping keeps markings aligned on opening doors and on the curved fuselage. */
export function paintUV(x: number, t: number, s: Face): Pair {
  return [.5 + x*s/LENGTH, (s===1 ? .75 : .25) + t/(Math.PI*2)]
}

export function fuselageMap(l: Livery, high: boolean) {
  const w = high ? 3072 : 768, h = high ? 512 : 128
  return texture(w,h*2,c => {
    for(const s of sides) {
      c.save()
      c.translate(w/2,h*(s===1 ? .5 : 1.5))
      c.scale(w*s/LENGTH,h/ARC)
      c.beginPath()
      c.rect(-HALF,-ARC/2,LENGTH,ARC)
      c.clip()
      paintSide(c,l,s,high)
      c.restore()
    }
  })
}

export function tailMap(l: Livery, high: boolean) {
  const size=high ? 768 : 192
  return texture(size,size,c=>{
    c.scale(size,size)
    const g=c.createLinearGradient(.88,0,.43,.94)
    g.addColorStop(0,hex(l.sea))
    g.addColorStop(.77,hex(l.dark))
    c.fillStyle=g
    c.fillRect(0,0,1,1)
    c.beginPath()
    c.moveTo(0,.51)
    c.bezierCurveTo(.09,.68,.41,.85,.86,1)
    c.lineTo(.71,1)
    c.bezierCurveTo(.33,.85,.09,.72,0,.68)
    c.fillStyle=hex(l.sea)
    c.fill()
    c.beginPath()
    c.moveTo(0,.03)
    c.lineTo(.36,0)
    c.lineTo(.36,.035)
    c.lineTo(0,.072)
    c.fillStyle=hex(l.trim)
    c.fill()
    bird(c,.305,.455,.403,hex(l.trim))
    c.lineWidth=.0027
    c.strokeStyle='rgba(10,30,44,.66)'
    c.beginPath()
    c.moveTo(.099,0)
    c.lineTo(.238,1)
    c.stroke()
    c.lineWidth=.0017
    c.strokeStyle='rgba(192,213,220,.56)'
    c.beginPath()
    c.moveTo(.101,0)
    c.lineTo(.241,1)
    c.stroke()
    c.fillStyle='#142c34'
    for (let i=1; i<6; i++) c.fillRect(.093+i*.02,.138*i,.023,.009)
    c.fillStyle='rgba(8,32,40,.28)'
    for (let i=1; i<6; i++) c.fillRect(.11+i*.016,.145*i,1,.0018)
  })
}
