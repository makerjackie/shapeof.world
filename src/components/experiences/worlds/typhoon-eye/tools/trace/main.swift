import Foundation
import Metal
import simd

struct Cfg {
  var cam = SIMD4<Float>(), right = SIMD4<Float>(), up = SIMD4<Float>(), fwd = SIMD4<Float>(),
    sun = SIMD4<Float>(), a = SIMD4<Float>()
  var dim = SIMD4<UInt32>(), tile = SIMD4<UInt32>()
  var b = SIMD4<Float>(), c = SIMD4<Float>()
}
let args = CommandLine.arguments
guard args.count == 3 else { fatalError("usage: trace <source directory> <settings.json>") }
let dir = args[1]
let job =
  try! JSONSerialization.jsonObject(with: Data(contentsOf: URL(fileURLWithPath: args[2])))
  as! [String: Any]
func f(_ k: String, _ d: Double) -> Float { Float((job[k] as? NSNumber)?.doubleValue ?? d) }
func v(_ k: String, _ d: [Double]) -> SIMD3<Float> {
  let a = (job[k] as? [NSNumber])?.map { $0.doubleValue } ?? d
  return SIMD3(Float(a[0]), Float(a[1]), Float(a[2]))
}
let dev = MTLCreateSystemDefaultDevice()!
let q = dev.makeCommandQueue()!
func src(_ n: String) -> String { try! String(contentsOfFile: dir + "/" + n, encoding: .utf8) }
let field = (job["field"] as? String) ?? "field.metal"
let preset = (job["interior"] as? Bool ?? false) ? "#define INTERIOR 1\n" : ""
let code =
  preset + src("noise.metal")
  + src("tracer.metal").replacingOccurrences(of: "/*FIELD*/", with: src(field))
let opt = MTLCompileOptions()
opt.mathMode = .fast
let lib: MTLLibrary
do { lib = try dev.makeLibrary(source: code, options: opt) } catch {
  print(error)
  exit(2)
}
func pipe(_ n: String) -> MTLComputePipelineState {
  try! dev.makeComputePipelineState(function: lib.makeFunction(name: n)!)
}
func tex3(_ n: Int, _ fn: String) -> MTLTexture {
  let d = MTLTextureDescriptor()
  d.textureType = .type3D
  d.pixelFormat = .rgba16Float
  d.width = n
  d.height = n
  d.depth = n
  d.usage = [.shaderRead, .shaderWrite]
  d.storageMode = .private
  let t = dev.makeTexture(descriptor: d)!
  let cb = q.makeCommandBuffer()!
  let e = cb.makeComputeCommandEncoder()!
  let p = pipe(fn)
  e.setComputePipelineState(p)
  e.setTexture(t, index: 0)
  e.dispatchThreads(
    MTLSize(width: n, height: n, depth: n),
    threadsPerThreadgroup: MTLSize(width: 8, height: 8, depth: 4))
  e.endEncoding()
  cb.commit()
  cb.waitUntilCompleted()
  return t
}
let A = tex3(192, "bakeA")
let B = tex3(128, "bakeB")
let W = Int(f("w", 960))
let H = Int(f("h", 720))
let spp = Int(f("spp", 16))
var c = Cfg()
let cam = v("cam", [0, 2.5, 0])
let look = v("look", [0, 4, -10])
let fov = f("fov", 102)
let fw = simd_normalize(look - cam)
var rt = simd_normalize(simd_cross(fw, SIMD3<Float>(0, 1, 0)))
if !(rt.x.isFinite) { rt = SIMD3(1, 0, 0) }
var upv = simd_cross(rt, fw)
let roll = f("roll", 0) * Float.pi / 180
let r2 = rt * cos(roll) + upv * sin(roll)
upv = upv * cos(roll) - rt * sin(roll)
rt = r2
let th = tan(fov * Float.pi / 360)
c.cam = SIMD4(cam, 1)
c.fwd = SIMD4(fw, 0)
c.right = SIMD4(rt, th)
c.up = SIMD4(upv, th * Float(H) / Float(W))
if job["pano"] as? Bool ?? false {
  let w =
    (job["win"] as? [NSNumber])?.map { Float($0.doubleValue) * Float.pi / 180 } ?? [
      -Float.pi, Float.pi, Float.pi / 2, -Float.pi / 2,
    ]
  c.right = SIMD4(w[0], w[1], w[2], w[3])
}
let el = f("sunEl", 46) * Float.pi / 180
let az = f("sunAz", -90) * Float.pi / 180  // azimuth from north (-z) toward east (+x)
c.sun = SIMD4(cos(el) * sin(az), sin(el), -cos(el) * cos(az), 0)
c.a = SIMD4(f("dens", 1), f("g", 0.86), f("time", 0), f("far", 900))
c.b = SIMD4(f("sunE", 3.4), f("albedo", 1), f("skyAlt", Double(cam.y)), f("disc", 0))
c.c = SIMD4(f("haze", 0.012), f("hazeH", 1.2), f("airSun", 0.75), f("airAmb", 0.35))
c.dim = SIMD4(
  UInt32(W), UInt32(H), UInt32((job["pano"] as? Bool ?? false) ? 1 : 0), UInt32(f("bounces", 220)))
let sd = MTLTextureDescriptor.texture2DDescriptor(
  pixelFormat: .rgba16Float, width: 512, height: 256, mipmapped: false)
