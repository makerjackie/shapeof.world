/**
 * Real-time 2D Time-Dependent Schrödinger Equation (TDSE) solver
 * and exact analytical quantum-mechanics reference library.
 *
 * Natural units throughout: ħ = 1, m = 1, a₀ = 1.
 *
 * Time integrator: Visscher (1991) staggered-time leapfrog scheme:
 *   R^{n+1}     = R^n       + Δt · H I^{n+1/2}
 *   I^{n+3/2}   = I^{n+1/2} - Δt · H R^{n+1}
 * where H = -(1/2)∇² + V(x, y) uses the 5-point finite-difference Laplacian.
 * Stability requires Δt < 2 / (V_max + 4/Δx²); we enforce the stricter
 * Δt <= 0.9 / (V_max + 2/Δx²) bound for smooth dispersion.
 */

export const HBAR = 1
export const MASS = 1
export const BOHR_RADIUS = 1

export type SimulationPreset = 'double-slit' | 'single-slit' | 'tunneling' | 'well'

export type SlitMode = 'double' | 'single'

export type OrbitalId = '1s' | '2s' | '2p0' | '3d0' | '4f0' | 'dipole' | 'current'

export interface OrbitalMeta {
  id: OrbitalId
  label: string
  formula: string
  isSuperposition: boolean
  n1: number
  l1: number
  m1: number
  n2?: number
  l2?: number
  m2?: number
  defaultExtent: number
  defaultGain: number
}

export const ORBITAL_CATALOG: ReadonlyArray<OrbitalMeta> = [
  {
    id: '1s',
    label: '1s',
    formula: 'ψ₁₀₀',
    isSuperposition: false,
    n1: 1, l1: 0, m1: 0,
    defaultExtent: 5.5,
    defaultGain: 2.2,
  },
  {
    id: '2s',
    label: '2s',
    formula: 'ψ₂₀₀',
    isSuperposition: false,
    n1: 2, l1: 0, m1: 0,
    defaultExtent: 12.0,
    defaultGain: 5.6,
  },
  {
    id: '2p0',
    label: '2p',
    formula: 'ψ₂₁₀',
    isSuperposition: false,
    n1: 2, l1: 1, m1: 0,
    defaultExtent: 11.5,
    defaultGain: 4.8,
  },
  {
    id: '3d0',
    label: '3d',
    formula: 'ψ₃₂₀',
    isSuperposition: false,
    n1: 3, l1: 2, m1: 0,
    defaultExtent: 20.5,
    defaultGain: 10.5,
  },
  {
    id: '4f0',
    label: '4f',
    formula: 'ψ₄₃₀',
    isSuperposition: false,
    n1: 4, l1: 3, m1: 0,
    defaultExtent: 31.0,
    defaultGain: 17.5,
  },
  {
    id: 'dipole',
    label: '1s + 2p₀',
    formula: '(ψ₁₀₀ + ψ₂₁₀e⁻ⁱᵚᵗ)/√2',
    isSuperposition: true,
    n1: 1, l1: 0, m1: 0,
    n2: 2, l2: 1, m2: 0,
    defaultExtent: 10.5,
    defaultGain: 3.4,
  },
  {
    id: 'current',
    label: '2p₁ + 3d₂',
    formula: '(ψ₂₁₁ + ψ₃₂₂e⁻ⁱᵚᵗ)/√2',
    isSuperposition: true,
    n1: 2, l1: 1, m1: 1,
    n2: 3, l2: 2, m2: 2,
    defaultExtent: 18.0,
    defaultGain: 7.4,
  },
]

export function getOrbitalMeta(id: OrbitalId): OrbitalMeta {
  return ORBITAL_CATALOG.find((item) => item.id === id) ?? ORBITAL_CATALOG[0]!
}

export interface TDSEConfig {
  nx?: number
  ny?: number
  dx?: number
  dt?: number
}

export interface SlitGeometry {
  wallX: number
  wallThickness: number
  slitWidth: number
  slitSeparation: number
  wallHeight: number
  detectorX: number
}

export interface BarrierGeometry {
  startX: number
  width: number
  ratio: number // V0 / E
  height: number // V0 in natural units
}

export interface TDSLMetrics {
  time: number
  norm: number
  energy: number
  reflectedProb: number
  insideProb: number
  transmittedProb: number
  analyticalTransmission: number
  detectorMax: number
}

