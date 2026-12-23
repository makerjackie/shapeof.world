import * as THREE from 'three'

/*
 * 食 · 几何模型
 * ==========================================================================
 * 长度单位 = 1 个地球半径 R⊕（6371 km），全部按真实比例。
 * 地球在原点；太阳在 −X 远处，阳光沿 +X 传播；+Y 朝黄道以北。
 * 日、月的位置由 ephemeris.ts 给出，这里只管影子。
 *
 * 教科书插图里常画错的三件事，在这里会自己算出来：
 *   1. 月球本影长约 58.7 R⊕，而月地距离在 56.0 – 63.8 R⊕ 之间摆动。
 *      影锥尖端刚好落在地球附近：够得到就是日全食，够不到就是日环食。
 *   2. 月球半影落到地面上有近 7000 km 宽，本影只有一两百 km，
 *      所以「全食带只有窄窄一条」。
 *   3. 影子多数时候从地球上方或下方飞过，只有新月恰好在交点附近才落得到地球上。
 */

export const R_EARTH = 1
export const R_MOON = 1737.4 / 6371.0 // 0.27270
export const R_SUN = 696_000 / 6371.0 // 109.245
export const D_SUN = 149_597_870.7 / 6371.0 // 23481.1
export const KM_PER_UNIT = 6371.0

/** 月地距离范围：近地点 356 500 km ～ 远地点 406 700 km */
export const D_MOON_MIN = 356_500 / 6371.0 // 55.96
export const D_MOON_MAX = 406_700 / 6371.0 // 63.84
export const D_MOON_MEAN = 384_400 / 6371.0 // 60.34

/** 半径为 R 的天体，本影锥长度 */
export function umbraLength(radius: number, sunDist = D_SUN) {
  return (radius * sunDist) / (R_SUN - radius)
}
export const EARTH_UMBRA_LEN = umbraLength(R_EARTH) // ≈ 216.9
export const MOON_UMBRA_MEAN = umbraLength(R_MOON) // ≈ 58.74

/**
 * 地球影子的边由大气层挡出来，比光秃秃的地球大一圈。
 * NASA 月食表按丹戎的规则：赤道半径 × 0.99834（扁率）×（1 + 1/85）（大气）。
 * 少了这一圈，2027-07-18 那次只擦到 0.1% 的半影月食就会算成没有。
 */
export const R_EARTH_SHADOW = (6378.137 / 6371.0) * 0.99834 * (1 + 1 / 85) // 1.01122

