import type { Camera, Slice } from '../fields'
import { clamp, type Grid } from './grid'
import { buildHearth, FLOATS_PER_VERTEX } from './hearth'

/** Software depth buffer used only if neither 3D API is available. The
 * opaque scene and the perspective map of the probe plane are cached until
 * the view or the cutting plane changes. */
export class Raster {
  readonly mesh: ReturnType<typeof buildHearth>
  private readonly positions: Float32Array
  depth = new Float32Array(0)
  materials = new Float32Array(0)
  plane = new Int32Array(0)
  private stamp = ''

  constructor(grid: Grid) {
    this.mesh = buildHearth(grid.hearth)
    this.positions = new Float32Array(this.mesh.vertices.length / FLOATS_PER_VERTEX * 3)
  }

  prepare(camera: Camera, slice: Slice, width: number, height: number) {
    const { pos: eye, right, up, fwd } = camera
    const key = [width, height, ...eye, ...fwd, camera.fovY, slice.enabled, slice.offset, slice.cut, slice.horizontal].join(',')
    if (key === this.stamp) return
    this.stamp = key
    const length = width * height
    if (this.depth.length !== length) {
      this.depth = new Float32Array(length)
      this.materials = new Float32Array(length * 4)
      this.plane = new Int32Array(length)
    }
    const { depth, positions: pos, materials, plane } = this
    depth.fill(Infinity)
    plane.fill(-1)
    const { vertices: v, indices } = this.mesh
    const focal = .5 * height / Math.tan(camera.fovY * .5)
    const noise = (i: number) => (Math.imul((Math.imul(i + 71, 0x659873b3) >>> 1) ^ i, 0x45d9f3b) >>> 0) / 4294967296
    for (let i = 0, j = 0; i < v.length; i += FLOATS_PER_VERTEX) {
      const x = v[i] - eye[0], y = v[i + 1] - eye[1], z = v[i + 2] - eye[2]
      const d = x*fwd[0] + y*fwd[1] + z*fwd[2]
      pos[j++] = width * .5 + (x*right[0] + y*right[1] + z*right[2]) * focal / d
      pos[j++] = height * .5 - (x*up[0] + y*up[1] + z*up[2]) * focal / d
      pos[j++] = d
    }
    for (let j = 0; j < indices.length; j += 3) {
      const a = indices[j]*3, b = indices[j+1]*3, c = indices[j+2]*3
      if (pos[a+2] <= .01 || pos[b+2] <= .01 || pos[c+2] <= .01) continue
      const x0 = pos[a], y0 = pos[a+1]
      const u = pos[b]-x0, w = pos[c]-x0, r = pos[b+1]-y0, t = pos[c+1]-y0
      const det = u*t - w*r
      if (Math.abs(det) < .01) continue
      const left = Math.max(0,Math.ceil(x0 + Math.min(0,u,w)))
      const right = Math.min(width-1,Math.floor(x0 + Math.max(0,u,w)))
      const top = Math.max(0,Math.ceil(y0 + Math.min(0,r,t)))
      const bottom = Math.min(height-1,Math.floor(y0 + Math.max(0,r,t)))
      if (left > right || top > bottom) continue
      const i = indices[j] * FLOATS_PER_VERTEX
      const kind = Math.floor(v[i+9]), salt = v[i+9] - kind
      const x = v[i], y = v[i+1], z = v[i+2]
      if (slice.enabled && slice.cut && (kind === 1 || kind === 2 || kind === 4) &&
        (slice.horizontal ? y > slice.offset : (eye[2]-slice.offset)*(z-slice.offset)>0)) continue
      const dist = Math.hypot(x,z)
      const facing = clamp((-x*v[i+3]+(.31-y)*v[i+4]-z*v[i+5]) / Math.hypot(x,.31-y,z))
      const shadow = kind === 0 || kind === 5 ? .04 + .96*v[i+11] : 1
      const ao = kind === 1 ? 1 : v[i+10]
      const albedo = [.56,.44,.8,.35+.6*salt,.15,.5][kind]
      const warm = 54 * Math.sqrt((.04+facing) * albedo * shadow * ao / (.07 + dist*dist))
      const ambient = 6 + (kind === 0 ? 12 : 19) * albedo * ao * (.6+.4*v[i+4])
      const hot = clamp((.37-dist)*4)
      const char = kind === 1 ? hot * (noise(i)**4*148 + 13) : kind === 4 ? hot * (32+164*salt) : 0
      for (let py=top; py<=bottom; py++) for (let px=left; px<=right; px++) {
        const l = ((px-x0)*t - (py-y0)*w)/det
        const m = ((py-y0)*u - (px-x0)*r)/det
        if (l<-.0001 || m<-.0001 || l+m>1.0001) continue
        const k = py*width+px
        const d = pos[a+2]*(1-l-m) + pos[b+2]*l + pos[c+2]*m
        if (d>=depth[k]) continue
        depth[k]=d
        const grain = .73+.47*noise(k + i)
        materials[4*k] = warm*grain
        materials[4*k+1] = char*grain
        materials[4*k+2] = ambient*grain
        materials[4*k+3] = clamp(1-(d-2.3)*.46,.06,1)
      }
    }

    if (!slice.enabled) return
    const dim = slice.horizontal ? 1 : 2, rows = slice.horizontal ? 480 : 720
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      const s = (x - width*.5) / focal, t = (height*.5 - y) / focal
      const ray = (i: number) => fwd[i] + camera.right[i]*s + up[i]*t
      const d = (slice.offset - eye[dim]) / ray(dim)
      if (!(d > 0)) continue
      const u = (eye[0] + d*ray(0) + .6)*400
      const v = slice.horizontal ? (eye[2]+d*ray(2)+.6)*400 : (1.8-eye[1]-d*ray(1))*400
      if (u>=0 && u<480 && v>=0 && v<rows) plane[y*width+x] = (Math.floor(v)*480 + Math.floor(u))*4
    }
  }
}