export interface ResetOptions {
  preset?: SimulationPreset
  slitMode?: SlitMode
  slitSeparation?: number
  barrierRatio?: number
  barrierWidth?: number
  packetK0?: number
  packetX0?: number
  packetSigmaX?: number
  packetSigmaY?: number
  preserveCustomPotential?: boolean
}

export const DEFAULT_NX = 160
export const DEFAULT_NY = 128
export const DEFAULT_DX = 0.25

export class QuantumTDSESolver {
  readonly nx: number
  readonly ny: number
  readonly size: number
  readonly dx: number
  readonly invDx2: number
  readonly halfInvDx2: number
  readonly width: number
  readonly height: number
  readonly xMin: number
  readonly yMin: number

  // Visscher staggered fields: re at t_n, imPrev at t_{n-1/2}, im at t_{n+1/2}
  readonly re: Float32Array
  readonly im: Float32Array
  readonly imPrev: Float32Array
  readonly potential: Float32Array
  readonly customPotential: Float32Array
  readonly sponge: Float32Array
  readonly prob: Float32Array
  readonly phase: Float32Array

  // Virtual detector screen at right side of bench (for double/single slit)
  readonly detectorInstant: Float32Array
  readonly detectorAccum: Float32Array

  dt: number
  time = 0
  stepCount = 0
  absorbEdges = true
  preset: SimulationPreset = 'double-slit'
  slitMode: SlitMode = 'double'
  slitSeparation = 3.8
  slitWidth = 1.15
  packetK0 = 3.8
  packetEnergy = 0.5 * 3.8 * 3.8
  barrierRatio = 1.15
  barrierWidth = 1.0
  barrierStartX = -0.2
  wallX = -1.8
  wallThickness = 0.8
  wallHeight = 28
  detectorX = 12.2
  detectorCol = 0

  private hasCustomPotential = false
  private detectorPeak = 0

  constructor(config: TDSEConfig = {}) {
    this.nx = config.nx ?? DEFAULT_NX
    this.ny = config.ny ?? DEFAULT_NY
    this.size = this.nx * this.ny
    this.dx = config.dx ?? DEFAULT_DX
    this.invDx2 = 1 / (this.dx * this.dx)
    this.halfInvDx2 = 0.5 * this.invDx2
    this.width = (this.nx - 1) * this.dx
    this.height = (this.ny - 1) * this.dx
    this.xMin = -0.5 * this.width
    this.yMin = -0.5 * this.height

    this.re = new Float32Array(this.size)
    this.im = new Float32Array(this.size)
    this.imPrev = new Float32Array(this.size)
    this.potential = new Float32Array(this.size)
    this.customPotential = new Float32Array(this.size)
    this.sponge = new Float32Array(this.size)
    this.prob = new Float32Array(this.size)
    this.phase = new Float32Array(this.size)
    this.detectorInstant = new Float32Array(this.ny)
    this.detectorAccum = new Float32Array(this.ny)

    this.dt = config.dt ?? 0.012
    this.detectorCol = this.worldToGridX(this.detectorX)
    this.buildSpongeMask()
    this.reset({ preset: 'double-slit' })
  }

  private buildSpongeMask(): void {
    const padX = Math.max(8, Math.floor(this.nx * 0.085))
    const padY = Math.max(8, Math.floor(this.ny * 0.1))
    for (let j = 0; j < this.ny; j++) {
      const dy = Math.min(j, this.ny - 1 - j)
      const fy = dy < padY ? (padY - dy) / padY : 0
      for (let i = 0; i < this.nx; i++) {
        const dx = Math.min(i, this.nx - 1 - i)
        const fx = dx < padX ? (padX - dx) / padX : 0
        const f = Math.max(fx, fy)
        this.sponge[j * this.nx + i] = f > 0 ? Math.exp(-0.045 * f * f * f) : 1
      }
    }
  }

  gridToWorldX(i: number): number {
    return this.xMin + i * this.dx
  }

  gridToWorldY(j: number): number {
    return this.yMin + j * this.dx
  }

  worldToGridX(x: number): number {
    return Math.max(0, Math.min(this.nx - 1, Math.round((x - this.xMin) / this.dx)))
  }

  worldToGridY(y: number): number {
    return Math.max(0, Math.min(this.ny - 1, Math.round((y - this.yMin) / this.dx)))
  }

