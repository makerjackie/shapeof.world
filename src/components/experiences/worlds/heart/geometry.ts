import * as THREE from 'three'
import type { CardiacFrame, CardiacPartId, CutPlaneState, OcclusionMode, ViewMode } from './model'
import { createHeartTextures, type HeartTextureSet } from './textures'

export interface ValveRig {
  group: THREE.Group
  leaflets: { pivot: THREE.Group; openAngle: number; axis: THREE.Vector3 }[]
  ringMat: THREE.MeshStandardMaterial
}

export interface HeartRig {
  root: THREE.Group
  heroGroup: THREE.Group
  hraSlot: THREE.Group
  proceduralGroup: THREE.Group
  circulationGroup: THREE.Group
  clipPlane: THREE.Plane
  textures: HeartTextureSet
  lvOuterMat: THREE.MeshPhysicalMaterial
  rvOuterMat: THREE.MeshPhysicalMaterial
  septumMat: THREE.MeshPhysicalMaterial
  raMat: THREE.MeshPhysicalMaterial
  laMat: THREE.MeshPhysicalMaterial
  valves: {
    tricuspid: ValveRig
    mitral: ValveRig
    pulmonary: ValveRig
    aortic: ValveRig
  }
  hraConductionGroup: THREE.Group
  hraFlowGroup: THREE.Group
  procCoronaryGroup: THREE.Group
  rbcRideCurve: THREE.CatmullRomCurve3
  pickables: THREE.Object3D[]
  update: (
    frame: CardiacFrame,
    elapsedSec: number,
    cut: CutPlaneState,
    view: ViewMode,
    anatomyMode: 'hra' | 'procedural',
    flags: {
      showConduction: boolean
      showFlow: boolean
      showCoronary: boolean
      selectedPart: CardiacPartId | null
    },
  ) => void
  dispose: () => void
}

function tagPickable(obj: THREE.Object3D, partId: CardiacPartId, list: THREE.Object3D[]): void {
  obj.userData.partId = partId
  list.push(obj)
}

function buildCutPlaneFromState(cut: CutPlaneState, target: THREE.Plane): void {
  const az = THREE.MathUtils.degToRad(cut.azimuthDeg)
  const tilt = THREE.MathUtils.degToRad(cut.tiltDeg)
  const cosT = Math.cos(tilt)
  const normal = new THREE.Vector3(Math.sin(az) * cosT, Math.sin(tilt), Math.cos(az) * cosT).normalize()
  normal.negate()
  target.set(normal, cut.depth)
}

function createRbcGeometry(): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = []
  const steps = 12
  for (let i = 0; i <= steps; i++) {
    const u = i / steps
    const r = u * 0.032
    const halfH = 0.011 * Math.sqrt(Math.max(0, 1 - u * u)) * (0.28 + 1.35 * u * u - 0.56 * Math.pow(u, 4))
    pts.push(new THREE.Vector2(Math.max(0.001, r), halfH))
  }
  for (let i = steps; i >= 0; i--) {
    const u = i / steps
    const r = u * 0.032
    const halfH = -0.011 * Math.sqrt(Math.max(0, 1 - u * u)) * (0.28 + 1.35 * u * u - 0.56 * Math.pow(u, 4))
    pts.push(new THREE.Vector2(Math.max(0.001, r), halfH))
  }
  const geo = new THREE.LatheGeometry(pts, 12)
  geo.rotateX(Math.PI * 0.5)
  geo.computeVertexNormals()
  return geo
}

function createSculptedChamber(
  radiusX: number,
  radiusY: number,
  radiusZ: number,
  apexTaper: number,
  curveX: number,
  curveZ: number,
  segments = 36,
): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(1, segments, segments)
  const pos = geo.attributes.position
  const v = new THREE.Vector3()
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i)
    const yn = v.y
    const taper = 1 - apexTaper * Math.max(0, -yn) * 0.68
    const baseFlatten = yn > 0.45 ? 1 - (yn - 0.45) * 0.25 : 1
    let x = v.x * radiusX * taper + curveX * Math.pow(Math.max(0, -yn), 1.45)
    let y = v.y * radiusY * baseFlatten
    let z = v.z * radiusZ * taper + curveZ * Math.pow(Math.max(0, -yn), 1.3)
    const ripple = 1 + 0.022 * Math.sin(v.x * 4.5 + v.y * 3.1) * Math.cos(v.z * 4.2)
    x *= ripple
    z *= ripple
    pos.setXYZ(i, x, y, z)
  }
  geo.computeVertexNormals()
  return geo
}

function createTubeFromPoints(
  points: [number, number, number][],
  radius: number,
  material: THREE.Material,
  tubularSegments = 32,
  radialSegments = 12,
): THREE.Mesh {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(p[0], p[1], p[2])))
  const geo = new THREE.TubeGeometry(curve, tubularSegments, radius, radialSegments, false)
  return new THREE.Mesh(geo, material)
}