sd.usage = [.shaderRead, .shaderWrite]
let sk = dev.makeTexture(descriptor: sd)!
do {
  let cb = q.makeCommandBuffer()!
  let e = cb.makeComputeCommandEncoder()!
  e.setComputePipelineState(pipe("bakeSky"))
  e.setTexture(sk, index: 0)
  e.setBytes(&c, length: MemoryLayout<Cfg>.stride, index: 0)
  e.dispatchThreads(
    MTLSize(width: 512, height: 256, depth: 1),
    threadsPerThreadgroup: MTLSize(width: 8, height: 8, depth: 1))
  e.endEncoding()
  cb.commit()
  cb.waitUntilCompleted()
}
// optional map of the whole storm: raw float32 RGBA, square
func plate(_ key: String) -> MTLTexture {
  let n = Int(f(key + "N", 1))
  let d = MTLTextureDescriptor.texture2DDescriptor(
    pixelFormat: .rgba32Float, width: n, height: n, mipmapped: false)
  let t = dev.makeTexture(descriptor: d)!
  if let p = job[key] as? String {
    let raw = try! Data(contentsOf: URL(fileURLWithPath: p), options: .mappedIfSafe)
    raw.withUnsafeBytes {
      t.replace(
        region: MTLRegionMake2D(0, 0, n, n), mipmapLevel: 0, withBytes: $0.baseAddress!,
        bytesPerRow: n * 16)
    }
  }
  return t
}
let map = plate("map")
let map2 = plate("map2")
let out = dev.makeBuffer(length: W * H * 16, options: .storageModeShared)!
let dep = dev.makeBuffer(length: W * H * 8, options: .storageModeShared)!
let aux = dev.makeBuffer(length: W * H * 16, options: .storageModeShared)!
memset(aux.contents(), 0, W * H * 16)
memset(out.contents(), 0, W * H * 16)
memset(dep.contents(), 0, W * H * 8)
let op = job["out"] as! String
func save() {
  let cp = out.contents().bindMemory(to: Float.self, capacity: W * H * 4)
  let dp = dep.contents().bindMemory(to: Float.self, capacity: W * H * 2)
  FileManager.default.createFile(atPath: op + ".part", contents: nil)
  let fh = FileHandle(forWritingAtPath: op + ".part")!
  var row = [Float](repeating: 0, count: W * 4)
  for y in 0..<H {
    for x in 0..<W {
      let i = y * W + x
      let n = max(cp[i * 4 + 3], 1)
      row[x * 4] = cp[i * 4] / n
      row[x * 4 + 1] = cp[i * 4 + 1] / n
      row[x * 4 + 2] = cp[i * 4 + 2] / n
      row[x * 4 + 3] = dp[i * 2] / max(dp[i * 2 + 1], 1)
    }
    row.withUnsafeBytes { fh.write(Data($0)) }
  }
  try? fh.close()
  rename(op + ".part", op)
}
var saved = Date()
let ps = pipe("trace")
let tile = 128
let start = Date()
var seed = UInt32(f("seed", 1))
let total = ((W + tile - 1) / tile) * ((H + tile - 1) / tile)
let maxSec = Double(f("maxSec", 3000))
var last = Date()
var left = [Int](repeating: spp, count: total)
var pass = 0
while left.contains(where: { $0 > 0 }) {
  let give = max(1, min(4, spp / 8 + 1))
  var i = 0
  for y in stride(from: 0, to: H, by: tile) {
    for x in stride(from: 0, to: W, by: tile) {
      defer { i += 1 }
      if left[i] <= 0 { continue }
      let n = min(give, left[i])
      left[i] -= n
      c.tile = SIMD4(UInt32(x), UInt32(y), UInt32(n), seed)
      seed &+= 1
      let cb = q.makeCommandBuffer()!
      let e = cb.makeComputeCommandEncoder()!
      e.setComputePipelineState(ps)
      e.setBytes(&c, length: MemoryLayout<Cfg>.stride, index: 0)
      e.setBuffer(out, offset: 0, index: 1)
      e.setBuffer(dep, offset: 0, index: 2)
      e.setBuffer(aux, offset: 0, index: 3)
      e.setTexture(A, index: 0)
      e.setTexture(B, index: 1)
      e.setTexture(sk, index: 2)
      e.setTexture(map, index: 3)
      e.setTexture(map2, index: 4)
      e.dispatchThreads(
        MTLSize(width: tile, height: tile, depth: 1),
        threadsPerThreadgroup: MTLSize(width: 8, height: 8, depth: 1))
      e.endEncoding()
      cb.commit()
      cb.waitUntilCompleted()
      if let er = cb.error {
        print("gpu", er)
        exit(3)
      }
    }
  }
  pass += give
  if Date().timeIntervalSince(last) > 20 {
    last = Date()
    print("spp", pass, "/", spp, Int(Date().timeIntervalSince(start)), "s")
    fflush(stdout)
  }
  if Date().timeIntervalSince(saved) > 600 {
    saved = Date()
    save()
  }
  if Date().timeIntervalSince(start) > maxSec {
    print("time limit at", pass)
    break
  }
}
save()
do {
  let ap = aux.contents().bindMemory(to: Float.self, capacity: W * H * 4)
  let n = op.replacingOccurrences(of: ".bin", with: ".nrm")
  FileManager.default.createFile(atPath: n, contents: nil)
  let fh = FileHandle(forWritingAtPath: n)!
  var row = [Float](repeating: 0, count: W * 3)
  for y in 0..<H {
    for x in 0..<W {
      let i = (y * W + x) * 4
      let k = 1 / max(ap[i + 3], 1)
      row[x * 3] = ap[i] * k
      row[x * 3 + 1] = ap[i + 1] * k
      row[x * 3 + 2] = ap[i + 2] * k
    }
    row.withUnsafeBytes { fh.write(Data($0)) }
  }
  try? fh.close()
}
print("done", W, H, pass, "spp", String(format: "%.1f", Date().timeIntervalSince(start)), "s")