  private safeDtForMaxPotential(vMax: number): number {
    const maxSafe = 0.9 / (Math.max(1, vMax) + 2 * this.invDx2)
    return Math.min(0.015, maxSafe)
  }

  getSlitGeometry(): SlitGeometry {
    return {
      wallX: this.wallX,
      wallThickness: this.wallThickness,
      slitWidth: this.slitWidth,
      slitSeparation: this.slitSeparation,
      wallHeight: this.wallHeight,
      detectorX: this.detectorX,
    }
  }

  getBarrierGeometry(): BarrierGeometry {
    return {
      startX: this.barrierStartX,
      width: this.barrierWidth,
      ratio: this.barrierRatio,
      height: this.barrierRatio * this.packetEnergy,
    }
  }

  clearCustomPotential(): void {
    this.customPotential.fill(0)
    this.hasCustomPotential = false
    this.rebuildPotential()
  }

  paintPotential(worldX: number, worldY: number, radius = 0.65, value = 24): void {
    const r2 = radius * radius
    const i0 = this.worldToGridX(worldX - radius)
    const i1 = this.worldToGridX(worldX + radius)
    const j0 = this.worldToGridY(worldY - radius)
    const j1 = this.worldToGridY(worldY + radius)
    for (let j = j0; j <= j1; j++) {
      const y = this.gridToWorldY(j)
      const dy2 = (y - worldY) * (y - worldY)
      for (let i = i0; i <= i1; i++) {
        const x = this.gridToWorldX(i)
        const d2 = (x - worldX) * (x - worldX) + dy2
        if (d2 <= r2) {
          const idx = j * this.nx + i
          this.customPotential[idx] = value
        }
      }
    }
    this.hasCustomPotential = value > 0 || this.checkCustomNonZero()
    this.rebuildPotential()
  }

  private checkCustomNonZero(): boolean {
    for (let k = 0; k < this.size; k++) {
      if (this.customPotential[k]! > 0.01) return true
    }
    return false
  }

  setSlitParams(mode: SlitMode, separation: number): void {
    this.slitMode = mode
    this.slitSeparation = Math.max(2.0, Math.min(7.8, separation))
    if (this.preset === 'double-slit' || this.preset === 'single-slit') {
      this.preset = mode === 'double' ? 'double-slit' : 'single-slit'
      this.rebuildPotential()
      this.clearDetector()
    }
  }

  setBarrierParams(ratio: number, width: number): void {
    this.barrierRatio = Math.max(0.25, Math.min(2.6, ratio))
    this.barrierWidth = Math.max(0.5, Math.min(2.4, width))
    if (this.preset === 'tunneling') {
      this.rebuildPotential()
    }
  }

  clearDetector(): void {
    this.detectorInstant.fill(0)
    this.detectorAccum.fill(0)
    this.detectorPeak = 0
  }

  private rebuildPotential(): void {
    this.potential.fill(0)
    let vMax = 0

    if (this.preset === 'double-slit' || this.preset === 'single-slit') {
      const halfThick = 0.5 * this.wallThickness
      const halfSlit = 0.5 * this.slitWidth
      const halfSep = 0.5 * this.slitSeparation
      const isDouble = this.preset === 'double-slit' && this.slitMode === 'double'
      const singleHalfSlit = 0.85

      for (let j = 0; j < this.ny; j++) {
        const y = this.gridToWorldY(j)
        const inSlit = isDouble
          ? Math.abs(y - halfSep) < halfSlit || Math.abs(y + halfSep) < halfSlit
          : Math.abs(y) < singleHalfSlit
        for (let i = 0; i < this.nx; i++) {
          const x = this.gridToWorldX(i)
          if (Math.abs(x - this.wallX) <= halfThick && !inSlit) {
            this.potential[j * this.nx + i] = this.wallHeight
            vMax = Math.max(vMax, this.wallHeight)
          }
        }
      }
    } else if (this.preset === 'tunneling') {
      const v0 = this.barrierRatio * this.packetEnergy
      const xEnd = this.barrierStartX + this.barrierWidth
      for (let j = 0; j < this.ny; j++) {
        for (let i = 0; i < this.nx; i++) {
          const x = this.gridToWorldX(i)
          if (x >= this.barrierStartX && x <= xEnd) {
            this.potential[j * this.nx + i] = v0
            vMax = Math.max(vMax, v0)
          }
        }
      }
    } else if (this.preset === 'well') {
      const wallV = 34
      const boxX = 8.4
      const boxY = 6.6
      for (let j = 0; j < this.ny; j++) {
        const y = this.gridToWorldY(j)
        for (let i = 0; i < this.nx; i++) {
          const x = this.gridToWorldX(i)
          if (Math.abs(x) > boxX || Math.abs(y) > boxY) {
            this.potential[j * this.nx + i] = wallV
            vMax = Math.max(vMax, wallV)
          }
        }
      }
    }

    if (this.hasCustomPotential) {
      for (let k = 0; k < this.size; k++) {
        const c = this.customPotential[k]!
        if (c > this.potential[k]!) {
          this.potential[k] = c
          if (c > vMax) vMax = c
        }
      }
    }

    this.dt = this.safeDtForMaxPotential(vMax)
  }

