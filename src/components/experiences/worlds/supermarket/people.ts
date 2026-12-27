import * as T from 'three'
import { basket, milkTray, plainCarton, produceBag, stockCart, trolley } from './people-carts'
import { contact, profile } from './people-geometry'
import {
  apron,
  cap,
  daypack,
  expression,
  forelock,
  glasses,
  hair,
  hand,
  headShape,
  shirt,
  shoe,
  sleeve,
} from './people-wardrobe'

export type PersonPose = {
  id: number
  role: 'shopper' | 'clerk' | 'stocker' | 'cashier'
  x: number
  z: number
  yaw: number
  phase: number
  walk: number
  reach: number
  /** A shelf beside the cart. The sign is in the person's local X coordinate. */
  reachSide?: -1 | 1
  load: number
  milk?: boolean
  cart: 'trolley' | 'basket' | 'stock' | 'none'
}

const colors = [
  0xcd5139, 0xf0aa2b, 0x5ba9bb, 0x7f86ae, 0xebd7b8, 0x3f7b9e, 0xe9926d, 0x597979, 0xb76083, 0x728b57, 0xa9d9d0,
  0x3a5971, 0xe5be6e, 0xde816f,
]
const fabric = [0x384856, 0x466887, 0x9f8669, 0x5e625e, 0x595269, 0x293743, 0xa48777, 0x678ba0]
const complexions = [0xf3b584, 0xc58157, 0xf2c09b, 0xc88866, 0x985d47, 0xf5ceaa, 0x8a4f39, 0xe5a177]
const hairColor = [0x352624, 0x392c31, 0x211f27, 0x68412f, 0xc09a62, 0x412b25, 0xaa6542, 0xc2bbb1]
const milky = 0xfff5df,
  dark = 0x243645,
  pine = 0x105544,
  white = 0xffffff
// Shorten the chassis to leave clearance in a 1.33 m queue slot. Compute
// the grip in the same frame so tall and short shoppers share the handle.
const cartDepth = 0.93,
  cartOffset = 0.03,
  gripZ = cartOffset + cartDepth * 0.42
const up = new T.Vector3(0, 1, 0)
const clamp = (x: number) => T.MathUtils.clamp(x, 0, 1)
const mix = T.MathUtils.lerp

// Stable across queue reordering, scrubbing and replay with a different plan.
function seed(id: number) {
  let h = Math.imul((id | 0) ^ 0x1b63d, 0x9e3779b1)
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b)
  return (h ^ (h >>> 13)) >>> 0
}

type Pool = { mesh: T.InstancedMesh; previous: Uint32Array; changed: boolean }

/** One instance pool per cut of clothing, body part or accessory, shared by
 * all people. Joint matrices are rebuilt from the sampled pose, never integrated. */