/** 沿影轴走 d 之后的本影半径（负值 = 已经过锥尖） */
export function umbraRadiusAt(radius: number, d: number, sunDist = D_SUN) {
  return radius - (d * (R_SUN - radius)) / sunDist
}
/** 沿影轴走 d 之后的半影半径 */
export function penumbraRadiusAt(radius: number, d: number, sunDist = D_SUN) {
  return radius + (d * (R_SUN + radius)) / sunDist
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

/** 两圆（半径 R、r，圆心距 d）的重叠面积 —— 食分的几何基础 */
export function circleOverlap(R: number, r: number, d: number) {
  if (R <= 0 || r <= 0) return 0
  if (d >= R + r) return 0
  const small = Math.min(R, r)
  const big = Math.max(R, r)
  if (d <= big - small) return Math.PI * small * small
  const a1 = Math.acos(clamp((d * d + R * R - r * r) / (2 * d * R), -1, 1))
  const a2 = Math.acos(clamp((d * d + r * r - R * R) / (2 * d * r), -1, 1))
  const tail = Math.sqrt(Math.max(0, (-d + R + r) * (d + R - r) * (d - R + r) * (d + R + r)))
  return Math.max(0, R * R * a1 + r * r * a2 - 0.5 * tail)
}

export type EclipseKind =
  | 'total-solar'
  | 'annular'
  | 'partial-solar'
  | 'total-lunar'
  | 'partial-lunar'
  | 'penumbral'
  | 'none'

export type EclipseState = {
  /** 月球影锥轴（太阳 → 月球方向） */
  moonShadowAxis: THREE.Vector3
  /** 月球本影锥长度 */
  moonUmbraLen: number

  /* —— 日食 —— */
  /** 地表上离影轴最近的点 */
  observer: THREE.Vector3
  sunAngRadius: number
  moonAngRadius: number
  /** 月/日角径比 —— >1 才可能全食 */
  angRatio: number
  /** 日月中心角距 */
  separation: number
  /** 太阳被遮掩的面积比 0–1 */
  obscuration: number
  /** 影轴与地心的最小距离（R⊕） */
  axisMiss: number
  /** 地面上的本影 / 半影半径（R⊕） */
  groundUmbraR: number
  groundPenumbraR: number

  /* —— 月食 —— */
  /** 月心到地影轴的垂距 */
  shadowOffset: number
  /** 月球所在处，地球本影 / 半影的半径 */
  earthUmbraR: number
  earthPenumbraR: number
  /** 月面被本影 / 半影盖住的比例 */
  umbralCoverage: number
  penumbralCoverage: number

  kind: EclipseKind
}

export function createEclipseState(): EclipseState {
  return {
    moonShadowAxis: new THREE.Vector3(1, 0, 0),
    moonUmbraLen: MOON_UMBRA_MEAN,
    observer: new THREE.Vector3(-1, 0, 0),
    sunAngRadius: 0.00465,
    moonAngRadius: 0.00452,
    angRatio: 0.97,
    separation: Math.PI,
    obscuration: 0,
    axisMiss: 99,
    groundUmbraR: 0,
    groundPenumbraR: 0,
    shadowOffset: 99,
    earthUmbraR: 0,
    earthPenumbraR: 0,
    umbralCoverage: 0,
    penumbralCoverage: 0,
    kind: 'none',
  }
}

const _sun = new THREE.Vector3()
const _foot = new THREE.Vector3()
const _toSun = new THREE.Vector3()
const _toMoon = new THREE.Vector3()

/** 给出月球位置和日地距离，算出这一刻两边的影子各落在哪里 */
export function measure(moon: THREE.Vector3, sunDist: number, s: EclipseState): EclipseState {
  _sun.set(-sunDist, 0, 0)
  const axis = s.moonShadowAxis.copy(moon).sub(_sun).normalize()
  const sunToMoon = moon.distanceTo(_sun)
  s.moonUmbraLen = umbraLength(R_MOON, sunToMoon)

  // 影轴离地心最近的点（沿轴从月球出发的参数 t）
  const tFoot = -moon.dot(axis)
  _foot.copy(moon).addScaledVector(axis, tFoot)
  s.axisMiss = _foot.length()

  // 观测者：影轴穿过地球时取入射点，否则取地表上离影轴最近的点
  if (s.axisMiss < R_EARTH && tFoot > 0) {
    const half = Math.sqrt(Math.max(0, R_EARTH * R_EARTH - s.axisMiss * s.axisMiss))
    s.observer.copy(moon).addScaledVector(axis, tFoot - half)
  } else if (_foot.lengthSq() > 1e-9) {
    s.observer.copy(_foot).setLength(R_EARTH)
  } else {
    s.observer.set(-1, 0, 0)
  }

  /* —— 从观测者看日月 —— */
  const sunFar = _toSun.copy(_sun).sub(s.observer).length()
  _toSun.divideScalar(sunFar)
  const moonFar = Math.max(_toMoon.copy(moon).sub(s.observer).length(), 1e-6)
  _toMoon.divideScalar(moonFar)
  s.sunAngRadius = Math.asin(clamp(R_SUN / sunFar, 0, 1))
  s.moonAngRadius = Math.asin(clamp(R_MOON / moonFar, 0, 1))
  s.angRatio = s.moonAngRadius / s.sunAngRadius
  s.separation = Math.acos(clamp(_toSun.dot(_toMoon), -1, 1))
  const facingSun = _toMoon.dot(_toSun) > 0
  const sunArea = Math.PI * s.sunAngRadius * s.sunAngRadius
  s.obscuration = facingSun
    ? clamp(circleOverlap(s.sunAngRadius, s.moonAngRadius, s.separation) / sunArea, 0, 1)
    : 0

  /* —— 影斑：本影 / 半影落在地面上的尺寸 —— */
  s.groundUmbraR = 0
  s.groundPenumbraR = 0
  if (facingSun && s.obscuration > 0.001) {
    s.groundUmbraR = Math.max(0, umbraRadiusAt(R_MOON, moonFar, sunToMoon))
    s.groundPenumbraR = penumbraRadiusAt(R_MOON, moonFar, sunToMoon)
  }

  /* —— 月食：月球在地影里的位置 —— */
  s.shadowOffset = Math.hypot(moon.y, moon.z)
  s.earthUmbraR = s.earthPenumbraR = s.umbralCoverage = s.penumbralCoverage = 0
  if (moon.x > 0) {
    s.earthUmbraR = Math.max(0, umbraRadiusAt(R_EARTH_SHADOW, moon.x, sunDist))
    s.earthPenumbraR = penumbraRadiusAt(R_EARTH_SHADOW, moon.x, sunDist)
    const moonArea = Math.PI * R_MOON * R_MOON
    s.umbralCoverage = clamp(circleOverlap(s.earthUmbraR, R_MOON, s.shadowOffset) / moonArea, 0, 1)
    s.penumbralCoverage = clamp(circleOverlap(s.earthPenumbraR, R_MOON, s.shadowOffset) / moonArea, 0, 1)
  }

  /* —— 分类 —— */
  // 月面整个落在日面之内（或反过来）就是「中心食」，再由角径比决定是全食还是环食。
  const central = s.separation < Math.abs(s.moonAngRadius - s.sunAngRadius)
  if (central && facingSun) s.kind = s.angRatio >= 1 ? 'total-solar' : 'annular'
  else if (s.obscuration > 0) s.kind = 'partial-solar'
  else if (s.umbralCoverage >= 0.999) s.kind = 'total-lunar'
  else if (s.umbralCoverage > 0) s.kind = 'partial-lunar'
  else if (s.penumbralCoverage > 0) s.kind = 'penumbral'
  else s.kind = 'none'
  return s
}