  reset(options: ResetOptions = {}): void {
    if (options.preset) this.preset = options.preset
    if (options.slitMode) this.slitMode = options.slitMode
    if (this.preset === 'double-slit') this.slitMode = 'double'
    if (this.preset === 'single-slit') this.slitMode = 'single'
    if (options.slitSeparation !== undefined) {
      this.slitSeparation = Math.max(2.0, Math.min(7.8, options.slitSeparation))
    }
    if (options.barrierRatio !== undefined) {
      this.barrierRatio = Math.max(0.25, Math.min(2.6, options.barrierRatio))
    }
    if (options.barrierWidth !== undefined) {
      this.barrierWidth = Math.max(0.5, Math.min(2.4, options.barrierWidth))
    }
    if (!options.preserveCustomPotential) {
      this.customPotential.fill(0)
      this.hasCustomPotential = false
    }

    this.time = 0
    this.stepCount = 0
    this.clearDetector()

    if (this.preset === 'double-slit' || this.preset === 'single-slit') {
      this.absorbEdges = true
      this.packetK0 = options.packetK0 ?? 3.8
      this.packetEnergy = 0.5 * this.packetK0 * this.packetK0
      this.rebuildPotential()
      this.initGaussianPacket(
        options.packetX0 ?? -9.0,
        0,
        options.packetSigmaX ?? 1.9,
        options.packetSigmaY ?? 3.4,
        this.packetK0,
        0,
      )
    } else if (this.preset === 'tunneling') {
      this.absorbEdges = true
      this.packetK0 = options.packetK0 ?? 3.6
      this.packetEnergy = 0.5 * this.packetK0 * this.packetK0
      this.rebuildPotential()
      this.initGaussianPacket(
        options.packetX0 ?? -8.2,
        0,
        options.packetSigmaX ?? 1.8,
        options.packetSigmaY ?? 2.8,
        this.packetK0,
        0,
      )
    } else {
      this.absorbEdges = false
      this.packetK0 = options.packetK0 ?? 2.6
      this.packetEnergy = 0.5 * this.packetK0 * this.packetK0
      this.rebuildPotential()
      this.initWellSuperposition()
    }
  }

  initGaussianPacket(
    x0: number,
    y0: number,
    sigmaX: number,
    sigmaY: number,
    kx: number,
    ky: number,
  ): void {
    const inv2Sx2 = 1 / (4 * sigmaX * sigmaX)
    const inv2Sy2 = 1 / (4 * sigmaY * sigmaY)
    let normSq = 0

    for (let j = 0; j < this.ny; j++) {
      const y = this.gridToWorldY(j)
      const dy = y - y0
      const gy = -dy * dy * inv2Sy2
      const row = j * this.nx
      for (let i = 0; i < this.nx; i++) {
        const x = this.gridToWorldX(i)
        const dx = x - x0
        const env = Math.exp(-dx * dx * inv2Sx2 + gy)
        const phi = kx * x + ky * y
        const idx = row + i
        const r = env * Math.cos(phi)
        const im0 = env * Math.sin(phi)
        this.re[idx] = r
        this.im[idx] = im0
        this.imPrev[idx] = im0
        normSq += r * r + im0 * im0
      }
    }

    const scale = 1 / Math.sqrt(Math.max(1e-12, normSq * this.dx * this.dx))
    for (let k = 0; k < this.size; k++) {
      this.re[k]! *= scale
      this.im[k]! *= scale
    }

    this.bootstrapHalfStep()
    this.updateDerivedFields()
  }

