import * as T from 'three'

/** A single spray of needles on a drooping bough. The alpha coverage is
 * mipmapped, so the fine silhouette turns into soft shade at a distance.
 * Use a CPU raster here so this is also reproducible without a DOM. */
export function firSpray() {
  const n=256
  const pixels=new Uint8Array(n*n*4)
  let seed=8241
  function next() {
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    return seed/4294967296
  }
  function blade(ax:number,ay:number,bx:number,by:number,r:number,tone:number) {
    const dx=bx-ax,dy=by-ay,count=Math.max(1,Math.ceil(Math.hypot(dx,dy)))
    for(let i=0;i<=count;i++) {
      const t=i/count
      const x=ax+t*dx,y=ay+t*dy,w=r*(1-.56*t)
      for(let k=Math.max(0,Math.floor(y-w));k<Math.min(n,y+w);k++) {
        for(let j=Math.max(0,Math.floor(x-w));j<Math.min(n,x+w);j++) {
          if((j-x)**2+(k-y)**2>w*w)continue
          const index=(k*n+j)*4
          const v=tone*(.7+.3*t)
          pixels[index]=v
          pixels[index+1]=v
          pixels[index+2]=v
          pixels[index+3]=255
        }
      }
    }
  }
  blade(128,-6,128,258,10,136)
  for(let i=0;i<20;i++) {
    const side=i%2?1:-1
    const a=Math.min(.88,i/22+.026*next())
    const len=(1-.73*a*a)*(.54+.46*next())
    const x=128+side*90*len,y=205*a+5
    const b=Math.min(247,y+(52+54*next())*len)
    const shade=194+next()*58
    blade(128,y,x,b,7,shade*.83)
    for(let j=0;j<12;j++) {
      const s=(j+.4*next())/13
      const u=128+(x-128)*s,v=y+(b-y)*s
      const f=(.59+.55*next())*(1-.43*s)*len
      const tipX=u+side*(j%2?23:46)*f,tipY=v+(j%2?48:-8)*f
      blade(u,v,tipX,tipY,3.1,shade)
      for(let k=0;k<8;k++) {
        const t=next()
        const l=u+(tipX-u)*t,m=v+(tipY-v)*t
        blade(l,m,l+side*f*(3+11*next()),m+f*(next()*23-7),1.35,shade)
      }
    }
  }
  const map=new T.DataTexture(pixels,n,n)
  map.generateMipmaps=true
  map.minFilter=T.LinearMipmapLinearFilter
  map.magFilter=T.LinearFilter
  map.needsUpdate=true
  return map
}