function createValveRig(
  leafletCount: number,
  radius: number,
  color: number,
  clipPlane: THREE.Plane,
  openDir: number,
): ValveRig {
  const group = new THREE.Group()
  const ringMat = new THREE.MeshStandardMaterial({
    color: 0xd6c6a8,
    roughness: 0.56,
    metalness: 0.04,
    emissive: new THREE.Color(0x000000),
    emissiveIntensity: 0,
    clippingPlanes: [clipPlane],
  })
  const ring = new THREE.Mesh(new THREE.TorusGeometry(radius, radius * 0.14, 12, 28), ringMat)
  ring.rotation.x = Math.PI * 0.5
  group.add(ring)

  const leafletMat = new THREE.MeshPhysicalMaterial({
    color,
    roughness: 0.48,
    metalness: 0.0,
    clearcoat: 0.18,
    side: THREE.DoubleSide,
    clippingPlanes: [clipPlane],
  })

  const leaflets: ValveRig['leaflets'] = []
  for (let i = 0; i < leafletCount; i++) {
    const angle = (i / leafletCount) * Math.PI * 2 + (leafletCount === 2 ? Math.PI * 0.18 : 0)
    const pivot = new THREE.Group()
    pivot.position.set(Math.cos(angle) * radius * 0.92, 0, Math.sin(angle) * radius * 0.92)
    pivot.rotation.y = -angle
    const cuspSpan = (Math.PI * 2) / leafletCount
    const shape = new THREE.Shape()
    shape.moveTo(0, -radius * Math.sin(cuspSpan * 0.46))
    shape.quadraticCurveTo(-radius * 0.98, -radius * 0.26, -radius * 1.02, 0)
    shape.quadraticCurveTo(-radius * 0.98, radius * 0.26, 0, radius * Math.sin(cuspSpan * 0.46))
    shape.quadraticCurveTo(radius * 0.12, 0, 0, -radius * Math.sin(cuspSpan * 0.46))
    const cuspGeo = new THREE.ShapeGeometry(shape, 10)
    cuspGeo.rotateX(Math.PI * 0.5)
    const p = cuspGeo.attributes.position
    for (let k = 0; k < p.count; k++) {
      const px = p.getX(k)
      const pz = p.getZ(k)
      const dist = Math.min(1, Math.hypot(px + radius * 0.45, pz) / radius)
      p.setY(k, Math.sin((1 - dist) * Math.PI * 0.5) * radius * 0.22 * -openDir)
    }
    cuspGeo.computeVertexNormals()
    pivot.add(new THREE.Mesh(cuspGeo, leafletMat))
    group.add(pivot)
    leaflets.push({ pivot, openAngle: openDir * 1.08, axis: new THREE.Vector3(0, 0, 1) })
  }
  return { group, leaflets, ringMat }
}

/**
 * Builds both:
 * 1) `hraSlot` + exact HRA-registered conduction wave & intracavity RBC flow
 *    (ZERO misaligned pipes, ZERO floating pulmonary vein stubs, ZERO exterior noodles!)
 * 2) `proceduralGroup`: clean thick-wall teaching cutaway with tightly-seated vessels,
 *    chordae tendineae, papillary muscles, hinged valves, and epicardial coronary tree.
 * 3) `circulationGroup`: crisp systemic & pulmonary loops around the heart.
 */