  private initWellSuperposition(): void {
    const lx = 16.8
    const ly = 13.2
    let normSq = 0
    for (let j = 0; j < this.ny; j++) {
      const y = this.gridToWorldY(j)
      const row = j * this.nx
      for (let i = 0; i < this.nx; i++) {
        const x = this.gridToWorldX(i)
        const idx = row + i
        if (Math.abs(x) >= lx * 0.5 || Math.abs(y) >= ly * 0.5) {
          this.re[idx] = 0
          this.im[idx] = 0
          this.imPrev[idx] = 0
          continue
        }
        const u = (x + lx * 0.5) / lx
        const v = (y + ly * 0.5) / ly
        const p11 = Math.sin(Math.PI * u) * Math.sin(Math.PI * v)
        const p21 = Math.sin(2 * Math.PI * u) * Math.sin(Math.PI * v)
        const p12 = Math.sin(Math.PI * u) * Math.sin(2 * Math.PI * v)
        const p32 = Math.sin(3 * Math.PI * u) * Math.sin(2 * Math.PI * v)
        const r = 0.55 * p11 + 0.52 * p21 + 0.42 * p32
        const im0 = 0.5 * p12 - 0.38 * p21
        this.re[idx] = r
        this.im[idx] = im0
        this.imPrev[idx] = im0
        normSq += r * r + im0 * im0
      }
    }
    const scale = 1 / Math.sqrt(Math.max(1e-12, normSq * this.dx * this.dx))
    for (let k = 0; k < this.size; k++) {
      this.re[k]! *= scale
      this.im[k]! *= scale
    }
    this.bootstrapHalfStep()
    this.updateDerivedFields()
  }

  initFreeGaussian(sigma0: number, kx = 0, ky = 0): void {
    this.absorbEdges = false
    this.customPotential.fill(0)
    this.hasCustomPotential = false
    this.potential.fill(0)
    this.dt = this.safeDtForMaxPotential(0)
    this.time = 0
    this.stepCount = 0
    this.initGaussianPacket(0, 0, sigma0, sigma0, kx, ky)
  }

  private bootstrapHalfStep(): void {
    const nx = this.nx
    const ny = this.ny
    const hDt = 0.5 * this.dt
    const halfInv = this.halfInvDx2
    const re = this.re
    const im = this.im
    const imPrev = this.imPrev
    const V = this.potential

    for (let k = 0; k < this.size; k++) {
      imPrev[k] = im[k]!
    }
    for (let j = 1; j < ny - 1; j++) {
      const row = j * nx
      for (let i = 1; i < nx - 1; i++) {
        const idx = row + i
        const rc = re[idx]!
        const lap = re[idx - 1]! + re[idx + 1]! + re[idx - nx]! + re[idx + nx]! - 4 * rc
        const hr = -halfInv * lap + V[idx]! * rc
        im[idx] = imPrev[idx]! - hDt * hr
      }
    }
  }

  step(substeps = 1): void {
    const nx = this.nx
    const ny = this.ny
    const dt = this.dt
    const halfInv = this.halfInvDx2
    const re = this.re
    const im = this.im
    const imPrev = this.imPrev
    const V = this.potential
    const sponge = this.sponge
    const useSponge = this.absorbEdges
    const detCol = this.detectorCol
    const recordDetector = this.preset === 'double-slit' || this.preset === 'single-slit'

    for (let s = 0; s < substeps; s++) {
      for (let j = 1; j < ny - 1; j++) {
        const row = j * nx
        for (let i = 1; i < nx - 1; i++) {
          const idx = row + i
          const ic = im[idx]!
          const lap = im[idx - 1]! + im[idx + 1]! + im[idx - nx]! + im[idx + nx]! - 4 * ic
          const hi = -halfInv * lap + V[idx]! * ic
          re[idx] = re[idx]! + dt * hi
        }
      }

      imPrev.set(im)
      for (let j = 1; j < ny - 1; j++) {
        const row = j * nx
        for (let i = 1; i < nx - 1; i++) {
          const idx = row + i
          const rc = re[idx]!
          const lap = re[idx - 1]! + re[idx + 1]! + re[idx - nx]! + re[idx + nx]! - 4 * rc
          const hr = -halfInv * lap + V[idx]! * rc
          im[idx] = imPrev[idx]! - dt * hr
        }
      }

      if (useSponge) {
        for (let k = 0; k < this.size; k++) {
          const m = sponge[k]!
          if (m < 1) {
            re[k]! *= m
            im[k]! *= m
            imPrev[k]! *= m
          }
        }
      }

      if (recordDetector) {
        for (let j = 0; j < ny; j++) {
          const idx = j * nx + detCol
          const r = re[idx]!
          const ia = 0.5 * (imPrev[idx]! + im[idx]!)
          const p = r * r + ia * ia
          this.detectorInstant[j] = p
          this.detectorAccum[j] = this.detectorAccum[j]! + p * dt
          if (this.detectorAccum[j]! > this.detectorPeak) {
            this.detectorPeak = this.detectorAccum[j]!
          }
        }
      }

      this.time += dt
      this.stepCount += 1
    }

    this.updateDerivedFields()
  }

