import { clamp, HEAT, ramp, ROOM, S, SMOKE, STRIDE, T } from './grid'
import { projectPoint } from '../fields'
import { CrossSection } from './section'
import { Raster } from './raster'
import type { SurfaceConstructor } from './render'

/** Last-resort renderer: project the live 3D cells into a software depth
 * buffer. A footprint depends on each voxel's distance and size. Emission
 * is accumulated before tone mapping. Camera, probes and time still work. */
export const createCanvas: SurfaceConstructor = (canvas, grid) => {
  const ctx = canvas.getContext('2d', { alpha: false })
  if (!ctx) throw new Error('Canvas unavailable')
  const sheet = document.createElement('canvas')
  const brush = sheet.getContext('2d', { alpha: false })!
  const cross = new CrossSection()
  const base = new Raster(grid)
  let image: ImageData, cut: ImageData | undefined
  let lightMap = new Float32Array(0)
  const { n, h, dx, plane, edge } = grid

  return {
    draw(frame, { camera, blue, slice, light, embers, drift }) {
      const downsample = Math.min(1, Math.sqrt(174000 / (canvas.width * canvas.height)))
      const width = Math.max(1,Math.round(canvas.width*downsample))
      const height = Math.max(1,Math.round(canvas.height*downsample))
      if (!image || width !== sheet.width || height !== sheet.height) {
        sheet.width = width
        sheet.height = height
        image = brush.createImageData(width,height)
        lightMap = new Float32Array(width*height*3)
      }
      base.prepare(camera,slice,width,height)
      if (slice.enabled && cross.paint(grid,frame.field,frame.time,slice)) {
        cut = cross.map.getContext('2d')!.getImageData(0,0,cross.map.width,cross.map.height)
      }
      const { depth, materials } = base
      const { right, up, fwd, pos: eye } = camera
      const focal = height*.5 / Math.tan(camera.fovY*.5)
      const { field } = frame
      lightMap.fill(0)
      for (let i = 0, j = 0; i < grid.length; i++, j += STRIDE) {
        if (edge[i] < .04) continue
        const temp = ROOM + field[j+T]*edge[i]
        if (temp < 580 && field[j+SMOKE] < .003) continue
        const wx = (i%n+.5)*dx-.6, wy = (Math.floor(i/n)%h+.5)*dx
        const wz = (Math.floor(i/plane)+.5)*dx-.6
        if (slice.enabled && slice.cut && (slice.horizontal ? wy>slice.offset :
          (wz-slice.offset)*(eye[2]-slice.offset)>0)) continue
        const u = (wx-drift[0])*19, v = (wy-drift[1])*10.5, w = (wz-drift[2])*21
        const bend = .012 + .018*ramp(.12,.55,wy)
        const roll = Math.sin(u*.58 + v*1.3 + Math.sin(w*.54))
        const x = wx-eye[0] + bend*(roll+.23*Math.sin(2.4*v+w))
        const y = wy-eye[1] + .31*bend*Math.sin(u+v)
        const z = wz-eye[2] + bend*(Math.cos(w*.61+v*1.37) + .26*Math.cos(u+v+w*1.4))
        const d = x*fwd[0]+y*fwd[1]+z*fwd[2]
        if (d < .05) continue
        const soot = field[j+S]*edge[i]
        const eta = Math.min(8,Math.exp((temp-1210)*.0067))
        const ripple = Math.sin(u + w + v*.93 + roll*1.37) + .4*Math.cos(u+v*2.7)
        const fire = ramp(860,1130,temp) * dx * 92 * soot * eta * (.98 + .47*ripple)
        const reaction = dx*field[j+HEAT]*.000021 * (blue ? 40 : 1) * Math.exp(-soot*11)
        const smoke = Math.min(.012,field[j+SMOKE]*.47)*edge[i]
        if (fire+reaction+smoke<.002) continue
        const radius = Math.min(50,Math.max(1.5,1.48*dx*focal/d))
        const inv = 1/(radius*radius)
        const sx = width*.5+(x*right[0]+y*right[1]+z*right[2])*focal/d
        const sy = height*.5-(x*up[0]+y*up[1]+z*up[2])*focal/d
        const left = Math.max(0,Math.ceil(sx-radius)), top = Math.max(0,Math.ceil(sy-radius))
        const rightEdge = Math.min(width-1,Math.floor(sx+radius)), bottom = Math.min(height-1,Math.floor(sy+radius))
        for (let b=top; b<=bottom; b++) {
          const v = (sy-b)*(sy-b)
          for (let a=left; a<=rightEdge; a++) {
            const k = b*width+a
            if (d>depth[k]+.01) continue
            const m = 1 - ((sx-a)*(sx-a)+v)*inv
            if (m<=0) continue
            const weight = m*m*m
            lightMap[k*3] += fire*weight
            lightMap[k*3+1] += reaction*weight
            lightMap[k*3+2] += smoke*weight
          }
        }
      }

      const warm = Math.sqrt(light), char = Math.sqrt(embers)
      const pixels = image.data
      for (let i=0,k=0,p=0; i<depth.length; i++, k+=4, p+=3) {
        const d = depth[i], mix = d===Infinity ? 0 : materials[k+3]
        const a = materials[k]*warm*mix, b = materials[k+1]*char*mix
        const ambient = materials[k+2]*mix+9*(1-mix)
        const fire = lightMap[p], root = lightMap[p+1], smoke = Math.min(18,lightMap[p+2]*200)
        pixels[k] = a*1.21+b+ambient*.69 + 283*fire/(.43+fire) + 48*root/(1+root) + smoke
        pixels[k+1] = a*.67+b*.39+ambient*.86 + 277*fire/(1.96+fire) + 115*root/(1+root) + smoke
        pixels[k+2] = a*.37+b*.11+ambient*1.3 + 253*fire/(9.36+fire) + 212*root/(.6+root) + smoke
        pixels[k+3] = 255
        const q = base.plane[i]
        if (q >= 0 && cut) {
          const alpha = slice.opacity*cut.data[q+3]/255
          for(let c=0;c<3;c++) pixels[k+c] += (cut.data[q+c]-pixels[k+c])*alpha
        }
      }
      brush.putImageData(image,0,0)
      ctx.drawImage(sheet,0,0,canvas.width,canvas.height)
      const aspect = canvas.width / canvas.height
      ctx.globalCompositeOperation = 'lighter'
      ctx.lineCap = 'round'
      ctx.lineWidth = Math.max(.86,canvas.height*.0013)
      for (const s of frame.sparks) {
        if (slice.enabled && slice.cut && (slice.horizontal ? s.y > slice.offset :
          (s.z-slice.offset)*(eye[2]-slice.offset)>0)) continue
        const a = projectPoint(camera,[s.x,s.y,s.z],aspect)
        const b = projectPoint(camera,[s.x-.013*s.u,s.y-.013*s.v,s.z-.013*s.w],aspect)
        if(!a || !b) continue
        const p = Math.floor(a[1]*height)*width + Math.floor(a[0]*width)
        const d = (s.x-eye[0])*fwd[0]+(s.y-eye[1])*fwd[1]+(s.z-eye[2])*fwd[2]
        if(d>depth[p]) continue
        ctx.strokeStyle = 'rgba(255,152,47,' + clamp((s.temperature-690)/1110) + ')'
        ctx.beginPath()
        ctx.moveTo(a[0]*canvas.width,a[1]*canvas.height)
        ctx.lineTo(b[0]*canvas.width,b[1]*canvas.height)
        ctx.stroke()
      }
      ctx.globalCompositeOperation = 'source-over'
    },
    dispose() { sheet.width = 0; cross.map.width = 0 },
  }
}