export function buildHeartRig(): HeartRig {
  const root = new THREE.Group()
  const heroGroup = new THREE.Group()
  root.add(heroGroup)

  const clipPlane = new THREE.Plane(new THREE.Vector3(0, 0, -1), 0.36)
  const textures = createHeartTextures()
  const pickables: THREE.Object3D[] = []

  // --- Shared studio materials for Procedural thick-wall cutaway (deep oxblood-crimson, NOT pink!) ---
  const makeMyoMat = (tint: number, roughness = 0.62) =>
    new THREE.MeshPhysicalMaterial({
      color: tint,
      map: textures.myocardiumColor,
      bumpMap: textures.myocardiumBump,
      bumpScale: 0.038,
      roughnessMap: textures.myocardiumRoughness,
      roughness,
      metalness: 0.02,
      clearcoat: 0.16,
      clearcoatRoughness: 0.52,
      sheen: 0.24,
      sheenColor: new THREE.Color(0xc4605c),
      sheenRoughness: 0.78,
      emissive: new THREE.Color(0x1f070c),
      emissiveIntensity: 0.32,
      side: THREE.DoubleSide,
      clippingPlanes: [clipPlane],
    })

  const makeInnerCavityMat = (tint: number) =>
    new THREE.MeshStandardMaterial({
      color: tint,
      map: textures.endocardiumColor,
      bumpMap: textures.myocardiumBump,
      bumpScale: 0.048,
      roughness: 0.68,
      metalness: 0.02,
      emissive: new THREE.Color(0x1d060b),
      emissiveIntensity: 0.42,
      side: THREE.BackSide,
      clippingPlanes: [clipPlane],
    })

  const lvOuterMat = makeMyoMat(0x9c2832, 0.58)
  const lvInnerMat = makeInnerCavityMat(0x6e1824)
  const rvOuterMat = makeMyoMat(0x822838, 0.62)
  const rvInnerMat = makeInnerCavityMat(0x3a2a4d)
  const septumMat = makeMyoMat(0x8e242e, 0.62)
  const raMat = makeMyoMat(0x78283b, 0.62)
  const laMat = makeMyoMat(0x962c38, 0.6)

  // =========================================================================
  // 1) REAL HuBMAP HRA ANATOMY LAYER (zero floating PVC pipes!)
  // =========================================================================
  const hraSlot = new THREE.Group()
  heroGroup.add(hraSlot)

  // Conduction Pathway tightly calibrated to real heart-nodes.json coordinates!
  //   RA=[-0.79,-0.08,0.00], Tricuspid=[-0.43,-0.31,0.22], RV=[0.06,0.00,0.37]
  //   LA=[-0.54,0.32,-0.35], Mitral=[-0.16,0.01,-0.21], LV=[0.39,-0.13,-0.12]
  //   Septum=[0.21,-0.25,0.15], Aortic=[-0.40,0.33,0.08], Pulm=[-0.28,0.64,0.42]
  const hraConductionGroup = new THREE.Group()
  heroGroup.add(hraConductionGroup)

  const makeCondMat = () =>
    new THREE.MeshStandardMaterial({
      color: 0xffe49c,
      emissive: new THREE.Color(0xffb830),
      emissiveIntensity: 0.45,
      roughness: 0.25,
      transparent: true,
      opacity: 0.92,
      depthTest: true,
    })
  const condMats = {
    sa: makeCondMat(),
    internodal: makeCondMat(),
    av: makeCondMat(),
    his: makeCondMat(),
    branches: makeCondMat(),
    purkinje: makeCondMat(),
  }

  const hraSaPos = new THREE.Vector3(-0.76, 0.22, 0.08)
  const hraAvPos = new THREE.Vector3(-0.40, -0.06, 0.02)
  const hraHisPos = new THREE.Vector3(-0.18, -0.14, 0.08)

  const hraSaNode = new THREE.Mesh(new THREE.SphereGeometry(0.052, 16, 16), condMats.sa)
  hraSaNode.position.copy(hraSaPos)
  tagPickable(hraSaNode, 'sa', pickables)
  hraConductionGroup.add(hraSaNode)

  const hraAvNode = new THREE.Mesh(new THREE.SphereGeometry(0.048, 16, 16), condMats.av)
  hraAvNode.position.copy(hraAvPos)
  tagPickable(hraAvNode, 'av', pickables)
  hraConductionGroup.add(hraAvNode)

  // Slender internal electrical tracts tucked cleanly INSIDE RA -> septum -> ventricles!
  hraConductionGroup.add(
    createTubeFromPoints([[-0.76, 0.22, 0.08], [-0.62, 0.08, 0.06], [-0.40, -0.06, 0.02]], 0.011, condMats.internodal, 14, 6),
    createTubeFromPoints([[-0.76, 0.22, 0.08], [-0.64, 0.28, -0.12], [-0.52, 0.28, -0.26]], 0.01, condMats.internodal, 14, 6),
  )
  const hraHisTube = createTubeFromPoints([[-0.40, -0.06, 0.02], [-0.18, -0.14, 0.08], [0.06, -0.24, 0.14]], 0.015, condMats.his, 14, 6)
  tagPickable(hraHisTube, 'his', pickables)
  hraConductionGroup.add(hraHisTube)

  // Left & Right bundle branches curving neatly along real interventricular septum
  const hraLbb = createTubeFromPoints([[0.06, -0.24, 0.14], [0.28, -0.32, 0.06], [0.46, -0.28, -0.06], [0.54, -0.12, -0.12]], 0.012, condMats.branches, 16, 6)
  const hraRbb = createTubeFromPoints([[0.06, -0.24, 0.14], [0.16, -0.16, 0.26], [0.18, 0.04, 0.34], [0.04, 0.24, 0.36]], 0.011, condMats.branches, 16, 6)
  hraConductionGroup.add(hraLbb, hraRbb)

  // Soft additive glow sprites on SA/AV/His/Apex (cinematic bioluminescent heartbeat pulse!)
  const makeGlow = (pos: THREE.Vector3, scale: number) => {
    const sp = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: textures.glowSprite,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        opacity: 0.55,
      }),
    )
    sp.position.copy(pos)
    sp.scale.setScalar(scale)
    hraConductionGroup.add(sp)
    return sp
  }
  const saGlow = makeGlow(hraSaPos, 0.28)
  const avGlow = makeGlow(hraAvPos, 0.25)
  const hisGlow = makeGlow(hraHisPos, 0.20)
  const lvWaveGlow = makeGlow(new THREE.Vector3(0.42, -0.18, 0.02), 0.38)
  const rvWaveGlow = makeGlow(new THREE.Vector3(0.08, -0.06, 0.32), 0.30)

  const blockCross = new THREE.Mesh(
    new THREE.RingGeometry(0.068, 0.098, 24),
    new THREE.MeshBasicMaterial({ color: 0xff5a5a, side: THREE.DoubleSide, transparent: true, opacity: 0.9 }),
  )
  blockCross.position.copy(hraAvPos).add(new THREE.Vector3(0, 0, 0.06))
  blockCross.visible = false
  hraConductionGroup.add(blockCross)

  // Intracavity RBC Blood Flow strictly INSIDE the real HRA chambers!
  const hraFlowGroup = new THREE.Group()
  heroGroup.add(hraFlowGroup)

  const hraDeoxCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.76, 0.06, 0.02),
    new THREE.Vector3(-0.44, -0.26, 0.20),
    new THREE.Vector3(-0.04, -0.16, 0.34),
    new THREE.Vector3(0.02, 0.14, 0.36),
    new THREE.Vector3(-0.24, 0.58, 0.40),
  ])
  const hraOxCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.52, 0.30, -0.32),
    new THREE.Vector3(-0.18, 0.02, -0.20),
    new THREE.Vector3(0.32, -0.18, -0.10),
    new THREE.Vector3(0.24, 0.04, -0.04),
    new THREE.Vector3(-0.34, 0.32, 0.06),
  ])
  const procDeoxCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.56, 1.48, -0.06),  // SVC
    new THREE.Vector3(-0.56, 0.58, 0.06),   // RA
    new THREE.Vector3(-0.42, 0.20, 0.08),   // Tricuspid
    new THREE.Vector3(-0.34, -0.36, 0.10),  // RV
    new THREE.Vector3(-0.14, 0.30, 0.24),   // Pulmonary valve
    new THREE.Vector3(0.08, 0.94, 0.14),    // Pulmonary trunk
  ])
  const procOxCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.86, 0.68, -0.20),   // Pulmonary vein
    new THREE.Vector3(0.46, 0.60, -0.10),   // LA
    new THREE.Vector3(0.36, 0.22, -0.06),   // Mitral
    new THREE.Vector3(0.36, -0.44, -0.04),  // LV
    new THREE.Vector3(0.11, 0.32, -0.02),   // Aortic valve
    new THREE.Vector3(0.18, 1.24, -0.08),   // Aortic arch
  ])

  const rbcCount = 180
  const rbcGeo = createRbcGeometry()
  const rbcMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.42,
    metalness: 0.02,
    clearcoat: 0.35,
    emissive: new THREE.Color(0x1e080e),
    emissiveIntensity: 0.25,
  })
  const hraRbcMesh = new THREE.InstancedMesh(rbcGeo, rbcMat, rbcCount)
  hraRbcMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  const rbcBlue = new THREE.Color(0x4b82c4)
  const rbcRed = new THREE.Color(0xd94848)
  const rbcPhases = new Float32Array(rbcCount)
  const rbcJitter = new Float32Array(rbcCount * 3)
  for (let i = 0; i < rbcCount; i++) {
    rbcPhases[i] = i / (rbcCount * 0.5)
    const s = (i * 1.6180339887) % 1
    const t = ((i * 2.718281828) % 1) - 0.5
    rbcJitter[i * 3] = (s - 0.5) * 0.14
    rbcJitter[i * 3 + 1] = t * 0.11
    rbcJitter[i * 3 + 2] = (((i * 3.14159) % 1) - 0.5) * 0.12
    hraRbcMesh.setColorAt(i, i < rbcCount / 2 ? rbcBlue : rbcRed)
  }
  if (hraRbcMesh.instanceColor) hraRbcMesh.instanceColor.needsUpdate = true
  hraFlowGroup.add(hraRbcMesh)

  // =========================================================================
  // 2) PROCEDURAL THICK-WALL TEACHING CUTAWAY (100% self-consistent geometry!)
  // =========================================================================
  const proceduralGroup = new THREE.Group()
  proceduralGroup.visible = false
  proceduralGroup.rotation.set(0.06, 0.12, 0.14)
  heroGroup.add(proceduralGroup)

  const ventriclesGroup = new THREE.Group()
  proceduralGroup.add(ventriclesGroup)

  const lvGroup = new THREE.Group()
  lvGroup.position.set(0.36, -0.34, -0.06)
  ventriclesGroup.add(lvGroup)
  const lvOuter = new THREE.Mesh(createSculptedChamber(0.68, 0.96, 0.62, 0.85, 0.14, 0.12, 40), lvOuterMat)
  tagPickable(lvOuter, 'lv', pickables)
  lvGroup.add(lvOuter)
  const lvInner = new THREE.Mesh(createSculptedChamber(0.42, 0.72, 0.38, 0.88, 0.10, 0.09, 32), lvInnerMat)
  lvInner.position.set(0.02, 0.08, 0.0)
  lvGroup.add(lvInner)

  const rvGroup = new THREE.Group()
  rvGroup.position.set(-0.34, -0.26, 0.10)
  rvGroup.rotation.z = -0.14
  ventriclesGroup.add(rvGroup)
  const rvOuter = new THREE.Mesh(createSculptedChamber(0.60, 0.82, 0.54, 0.72, 0.16, 0.10, 38), rvOuterMat)
  tagPickable(rvOuter, 'rv', pickables)
  rvGroup.add(rvOuter)
  const rvInner = new THREE.Mesh(createSculptedChamber(0.50, 0.70, 0.44, 0.74, 0.13, 0.09, 30), rvInnerMat)
  rvInner.position.set(0.02, 0.06, 0.0)
  rvGroup.add(rvInner)

  const sepGeo = new THREE.CylinderGeometry(0.11, 0.16, 1.38, 22, 16)
  sepGeo.scale(1.0, 1.0, 3.0)
  const septum = new THREE.Mesh(sepGeo, septumMat)
  septum.position.set(-0.02, -0.28, 0.0)
  septum.rotation.z = 0.08
  tagPickable(septum, 'septum', pickables)
  ventriclesGroup.add(septum)

  const papMat = new THREE.MeshStandardMaterial({ color: 0x6c1a24, roughness: 0.62, clippingPlanes: [clipPlane] })
  const chordaeMat = new THREE.MeshBasicMaterial({ color: 0xdfd3be, transparent: true, opacity: 0.8, clippingPlanes: [clipPlane] })
  const addPapillaryAndChordae = (base: [number, number, number], target: [number, number, number]) => {
    const pap = new THREE.Mesh(new THREE.ConeGeometry(0.064, 0.26, 12), papMat)
    pap.position.set(base[0], base[1], base[2])
    ventriclesGroup.add(pap)
    for (let i = -1; i <= 1; i++) {
      ventriclesGroup.add(
        createTubeFromPoints(
          [
            [base[0], base[1] + 0.11, base[2]],
            [(base[0] + target[0]) * 0.5 + i * 0.03, (base[1] + target[1]) * 0.5, (base[2] + target[2]) * 0.5 + i * 0.02],
            [target[0] + i * 0.07, target[1], target[2] + i * 0.03],
          ],
          0.008,
          chordaeMat,
          10,
          5,
        ),
      )
    }
  }
  addPapillaryAndChordae([0.46, -0.66, 0.02], [0.36, 0.14, -0.02])
  addPapillaryAndChordae([0.28, -0.62, -0.14], [0.32, 0.14, -0.10])
  addPapillaryAndChordae([-0.46, -0.58, 0.12], [-0.40, 0.14, 0.08])
  addPapillaryAndChordae([-0.26, -0.56, 0.18], [-0.30, 0.14, 0.12])

  const atriaGroup = new THREE.Group()
  proceduralGroup.add(atriaGroup)
  const raMesh = new THREE.Mesh(createSculptedChamber(0.42, 0.44, 0.40, 0.15, -0.05, 0.0, 28), raMat)
  raMesh.position.set(-0.56, 0.58, 0.06)
  tagPickable(raMesh, 'ra', pickables)
  atriaGroup.add(raMesh)
  const raInner = new THREE.Mesh(createSculptedChamber(0.35, 0.37, 0.33, 0.15, -0.04, 0.0, 22), rvInnerMat)
  raInner.position.copy(raMesh.position)
  atriaGroup.add(raInner)

  const laMesh = new THREE.Mesh(createSculptedChamber(0.44, 0.42, 0.40, 0.15, 0.04, -0.04, 28), laMat)
  laMesh.position.set(0.46, 0.62, -0.12)
  tagPickable(laMesh, 'la', pickables)
  atriaGroup.add(laMesh)
  const laInner = new THREE.Mesh(createSculptedChamber(0.36, 0.35, 0.33, 0.15, 0.03, -0.03, 22), lvInnerMat)
  laInner.position.copy(laMesh.position)
  atriaGroup.add(laInner)

  // Tightly seated procedural great vessels (NO floating pulmonary vein stubs!)
  const aortaMat = new THREE.MeshPhysicalMaterial({ color: 0xa2333b, roughness: 0.6, clearcoat: 0.14, side: THREE.DoubleSide, clippingPlanes: [clipPlane] })
  const veinBlueMat = new THREE.MeshPhysicalMaterial({ color: 0x3b608c, roughness: 0.62, clearcoat: 0.12, side: THREE.DoubleSide, clippingPlanes: [clipPlane] })
  const aortaArch = createTubeFromPoints(
    [[0.10, 0.30, -0.04], [0.22, 0.86, -0.04], [0.16, 1.28, -0.08], [-0.08, 1.42, -0.16], [-0.24, 1.24, -0.32], [-0.18, 0.35, -0.44]],
    0.18, aortaMat, 48, 16,
  )
  tagPickable(aortaArch, 'aorta', pickables)
  proceduralGroup.add(aortaArch)
  proceduralGroup.add(
    createTubeFromPoints([[0.10, 1.36, -0.10], [0.15, 1.68, -0.08]], 0.064, aortaMat, 10, 10),
    createTubeFromPoints([[-0.03, 1.42, -0.14], [-0.04, 1.72, -0.14]], 0.052, aortaMat, 10, 10),
    createTubeFromPoints([[-0.18, 1.36, -0.22], [-0.24, 1.68, -0.22]], 0.058, aortaMat, 10, 10),
  )
  const pulmTrunk = createTubeFromPoints([[-0.14, 0.24, 0.24], [-0.06, 0.72, 0.24], [0.10, 0.96, 0.14], [0.46, 0.98, -0.04]], 0.145, veinBlueMat, 32, 14)
  tagPickable(pulmTrunk, 'pulmonary-trunk', pickables)
  proceduralGroup.add(pulmTrunk)
  proceduralGroup.add(createTubeFromPoints([[0.02, 0.94, 0.18], [-0.46, 0.94, -0.02], [-0.88, 0.90, -0.14]], 0.098, veinBlueMat, 18, 12))
  proceduralGroup.add(createTubeFromPoints([[-0.56, 0.68, -0.04], [-0.58, 1.36, -0.08], [-0.56, 1.68, -0.08]], 0.125, veinBlueMat, 18, 12))
  // Pulmonary veins seated directly into LA wall with ZERO gap!
  proceduralGroup.add(
    createTubeFromPoints([[0.58, 0.66, -0.14], [0.98, 0.70, -0.22]], 0.066, aortaMat, 10, 10),
    createTubeFromPoints([[0.58, 0.52, -0.18], [0.96, 0.50, -0.28]], 0.066, aortaMat, 10, 10),
  )

  const tricuspid = createValveRig(3, 0.24, 0xe8ddca, clipPlane, -1)
  tricuspid.group.position.set(-0.42, 0.20, 0.08)
  tricuspid.group.rotation.z = -0.14
  tagPickable(tricuspid.group, 'tricuspid', pickables)
  proceduralGroup.add(tricuspid.group)

  const mitral = createValveRig(2, 0.22, 0xeee4d0, clipPlane, -1)
  mitral.group.position.set(0.36, 0.22, -0.06)
  mitral.group.rotation.z = 0.14
  tagPickable(mitral.group, 'mitral', pickables)
  proceduralGroup.add(mitral.group)

  const pulmonary = createValveRig(3, 0.145, 0xe6dcc8, clipPlane, 1)
  pulmonary.group.position.set(-0.13, 0.30, 0.24)
  tagPickable(pulmonary.group, 'pulmonary', pickables)
  proceduralGroup.add(pulmonary.group)

  const aortic = createValveRig(3, 0.15, 0xf2e8d4, clipPlane, 1)
  aortic.group.position.set(0.11, 0.32, -0.02)
  tagPickable(aortic.group, 'aortic', pickables)
  proceduralGroup.add(aortic.group)

  // Procedural Coronary Tree (only visible in procedural mode so ZERO floating tubes on HRA!)
  const procCoronaryGroup = new THREE.Group()
  proceduralGroup.add(procCoronaryGroup)
  const makeCorMat = () => new THREE.MeshPhysicalMaterial({ color: 0xd84646, roughness: 0.46, clearcoat: 0.2, emissive: new THREE.Color(0x280508), emissiveIntensity: 0.35, clippingPlanes: [clipPlane] })
  const ladMat = makeCorMat()
  const rcaMat = makeCorMat()
  const lcxMat = makeCorMat()
  const ladMain = createTubeFromPoints([[0.02, 0.24, 0.36], [0.06, -0.06, 0.40], [0.12, -0.40, 0.34], [0.22, -0.76, 0.22]], 0.017, ladMat, 22, 7)
  tagPickable(ladMain, 'lad', pickables)
  const rcaMain = createTubeFromPoints([[-0.10, 0.24, 0.34], [-0.44, 0.16, 0.36], [-0.66, -0.08, 0.24], [-0.56, -0.42, 0.16]], 0.017, rcaMat, 22, 7)
  tagPickable(rcaMain, 'rca', pickables)
  const lcxMain = createTubeFromPoints([[0.08, 0.24, 0.32], [0.42, 0.18, 0.30], [0.68, -0.04, 0.16], [0.70, -0.28, -0.04]], 0.016, lcxMat, 22, 7)
  tagPickable(lcxMain, 'lcx', pickables)
  procCoronaryGroup.add(ladMain, rcaMain, lcxMain)

  const makeStenosisRing = (pos: [number, number, number], rot: [number, number, number]) => {
    const r = new THREE.Mesh(
      new THREE.TorusGeometry(0.06, 0.016, 10, 22),
      new THREE.MeshBasicMaterial({ color: 0xffd166, transparent: true, opacity: 0.94 }),
    )
    r.position.set(pos[0], pos[1], pos[2])
    r.rotation.set(rot[0], rot[1], rot[2])
    r.visible = false
    procCoronaryGroup.add(r)
    return r
  }
  const stenosisRings: Record<Exclude<OcclusionMode, 'none'>, THREE.Mesh> = {
    lad: makeStenosisRing([0.11, 0.02, 0.56], [0.2, 0.1, 0]),
    rca: makeStenosisRing([-0.54, 0.18, 0.42], [0.2, 0.8, 0]),
    lcx: makeStenosisRing([0.56, 0.18, 0.36], [0.1, -0.7, 0]),
  }

  // =========================================================================
  // 3) DUAL CIRCULATION OVERVIEW (clean translucent loops + lungs)
  // =========================================================================
  const circulationGroup = new THREE.Group()
  circulationGroup.visible = false
  root.add(circulationGroup)

  const lungMat = new THREE.MeshPhysicalMaterial({ color: 0x3b6588, roughness: 0.8, transparent: true, opacity: 0.16, depthWrite: false })
  const lungGeo = new THREE.SphereGeometry(0.95, 24, 24)
  lungGeo.scale(0.84, 1.24, 0.62)
  const lungL = new THREE.Mesh(lungGeo, lungMat)
  lungL.position.set(2.55, 0.65, -0.25)
  const lungR = new THREE.Mesh(lungGeo, lungMat)
  lungR.position.set(-2.55, 0.65, -0.25)
  circulationGroup.add(lungL, lungR)

  const pulmLoopMat = new THREE.MeshBasicMaterial({ color: 0x528cd4, transparent: true, opacity: 0.32 })
  const pulmLoopR = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.28, 0.58, 0.36), new THREE.Vector3(1.25, 0.88, 0.0), new THREE.Vector3(2.65, 0.68, -0.25),
    new THREE.Vector3(2.25, 0.25, -0.32), new THREE.Vector3(-0.48, 0.30, -0.30),
  ])
  const pulmLoopL = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.28, 0.58, 0.36), new THREE.Vector3(-1.35, 0.88, 0.0), new THREE.Vector3(-2.65, 0.68, -0.25),
    new THREE.Vector3(-2.25, 0.25, -0.32), new THREE.Vector3(-0.54, 0.30, -0.30),
  ])
  circulationGroup.add(
    new THREE.Mesh(new THREE.TubeGeometry(pulmLoopR, 48, 0.055, 10, false), pulmLoopMat),
    new THREE.Mesh(new THREE.TubeGeometry(pulmLoopL, 48, 0.055, 10, false), pulmLoopMat),
  )

  const sysArtMat = new THREE.MeshBasicMaterial({ color: 0xe05252, transparent: true, opacity: 0.3 })
  const sysVenMat = new THREE.MeshBasicMaterial({ color: 0x3b7ec9, transparent: true, opacity: 0.28 })
  const upperLoop = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.34, 0.32, 0.08), new THREE.Vector3(-0.08, 1.95, -0.10), new THREE.Vector3(0.55, 2.55, -0.14),
    new THREE.Vector3(-0.62, 2.35, -0.20), new THREE.Vector3(-0.78, 0.12, -0.02),
  ])
  const lowerLoop = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.34, 0.32, 0.08), new THREE.Vector3(0.28, -2.4, -0.22), new THREE.Vector3(-0.28, -2.7, -0.18),
    new THREE.Vector3(-0.82, -1.6, -0.14), new THREE.Vector3(-0.78, -0.08, -0.02),
  ])
  circulationGroup.add(
    new THREE.Mesh(new THREE.TubeGeometry(upperLoop, 48, 0.055, 10, false), sysArtMat),
    new THREE.Mesh(new THREE.TubeGeometry(lowerLoop, 48, 0.055, 10, false), sysVenMat),
  )

  // Continuous closed RBC ride-along path synced with describeRbcLoopStop
  const rbcRideCurve = new THREE.CatmullRomCurve3(
    [
      new THREE.Vector3(-0.88, 0.85, -0.02), // 0.00 SVC -> RA
      new THREE.Vector3(-0.76, -0.04, 0.02), // 0.12 RA
      new THREE.Vector3(-0.42, -0.28, 0.20), // 0.20 Tricuspid
      new THREE.Vector3(0.04, -0.04, 0.34),  // 0.26 RV
      new THREE.Vector3(-0.26, 0.60, 0.40),  // 0.32 Pulmonary valve
      new THREE.Vector3(1.65, 0.82, -0.10),  // 0.40 Lung
      new THREE.Vector3(2.45, 0.45, -0.28),  // 0.46 Lung cap
      new THREE.Vector3(-0.52, 0.32, -0.32), // 0.54 LA
      new THREE.Vector3(-0.18, 0.02, -0.20), // 0.62 Mitral
      new THREE.Vector3(0.36, -0.14, -0.10), // 0.68 LV
      new THREE.Vector3(-0.36, 0.33, 0.08),  // 0.76 Aortic valve
      new THREE.Vector3(0.02, 1.85, -0.10),  // 0.84 Systemic art
      new THREE.Vector3(-0.62, 1.95, -0.16), // 0.92 Systemic ven return
      new THREE.Vector3(-0.88, 0.85, -0.02),
    ],
    true,
    'catmullrom',
    0.5,
  )

  // Scratch objects
  const dummy = new THREE.Object3D()
  const tmpPos = new THREE.Vector3()
  const tmpTan = new THREE.Vector3()
  const ischemicColor = new THREE.Color(0x32122d)
  const lvBaseColor = new THREE.Color(0x9c2832)
  const rvBaseColor = new THREE.Color(0x822838)
  const sepBaseColor = new THREE.Color(0x8e242e)
  const healthyCor = new THREE.Color(0xe24c4c)
  const blockedCor = new THREE.Color(0x4a1d36)
  const s1Emissive = new THREE.Color(0xffd166)
  const flowOffsets = { deox: 0, ox: 0 }
  let prevElapsed = 0

  const updateValve = (rig: ValveRig, open: number, flash: number, isSelected: boolean) => {
    for (const leaf of rig.leaflets) leaf.pivot.rotation.z = open * leaf.openAngle
    rig.ringMat.emissive.copy(s1Emissive)
    rig.ringMat.emissiveIntensity = isSelected ? 0.95 : flash * 1.3
  }

  const update: HeartRig['update'] = (frame, elapsedSec, cut, view, anatomyMode, flags) => {
    const dt = Math.min(0.05, Math.max(0, elapsedSec - prevElapsed))
    prevElapsed = elapsedSec

    buildCutPlaneFromState(cut, clipPlane)

    const isHra = anatomyMode === 'hra'
    hraSlot.visible = isHra
    proceduralGroup.visible = !isHra
    circulationGroup.visible = view === 'circulation' || view === 'rbc-ride'

    // Mechanical heartbeat pump with subtle apex-base twist
    const vc = frame.ventricularContraction
    const ac = frame.atrialContraction
    const afibWobble = frame.atrialFibrillation * Math.sin(elapsedSec * 29) * 0.015
    const s = 1 - vc * 0.09
    const sy = 1 - vc * 0.06
    hraSlot.scale.set(s, sy, s * (1 - vc * 0.02))
    hraSlot.rotation.y = vc * 0.055 + afibWobble

    ventriclesGroup.scale.set(1 - vc * 0.11, 1 - vc * 0.075, 1 - vc * 0.09)
    ventriclesGroup.rotation.y = vc * 0.075
    atriaGroup.scale.set(1 - ac * 0.07 + afibWobble, 1 - ac * 0.04, 1 - ac * 0.07)

    // Ischemia coloring on procedural chambers
    const isch = frame.ischemia
    lvOuterMat.color.copy(lvBaseColor).lerp(ischemicColor, Math.max(isch.anteriorLv * 0.85, isch.lateralLv * 0.72))
    rvOuterMat.color.copy(rvBaseColor).lerp(ischemicColor, isch.inferiorRv * 0.82)
    septumMat.color.copy(sepBaseColor).lerp(ischemicColor, isch.septum * 0.78)

    // Coronary arteries (procedural mode only)
    procCoronaryGroup.visible = flags.showCoronary
    ladMat.color.copy(isch.occludedVessel === 'lad' ? blockedCor : healthyCor)
    rcaMat.color.copy(isch.occludedVessel === 'rca' ? blockedCor : healthyCor)
    lcxMat.color.copy(isch.occludedVessel === 'lcx' ? blockedCor : healthyCor)
    const ringPulse = 1 + 0.16 * Math.sin(elapsedSec * 7.5)
    for (const key of ['lad', 'rca', 'lcx'] as const) {
      const r = stenosisRings[key]
      r.visible = isch.occludedVessel === key && flags.showCoronary
      if (r.visible) r.scale.setScalar(ringPulse)
    }

    updateValve(valves.tricuspid, frame.tricuspidOpen, frame.s1Flash, flags.selectedPart === 'tricuspid')
    updateValve(valves.mitral, frame.mitralOpen, frame.s1Flash, flags.selectedPart === 'mitral')
    updateValve(valves.pulmonary, frame.pulmonaryOpen, frame.s2Flash, flags.selectedPart === 'pulmonary')
    updateValve(valves.aortic, frame.aorticOpen, frame.s2Flash, flags.selectedPart === 'aortic')

    // Electrical conduction wave inside real HRA heart
    hraConductionGroup.visible = flags.showConduction && isHra
    if (flags.showConduction) {
      const c = frame.conduction
      condMats.sa.emissiveIntensity = 0.25 + c.sa * 2.5
      condMats.internodal.emissiveIntensity = 0.2 + c.internodal * 2.1
      condMats.av.emissiveIntensity = 0.25 + c.av * 2.6
      condMats.his.emissiveIntensity = 0.2 + c.his * 2.5
      condMats.branches.emissiveIntensity = 0.18 + c.bundleBranches * 2.4
      condMats.purkinje.emissiveIntensity = 0.15 + c.purkinje * 2.6

      saGlow.scale.setScalar(0.18 + c.sa * 0.28)
      ;(saGlow.material as THREE.SpriteMaterial).opacity = 0.22 + c.sa * 0.72
      avGlow.scale.setScalar(0.16 + c.av * 0.28)
      ;(avGlow.material as THREE.SpriteMaterial).opacity = 0.18 + c.av * 0.72
      hisGlow.scale.setScalar(0.14 + c.his * 0.24)
      ;(hisGlow.material as THREE.SpriteMaterial).opacity = 0.14 + c.his * 0.68
      lvWaveGlow.scale.setScalar(0.20 + c.purkinje * 0.42)
      ;(lvWaveGlow.material as THREE.SpriteMaterial).opacity = c.purkinje * 0.55
      rvWaveGlow.scale.setScalar(0.16 + c.purkinje * 0.34)
      ;(rvWaveGlow.material as THREE.SpriteMaterial).opacity = c.purkinje * 0.48

      blockCross.visible = c.blockedAtAv && c.av > 0.12
      if (blockCross.visible) blockCross.scale.setScalar(0.95 + 0.32 * Math.sin(elapsedSec * 12))
    }

    // Pulsatile RBC flow strictly inside HRA cavities
    hraFlowGroup.visible = flags.showFlow
    if (flags.showFlow) {
      const rateScale = frame.effectiveBpm / 72
      flowOffsets.deox = (flowOffsets.deox + dt * (0.14 + frame.pulmonaryOpen * 0.46) * rateScale) % 1
      flowOffsets.ox = (flowOffsets.ox + dt * (0.14 + frame.aorticOpen * 0.50) * rateScale) % 1

      const half = rbcCount / 2
      for (let i = 0; i < rbcCount; i++) {
        const isOx = i >= half
        const u = ((rbcPhases[i] + (isOx ? flowOffsets.ox : flowOffsets.deox)) % 1 + 1) % 1
        const curve = isHra ? (isOx ? hraOxCurve : hraDeoxCurve) : (isOx ? procOxCurve : procDeoxCurve)
        curve.getPointAt(u, tmpPos)
        curve.getTangentAt(u, tmpTan)
        tmpPos.x += rbcJitter[i * 3]
        tmpPos.y += rbcJitter[i * 3 + 1]
        tmpPos.z += rbcJitter[i * 3 + 2]
        dummy.position.copy(tmpPos)
        dummy.lookAt(tmpPos.x + tmpTan.x, tmpPos.y + tmpTan.y, tmpPos.z + tmpTan.z)
        dummy.rotateX(i * 0.73 + elapsedSec * 1.4)
        dummy.rotateZ(i * 1.19 + elapsedSec * 0.9)
        dummy.scale.setScalar(view === 'circulation' ? 1.25 : 0.95)
        dummy.updateMatrix()
        hraRbcMesh.setMatrixAt(i, dummy.matrix)
      }
      hraRbcMesh.instanceMatrix.needsUpdate = true
    }
  }

  const valves = { tricuspid, mitral, pulmonary, aortic }

  const dispose = () => {
    textures.dispose()
    root.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.InstancedMesh) {
        obj.geometry.dispose()
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose())
        else obj.material.dispose()
      }
      if (obj instanceof THREE.Sprite) obj.material.dispose()
    })
  }

  return {
    root,
    heroGroup,
    hraSlot,
    proceduralGroup,
    circulationGroup,
    clipPlane,
    textures,
    lvOuterMat,
    rvOuterMat,
    septumMat,
    raMat,
    laMat,
    valves,
    hraConductionGroup,
    hraFlowGroup,
    procCoronaryGroup,
    rbcRideCurve,
    pickables,
    update,
    dispose,
  }
}