  private updateDerivedFields(): void {
    const re = this.re
    const im = this.im
    const imPrev = this.imPrev
    const prob = this.prob
    const phase = this.phase
    for (let k = 0; k < this.size; k++) {
      const r = re[k]!
      const ia = 0.5 * (imPrev[k]! + im[k]!)
      prob[k] = r * r + ia * ia
      phase[k] = Math.atan2(ia, r)
    }
  }

  computeNorm(): number {
    let sum = 0
    const re = this.re
    const im = this.im
    const imPrev = this.imPrev
    for (let k = 0; k < this.size; k++) {
      const r = re[k]!
      sum += r * r + imPrev[k]! * im[k]!
    }
    return sum * this.dx * this.dx
  }

  computeWidthX(): number {
    let norm = 0
    let mx = 0
    let mx2 = 0
    const cellArea = this.dx * this.dx
    for (let j = 0; j < this.ny; j++) {
      const row = j * this.nx
      for (let i = 0; i < this.nx; i++) {
        const x = this.gridToWorldX(i)
        const p = this.prob[row + i]! * cellArea
        norm += p
        mx += x * p
        mx2 += x * x * p
      }
    }
    if (norm <= 1e-12) return 0
    const mean = mx / norm
    return Math.sqrt(Math.max(0, mx2 / norm - mean * mean))
  }

  computeMetrics(): TDSLMetrics {
    const cellArea = this.dx * this.dx
    let norm = 0
    let reflected = 0
    let inside = 0
    let transmitted = 0
    const bStart = this.barrierStartX
    const bEnd = this.barrierStartX + this.barrierWidth

    for (let j = 0; j < this.ny; j++) {
      const row = j * this.nx
      for (let i = 0; i < this.nx; i++) {
        const idx = row + i
        const p = this.prob[idx]! * cellArea
        norm += p
        const x = this.gridToWorldX(i)
        if (this.preset === 'tunneling') {
          if (x < bStart) reflected += p
          else if (x <= bEnd) inside += p
          else transmitted += p
        } else if (this.preset === 'double-slit' || this.preset === 'single-slit') {
          if (x < this.wallX - 0.5 * this.wallThickness) reflected += p
          else if (x > this.wallX + 0.5 * this.wallThickness) transmitted += p
          else inside += p
        } else {
          inside += p
        }
      }
    }

    const invNorm = norm > 1e-9 ? 1 / norm : 0
    const analyticalT = this.preset === 'tunneling'
      ? barrierTransmission(this.packetEnergy, this.barrierRatio * this.packetEnergy, this.barrierWidth)
      : 0

    return {
      time: this.time,
      norm,
      energy: this.packetEnergy,
      reflectedProb: reflected * invNorm,
      insideProb: inside * invNorm,
      transmittedProb: transmitted * invNorm,
      analyticalTransmission: analyticalT,
      detectorMax: this.detectorPeak,
    }
  }
}

export function freeGaussianSigma(
  t: number,
  sigma0: number,
  hbar: number = HBAR,
  m: number = MASS,
): number {
  const ratio = (hbar * t) / (2 * m * sigma0 * sigma0)
  return sigma0 * Math.sqrt(1 + ratio * ratio)
}