export function createPeople(capacity: number, milkSample?: T.InstancedMesh) {
  const group = new T.Group()
  group.name = 'Shoppers & crew'
  const matte = new T.MeshStandardMaterial({ roughness: 0.77 })
  const painted = new T.MeshStandardMaterial({ roughness: 0.68, vertexColors: true })
  const hardware = new T.MeshStandardMaterial({ roughness: 0.42, metalness: 0.22, vertexColors: true })
  const shadow = new T.MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  })
  const pools: Pool[] = []
  const max = Math.max(1, Math.floor(capacity))
  const palette = new Map<number, T.Color>()
  function pool(
    name: string,
    geometry: T.BufferGeometry,
    count: number,
    material: T.Material | T.Material[] = matte,
    casts = false,
  ) {
    const n = count * max
    const mesh = new T.InstancedMesh(geometry, material, n)
    mesh.name = name
    mesh.frustumCulled = false
    mesh.castShadow = casts
    mesh.receiveShadow = material !== shadow
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    mesh.instanceColor = new T.InstancedBufferAttribute(new Float32Array(n * 3), 3).setUsage(T.DynamicDrawUsage)
    mesh.count = 0
    group.add(mesh)
    const p = { mesh, previous: new Uint32Array(n).fill(0xffffffff), changed: false }
    pools.push(p)
    return p
  }
  const shade = pool('Contact', contact(), 4, shadow)
  const nearBall = pool('Wool and leather', new T.SphereGeometry(0.5, 10, 6), 14)
  const detail = pool('Small details', new T.SphereGeometry(0.5, 6, 4), 18)
  const hems = pool('Tailoring', new T.BoxGeometry(), 7)
  const nearLimb = pool(
    'Sleeves and trousers',
    profile(
      [
        [-0.5, 0.346, 0.346],
        [-0.44, 0.408, 0.408],
        [0.32, 0.5, 0.5],
        [0.45, 0.446, 0.446],
        [0.5, 0.277, 0.277],
      ],
      8,
    ),
    8,
    matte,
    true,
  )
  const farLimb = pool(
    'Limbs · far',
    profile(
      [
        [-0.5, 0.38, 0.38],
        [0.32, 0.52, 0.52],
        [0.5, 0.357, 0.357],
      ],
      6,
    ),
    8,
    matte,
    true,
  )
  const sleeves = pool('Tailored sleeves', sleeve(), 2, painted, true)
  const palms = pool('Hands on bars', hand(), 2, painted)
  const watches = pool('Wrist bands', new T.CylinderGeometry(0.5, 0.5, 1, 10), 1)
  const shoes = pool('Sneakers', shoe(), 2)
  const farShoe = pool(
    'Sneakers · far',
    profile(
      [
        [0, 0.071, 0.134, 0.042],
        [0.052, 0.07, 0.13, 0.039],
        [0.134, 0.055, 0.061, -0.006],
      ],
      6,
    ),
    2,
  )
  const soles = pool(
    'Soles',
    profile(
      [
        [0, 0.068, 0.13, 0.042],
        [0.014, 0.072, 0.136, 0.042],
        [0.033, 0.071, 0.133, 0.042],
      ],
      8,
      Math.PI,
      0.79,
    ),
    2,
  )
  const neck = pool('Neck', new T.CylinderGeometry(0.068, 0.066, 0.181, 8), 1)
  const collars = pool('Collars', new T.TorusGeometry(0.076, 0.009, 5, 14).rotateX(Math.PI / 2), 1)
  const stripe = pool(
    'Jersey stripes',
    profile(
      [
        [-0.5, 0.191, 0.136],
        [0.5, 0.191, 0.136],
      ],
      9,
      0.88,
      0.78,
    ),
    2,
  )
  const top = pool('Outfits', shirt(), 1, matte, true)
  const uniform = pool('Aprons', apron(), 1, painted)
  const backpack = pool('Day packs', daypack(), 1, painted)
  const faces = pool('Faces', headShape(), 1, painted, true)
  const farFace = pool(
    'Faces · far',
    profile(
      [
        [-0.145, 0.071, 0.079, 0.038],
        [-0.074, 0.126, 0.116, 0.013],
        [0.045, 0.143, 0.143],
        [0.139, 0.083, 0.078],
      ],
      8,
    ),
    1,
    matte,
    true,
  )
  const eyes = pool('Expressions', expression(), 1, painted)
  const specs = pool('Spectacles', glasses(), 1, painted)
  const locks = pool('Hair', hair(), 1, matte, true)
  const fringe = pool('Side part', forelock(), 1)
  const farHair = pool('Hair · far', hair(8), 1, matte, true)
  const caps = pool('Caps', cap(), 1, painted)
  const karts = pool('Shopping carts', trolley(false), 1, hardware)
  const fineKarts = pool('Shopping carts · near', trolley(true), 1, hardware)
  const baskets = pool('Hand baskets', basket(true), 1, painted)
  const farBasket = pool('Hand baskets · far', basket(false), 1, painted)
  const nearGoods = pool('Purchases', produceBag(true), 1, painted)
  const farGoods = pool('Purchases · far', produceBag(false), 1, painted)
  const dolly = pool('Stock carts', stockCart(), 1, hardware, true)
  const crates = pool('Milk crates', milkTray(), 2, painted, true)
  const cartons = pool('Milk in transit', milkSample?.geometry ?? plainCarton(), 16, milkSample?.material ?? painted)

  const world = new T.Matrix4(),
    body = new T.Matrix4(),
    torso = new T.Matrix4(),
    head = new T.Matrix4()
  const joint = new T.Matrix4(),
    foot = new T.Matrix4(),
    base = new T.Matrix4(),
    local = new T.Matrix4()
  const scale = new T.Vector3(),
    rot = new T.Euler(0, 0, 0, 'YXZ')
  const dir = new T.Vector3(),
    q = new T.Quaternion(),
    center = new T.Vector3()
  const a = new T.Vector3(),
    b = new T.Vector3(),
    c = new T.Vector3(),
    temp = new T.Vector3(),
    wrist = new T.Vector3()
  const cameraPosition = new T.Vector3()
  const viewProjection = new T.Matrix4(),
    view = new T.Frustum(),
    bounds = new T.Sphere()
  let cull = false
  let nearDistance = Infinity
  let people = 0

  function emit(p: Pool, matrix: T.Matrix4, tint: number) {
    const k = p.mesh.count++
    p.mesh.setMatrixAt(k, matrix)
    if (p.previous[k] === tint) return
    let color = palette.get(tint)
    if (!color) palette.set(tint, (color = new T.Color(tint)))
    p.mesh.setColorAt(k, color)
    p.previous[k] = tint
    p.changed = true
  }

  function transform(
    out: T.Matrix4,
    parent: T.Matrix4,
    x: number,
    y: number,
    z: number,
    w = 1,
    h = 1,
    d = 1,
    rx = 0,
    ry = 0,
    rz = 0,
  ) {
    if (rx || ry || rz) out.makeRotationFromEuler(rot.set(rx, ry, rz, 'YXZ')).scale(scale.set(w, h, d))
    else out.makeScale(w, h, d)
    out.setPosition(x, y, z).premultiply(parent)
  }
  function put(
    p: Pool,
    parent: T.Matrix4,
    color: number,
    x = 0,
    y = 0,
    z = 0,
    w = 1,
    h = 1,
    d = 1,
    rx = 0,
    ry = 0,
    rz = 0,
  ) {
    transform(local, parent, x, y, z, w, h, d, rx, ry, rz)
    emit(p, local, color)
  }
  function segment(limb: Pool, color: number, from: T.Vector3, to: T.Vector3, thick: number, overlap = 0.046) {
    dir.subVectors(from, to)
    const length = dir.length()
    q.setFromUnitVectors(up, dir.normalize())
    center.addVectors(from, to).multiplyScalar(0.5)
    local.compose(center, q, scale.set(thick, length + overlap, thick)).premultiply(body)
    emit(limb, local, color)
  }
  function begin(camera?: T.Camera) {
    people = 0
    for (const p of pools) {
      p.mesh.count = 0
      p.changed = false
    }
    nearDistance = Infinity
    cull = !!camera
    if (!camera) return
    camera.getWorldPosition(cameraPosition)
    view.setFromProjectionMatrix(viewProjection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
    const k = Math.abs(camera.projectionMatrix.elements[5])
    nearDistance = camera.projectionMatrix.elements[15] === 1 ? (k > 0.12 ? Infinity : 0) : (k * 7.6) ** 2
  }

  function add(p: PersonPose) {
    if (cull) {
      bounds.center.set(p.x, 0.91, p.z)
      bounds.radius = p.cart === 'stock' ? 2.18 : p.cart === 'trolley' ? 1.93 : 1.43
      if (!view.intersectsSphere(bounds)) return
    }
    if (people++ >= max) return
    const random = seed(p.id),
      staff = p.role !== 'shopper'
    const close =
      (cameraPosition.x - p.x) ** 2 + (cameraPosition.z - p.z) ** 2 + (cameraPosition.y - 1) ** 2 < nearDistance
    const rounded = close ? nearBall : detail
    const limb = close ? nearLimb : farLimb
    const goods = close ? nearGoods : farGoods
    const skin = complexions[(random >>> 2) % complexions.length]
    const hairTint = hairColor[(random >>> 6) % hairColor.length]
    const clothes = staff ? ((random & 1) === 0 ? 0xfaf0d9 : 0xc7dcd1) : colors[(random >>> 17) % colors.length]
    const trousers = staff ? 0x304653 : fabric[(random >>> 10) % fabric.length]
    const sneaker = staff ? dark : random & 0x80 ? milky : random & 0x40 ? 0xa45132 : dark
    const size = 0.93 + ((random >>> 21) % 13) * 0.01
    const width = 0.92 + ((random >>> 15) % 10) * 0.027
    const style = (random >>> 11) & 7
    const pushing = p.cart === 'trolley' || p.cart === 'stock'
    const side = p.reachSide ?? 0
    const reach = clamp(p.reach),
      walk = clamp(p.walk) * (1 - reach)
    const swing = Math.sin(p.phase) * walk,
      lift = Math.cos(p.phase) * walk
    const bend = 0.024 * walk + (pushing ? 0.044 : 0) + (side ? 0.038 : 0.143) * reach
    const hip = 0.839 - 0.042 * swing * swing - 0.018 * reach
    const sway = 0.023 * lift + side * 0.046 * reach
    const look = side * reach
    world.makeRotationY(p.yaw).setPosition(p.x, 0, p.z)
    transform(body, world, 0, 0, 0, size, size, size)
    base.identity()
    transform(
      joint,
      base,
      sway,
      hip,
      0.018 * reach,
      width,
      1,
      1,
      bend,
      0.84 * look + swing * 0.104,
      -0.194 * look - lift * 0.026,
    )
    torso.multiplyMatrices(body, joint)
    put(shade, body, 0x392f29, 0, 0.004, 0.019, 1.011, 1, 0.919)
    put(rounded, body, trousers, sway, hip - 0.015, 0, 0.343 * width, 0.238, 0.241)
    emit(top, torso, clothes)
    put(neck, torso, skin, 0, 0.561, 0.009)
    if (close) put(collars, torso, staff ? pine : trousers, 0, 0.511, 0)
    if (staff) emit(uniform, torso, white)
    else if (random % 4 === 1) emit(backpack, torso, colors[(random >>> 8) % colors.length])
    if (!staff && random % 3 === 1) {
      put(stripe, torso, milky, 0, 0.327, 0.006, 1.015, 0.039, 0.985)
      put(stripe, torso, trousers, 0, 0.285, 0.005, 0.977, 0.018, 0.982)
    } else if (!staff && close) {
      put(hems, torso, trousers, 0.08, 0.337, 0.124, 0.071, 0.069, 0.009, 0, 0.201)
      put(hems, torso, milky, 0.08, 0.365, 0.128, 0.072, 0.007, 0.009, 0, 0.201)
    }

    const glance = 0.074 * Math.sin(random % 35) + 0.044 * swing
    transform(
      head,
      torso,
      0,
      0.706,
      0.019,
      1 / width,
      1,
      1,
      0.023 + 0.055 * reach,
      glance + look * 0.56,
      0.041 * look - glance * 0.47,
    )
    emit(close ? faces : farFace, head, skin)
    emit(close ? locks : farHair, head, hairTint)
    if (close) {
      emit(eyes, head, white)
      if (random % 5 === 3) emit(specs, head, white)
    }
    if (p.role === 'stocker' || p.role === 'clerk' || style === 0) {
      emit(caps, head, staff ? pine : colors[(random >>> 3) % colors.length])
      if (staff) {
        for (const s of [-1, 1])
          put(detail, head, 0xffcf70, s * 0.013, 0.123, 0.154, 0.019, 0.043, 0.013, -0.48, 0, s * -0.76)
      } else put(detail, head, milky, 0, 0.121, 0.152, 0.052, 0.046, 0.016, -0.48)
    } else {
      if (close) emit(fringe, head, hairTint)
      else put(rounded, head, hairTint, -0.01, 0.109, 0.1, 0.213, 0.078, 0.093, 0.1, -0.1, -0.2)
      if (style === 1 || style === 7) {
        put(rounded, head, hairTint, 0.001, 0.149, -0.118, 0.175, 0.157, 0.159)
        put(rounded, head, 0xdc9456, -0.001, 0.117, -0.101, 0.161, 0.035, 0.136, -0.44)
      } else if (style === 2 || style === 3) {
        for (const sign of [-1, 1])
          put(rounded, head, hairTint, 0.127 * sign, -0.024, -0.043, 0.093, 0.304, 0.209, -0.111, 0, sign * 0.087)
        put(rounded, head, hairTint, 0, -0.032, -0.109, 0.296, 0.31, 0.128)
      } else if (style === 4) {
        for (let k = 0; k < 6; k++)
          put(
            rounded,
            head,
            hairTint,
            0.105 * Math.sin(k * 1.047),
            0.111 + 0.019 * (k % 2),
            0.103 * Math.cos(k * 1.047),
            0.136,
            0.139,
            0.137,
          )
      } else if (style === 5) {
        put(rounded, head, hairTint, 0, -0.026, -0.201, 0.12, 0.283, 0.111, 0.412 + 0.17 * swing)
        put(rounded, head, 0xcd653b, 0, 0.048, -0.163, 0.128, 0.043, 0.115, 0.42)
      }
    }

    for (const s of [-1, 1]) {
      // Heel strike and toe-off. Legs solve against the floor; reaching keeps
      // the feet planted and moves the waist, not the whole figure.
      const raised = Math.max(0, lift * s),
        stride = s * swing
      const ankleZ = 0.278 * stride + 0.023 * s,
        ankleY = 0.099 + 0.11 * raised
      a.set(sway + s * 0.09 * width, hip, 0)
      c.set(s * 0.107, ankleY, ankleZ)
      const dy = a.y - c.y,
        dz = c.z - a.z
      const distance = Math.hypot(dy, dz)
      const bent = Math.sqrt(Math.max(0, 0.376 ** 2 - (distance / 2) ** 2)) / distance
      b.lerpVectors(a, c, 0.5)
      b.y += dz * bent
      b.z += dy * bent
      segment(limb, trousers, a, b, 0.174 * width, 0.073)
      segment(limb, trousers, b, c, 0.143 * width, 0.059)
      transform(foot, body, c.x, ankleY - 0.099, ankleZ, 1, 1, 1, -stride * 0.41 * raised, s * 0.062)
      emit(close ? shoes : farShoe, foot, sneaker)
      if (close) {
        emit(soles, foot, sneaker === milky ? 0xbb9670 : 0xeedfc7)
        put(hems, foot, sneaker === milky ? 0xad8868 : milky, 0, 0.098, 0.065, 0.069, 0.01, 0.029, 0.474)
        put(shade, body, 0x251d18, c.x, 0.007, c.z + 0.045, 0.347 + raised * 0.21, 1, 0.483 + raised * 0.12)
      }

      a.set(s * 0.183, 0.438, 0.001).applyMatrix4(joint)
      const holding = p.cart === 'basket' && s === (side === 1 ? -1 : 1)
      const stretch = s === (side || -1) ? reach : 0
      if (pushing) {
        const stock = p.cart === 'stock'
        c.set((s * 0.19) / size, (stock ? 0.97 : 1) / size, (stock ? 0.417 : gripZ) / size)
      } else if (p.role === 'cashier') {
        c.set(s * 0.17, 1.081 / size, (s > 0 ? 0.211 : 0.314) / size)
      } else if (holding) {
        c.set(s * (0.39 + 0.06 * (width - 1)), 0.786 + Math.abs(swing) * 0.019, 0.032 - stride * 0.08)
      } else {
        c.set(s * (0.263 + 0.091 * (width - 1)), 0.742 + Math.abs(stride) * 0.091, 0.074 - stride * 0.239)
      }
      if (stretch) {
        c.x = mix(c.x, side ? 0.861 * side : -0.22, stretch)
        c.y = mix(c.y, p.role === 'cashier' ? 1.089 / size : 1.216, stretch)
        c.z = mix(c.z, side ? 0.039 : 0.634, stretch)
      }
      // Two-link arm with a backwards, slightly outward elbow pole.
      dir.subVectors(c, a)
      const length = dir.length()
      dir.normalize()
      temp.set(0.279 * s, -0.58, -0.84)
      temp.addScaledVector(dir, -temp.dot(dir)).normalize()
      b.lerpVectors(a, c, 0.503).addScaledVector(temp, Math.sqrt(Math.max(0, 0.304 ** 2 - length ** 2 / 4)))
      segment(close ? sleeves : limb, clothes, a, b, 0.148, 0.107)
      const short = staff || (random & 8) !== 0
      const gripping = close && (pushing || holding) && stretch < 0.15
      wrist.lerpVectors(c, b, gripping ? 0.16 : 0.119)
      segment(limb, short ? skin : clothes, b, wrist, short ? 0.096 : 0.113, 0.048)
      if (close) {
        if (s < 0 && random % 3 === 0) {
          temp.lerpVectors(b, c, 0.77)
          local.compose(temp, q, scale.set(0.107, 0.03, 0.107)).premultiply(body)
          emit(watches, local, dark)
        }
        if (gripping) {
          put(palms, body, skin, c.x, c.y, c.z)
          put(detail, body, skin, c.x - 0.039 * s, c.y - 0.017, c.z - 0.009, 0.038, 0.049, 0.067, -0.3)
        } else {
          put(detail, body, skin, c.x - 0.037 * s, c.y + 0.009, c.z + 0.015, 0.047, 0.069, 0.062)
        }
      }
      if (!gripping) put(rounded, body, skin, c.x, c.y, c.z, 0.092, 0.118, 0.103)
      if (holding) {
        transform(foot, body, c.x, c.y, c.z, 1, 1, 1, -0.124 * stride)
        emit(close ? baskets : farBasket, foot, white)
        if (p.milk) put(cartons, foot, white, 0.062, -0.415, -0.126)
        if (p.load > 0.02) put(goods, foot, white, 0, -0.415, 0, 0.614, 0.35 + clamp(p.load) * 0.332, 0.68)
      }
    }

    if (p.cart === 'trolley') {
      put(close ? fineKarts : karts, world, white, 0, 0, cartOffset, 1, 1, cartDepth)
      if (p.milk) put(cartons, world, white, 0.109, 0.58, 0.645)
      if (p.load > 0.02) put(goods, world, white, 0, 0.58, 0.835, 1, 0.57 + clamp(p.load) * 0.43, 1)
      put(shade, world, 0x2e3233, 0, 0.006, 0.84, 1.033, 1, 1.413)
    } else if (p.cart === 'stock') {
      emit(dolly, world, white)
      // Two eight-cell trays. Never imply a full shipment for a partial run.
      const count = Math.round(clamp(p.load) * 16)
      for (let i = 0; i < count; i++) {
        const z = 0.72 + Math.floor(i / 8) * 0.47
        if (i % 8 === 0) put(crates, world, white, 0, 0.569, z, 1, 0.72, 0.85)
        put(cartons, world, white, ((i % 4) - 1.5) * 0.132, 0.604, z + ((Math.floor(i / 4) % 2) - 0.5) * 0.154)
      }
      put(shade, world, 0x283136, 0, 0.005, 0.94, 1.19, 1, 1.72)
    }
  }

  function end() {
    for (const { mesh, changed } of pools) {
      mesh.visible = mesh.count > 0
      if (!mesh.visible) continue
      mesh.instanceMatrix.clearUpdateRanges()
      mesh.instanceMatrix.addUpdateRange(0, mesh.count * 16)
      mesh.instanceMatrix.needsUpdate = true
      if (changed && mesh.instanceColor) {
        mesh.instanceColor.clearUpdateRanges()
        mesh.instanceColor.addUpdateRange(0, mesh.count * 3)
        mesh.instanceColor.needsUpdate = true
      }
    }
  }
  return { group, begin, add, end }
}