export function barrierTransmission(
  energy: number,
  barrierHeight: number,
  width: number,
  hbar: number = HBAR,
  m: number = MASS,
): number {
  if (energy <= 0) return 0
  if (barrierHeight <= 0 || width <= 0) return 1
  const diff = barrierHeight - energy
  const eps = 1e-6 * Math.max(energy, barrierHeight)

  if (Math.abs(diff) <= eps) {
    return 1 / (1 + (m * barrierHeight * width * width) / (2 * hbar * hbar))
  }

  if (diff > 0) {
    const kappa = Math.sqrt(2 * m * diff) / hbar
    const ka = kappa * width
    if (ka > 350) return 0
    const s = Math.sinh(ka)
    const denom = 1 + (barrierHeight * barrierHeight * s * s) / (4 * energy * diff)
    return 1 / denom
  }

  const k2 = Math.sqrt(2 * m * (-diff)) / hbar
  const s = Math.sin(k2 * width)
  const denom = 1 + (barrierHeight * barrierHeight * s * s) / (4 * energy * (-diff))
  return 1 / denom
}

export function infiniteWellEnergy1D(
  n: number,
  length: number,
  hbar: number = HBAR,
  m: number = MASS,
): number {
  return (n * n * Math.PI * Math.PI * hbar * hbar) / (2 * m * length * length)
}

export function infiniteWellEnergy(
  nx: number,
  ny: number,
  widthX: number,
  widthY: number,
  hbar: number = HBAR,
  m: number = MASS,
): number {
  return infiniteWellEnergy1D(nx, widthX, hbar, m) + infiniteWellEnergy1D(ny, widthY, hbar, m)
}

export function hydrogenEnergy(n: number): number {
  return -1 / (2 * n * n)
}

function factorial(n: number): number {
  let r = 1
  for (let i = 2; i <= n; i++) r *= i
  return r
}

export function assocLaguerre(k: number, alpha: number, x: number): number {
  if (k <= 0) return 1
  let l0 = 1
  let l1 = 1 + alpha - x
  if (k === 1) return l1
  for (let i = 2; i <= k; i++) {
    const l2 = ((2 * i - 1 + alpha - x) * l1 - (i - 1 + alpha) * l0) / i
    l0 = l1
    l1 = l2
  }
  return l1
}

export function hydrogenRadial(n: number, l: number, r: number): number {
  if (n < 1 || l < 0 || l >= n || r < 0) return 0
  const rho = (2 * r) / n
  const k = n - l - 1
  const norm = Math.sqrt(
    Math.pow(2 / n, 3) * (factorial(k) / (2 * n * factorial(n + l))),
  )
  return norm * Math.exp(-0.5 * rho) * Math.pow(rho, l) * assocLaguerre(k, 2 * l + 1, rho)
}

export function hydrogenRadialProbability(n: number, l: number, r: number): number {
  const R = hydrogenRadial(n, l, r)
  return r * r * R * R
}

function assocLegendre(l: number, absM: number, x: number): number {
  let pmm = 1
  if (absM > 0) {
    const somx2 = Math.sqrt(Math.max(0, (1 - x) * (1 + x)))
    let fact = 1
    for (let i = 1; i <= absM; i++) {
      pmm *= fact * somx2
      fact += 2
    }
  }
  if (l === absM) return pmm
  let pmmp1 = x * (2 * absM + 1) * pmm
  if (l === absM + 1) return pmmp1
  let pll = 0
  for (let ll = absM + 2; ll <= l; ll++) {
    pll = ((2 * ll - 1) * x * pmmp1 - (ll + absM - 1) * pmm) / (ll - absM)
    pmm = pmmp1
    pmmp1 = pll
  }
  return pll
}

export function hydrogenOrbitalPsi(
  n: number,
  l: number,
  m: number,
  x: number,
  y: number,
  z: number,
): [number, number] {
  const absM = Math.abs(m)
  if (absM > l) return [0, 0]
  const r = Math.sqrt(x * x + y * y + z * z)
  const cosTheta = r > 1e-12 ? z / r : 1
  const phi = Math.atan2(y, x)
  const R = hydrogenRadial(n, l, r)
  const normY = Math.sqrt(
    ((2 * l + 1) / (4 * Math.PI)) * (factorial(l - absM) / factorial(l + absM)),
  )
  const sign = m > 0 && absM % 2 === 1 ? -1 : 1
  const Ymag = sign * normY * assocLegendre(l, absM, cosTheta)
  const amp = R * Ymag
  return [amp * Math.cos(m * phi), amp * Math.sin(m * phi)]
}
