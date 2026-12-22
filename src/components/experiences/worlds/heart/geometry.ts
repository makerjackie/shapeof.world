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
  circulationGroup: THREE.Group
  clipPlane: THREE.Plane
  clipVisualizer: THREE.Mesh
  textures: HeartTextureSet
  atriaGroup: THREE.Group
  ventriclesGroup: THREE.Group
  lvOuterMat: THREE.MeshPhysicalMaterial
  lvInnerMat: THREE.MeshStandardMaterial
  rvOuterMat: THREE.MeshPhysicalMaterial
  rvInnerMat: THREE.MeshStandardMaterial
  septumMat: THREE.MeshPhysicalMaterial
  raMat: THREE.MeshPhysicalMaterial
  laMat: THREE.MeshPhysicalMaterial
  ladMat: THREE.MeshPhysicalMaterial
  rcaMat: THREE.MeshPhysicalMaterial
  lcxMat: THREE.MeshPhysicalMaterial
  stenosisRings: Record<Exclude<OcclusionMode, 'none'>, THREE.Mesh>
  valves: {
    tricuspid: ValveRig
    mitral: ValveRig
    pulmonary: ValveRig
    aortic: ValveRig
  }
  conductionGroup: THREE.Group
  conductionMats: {
    sa: THREE.MeshStandardMaterial
    internodal: THREE.MeshStandardMaterial
    av: THREE.MeshStandardMaterial
    his: THREE.MeshStandardMaterial
    branches: THREE.MeshStandardMaterial
    purkinje: THREE.MeshStandardMaterial
  }
  conductionGlows: {
    sa: THREE.Sprite
    av: THREE.Sprite
    his: THREE.Sprite
    blockCross: THREE.Mesh
  }
  coronaryGroup: THREE.Group
  flowGroup: THREE.Group
  rbcMesh: THREE.InstancedMesh
  rbcRideCurve: THREE.CatmullRomCurve3
  systemicLoopCurve: THREE.CatmullRomCurve3
  pulmonaryLoopCurve: THREE.CatmullRomCurve3
  pickables: THREE.Object3D[]
  update: (frame: CardiacFrame, elapsedSec: number, cut: CutPlaneState, view: ViewMode, flags: {
    showConduction: boolean
    showFlow: boolean
    showCoronary: boolean
    selectedPart: CardiacPartId | null
  }) => void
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
  const normal = new THREE.Vector3(
    Math.sin(az) * cosT,
    Math.sin(tilt),
    Math.cos(az) * cosT,
  ).normalize()
  // Plane keeps points where dot(normal, p) + constant >= 0.
  // So flipping normal points toward front (+Z) -> negative normal cuts away front half!
  normal.negate()
  target.set(normal, cut.depth)
}

/** Creates a biconcave red blood cell disc BufferGeometry. */
function createRbcGeometry(): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = []
  const steps = 14
  for (let i = 0; i <= steps; i++) {
    const t = i / steps
    const r = t * 0.036
    const u = r / 0.036
    const halfH = 0.012 * Math.sqrt(Math.max(0, 1 - u * u)) * (0.28 + 1.35 * u * u - 0.56 * Math.pow(u, 4))
    pts.push(new THREE.Vector2(Math.max(0.001, r), halfH))
  }
  for (let i = steps; i >= 0; i--) {
    const t = i / steps
    const r = t * 0.048
    const u = r / 0.048
    const halfH = -0.012 * Math.sqrt(Math.max(0, 1 - u * u)) * (0.28 + 1.35 * u * u - 0.56 * Math.pow(u, 4))
    pts.push(new THREE.Vector2(Math.max(0.001, r), halfH))
  }
  const geo = new THREE.LatheGeometry(pts, 14)
  geo.rotateX(Math.PI * 0.5)
  geo.computeVertexNormals()
  return geo
}

/** Creates a sculpted organic tapered chamber mesh via vertex deformation of a high-seg sphere. */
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
    const yn = v.y // -1 apex .. +1 base
    const taper = 1 - apexTaper * Math.max(0, -yn) * 0.68
    const baseFlatten = yn > 0.45 ? 1 - (yn - 0.45) * 0.25 : 1
    let x = v.x * radiusX * taper + curveX * Math.pow(Math.max(0, -yn), 1.45)
    let y = v.y * radiusY * baseFlatten
    let z = v.z * radiusZ * taper + curveZ * Math.pow(Math.max(0, -yn), 1.3)
    // Subtle organic muscular contour modulation
    const ripple = 1 + 0.025 * Math.sin(v.x * 4.5 + v.y * 3.1) * Math.cos(v.z * 4.2)
    x *= ripple
    z *= ripple
    pos.setXYZ(i, x, y, z)
  }
  geo.computeVertexNormals()
  return geo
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
    color: 0xd6c4a4,
    roughness: 0.48,
    metalness: 0.08,
    emissive: new THREE.Color(0x000000),
    emissiveIntensity: 0,
    clippingPlanes: [clipPlane],
  })
  const ring = new THREE.Mesh(new THREE.TorusGeometry(radius, radius * 0.14, 12, 28), ringMat)
  ring.rotation.x = Math.PI * 0.5
  group.add(ring)

  const leafletMat = new THREE.MeshPhysicalMaterial({
    color,
    roughness: 0.36,
    metalness: 0.02,
    clearcoat: 0.35,
    clearcoatRoughness: 0.28,
    side: THREE.DoubleSide,
    clippingPlanes: [clipPlane],
  })

  const leaflets: ValveRig['leaflets'] = []
  for (let i = 0; i < leafletCount; i++) {
    const angle = (i / leafletCount) * Math.PI * 2 + (leafletCount === 2 ? Math.PI * 0.18 : 0)
    const pivot = new THREE.Group()
    pivot.position.set(Math.cos(angle) * radius * 0.92, 0, Math.sin(angle) * radius * 0.92)
    pivot.rotation.y = -angle

    // Organic curved cusp extending toward valve center (-X in local pivot frame)
    const cuspSpan = (Math.PI * 2) / leafletCount
    const shape = new THREE.Shape()
    shape.moveTo(0, -radius * Math.sin(cuspSpan * 0.46))
    shape.quadraticCurveTo(-radius * 0.98, -radius * 0.26, -radius * 1.02, 0)
    shape.quadraticCurveTo(-radius * 0.98, radius * 0.26, 0, radius * Math.sin(cuspSpan * 0.46))
    shape.quadraticCurveTo(radius * 0.12, 0, 0, -radius * Math.sin(cuspSpan * 0.46))
    const cuspGeo = new THREE.ShapeGeometry(shape, 10)
    cuspGeo.rotateX(Math.PI * 0.5)
    // Add slight physiological cupping bulge
    const p = cuspGeo.attributes.position
    for (let k = 0; k < p.count; k++) {
      const px = p.getX(k)
      const pz = p.getZ(k)
      const dist = Math.min(1, Math.hypot(px + radius * 0.45, pz) / radius)
      p.setY(k, Math.sin((1 - dist) * Math.PI * 0.5) * radius * 0.22 * -openDir)
    }
    cuspGeo.computeVertexNormals()
    const cusp = new THREE.Mesh(cuspGeo, leafletMat)
    pivot.add(cusp)
    group.add(pivot)

    leaflets.push({
      pivot,
      openAngle: openDir * 1.08,
      axis: new THREE.Vector3(0, 0, 1),
    })
  }

  return { group, leaflets, ringMat }
}

function createTubeFromPoints(
  points: [number, number, number][],
  radius: number,
  material: THREE.Material,
  tubularSegments = 36,
  radialSegments = 12,
): THREE.Mesh {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(p[0], p[1], p[2])))
  const geo = new THREE.TubeGeometry(curve, tubularSegments, radius, radialSegments, false)
  return new THREE.Mesh(geo, material)
}

export function buildHeartRig(): HeartRig {
  const root = new THREE.Group()
  const heroGroup = new THREE.Group()
  // Natural anatomical tilt: apex points left, inferior, slightly anterior
  heroGroup.rotation.set(0.08, 0.16, 0.18)
  root.add(heroGroup)

  const clipPlane = new THREE.Plane(new THREE.Vector3(0, 0, -1), 0.28)
  const textures = createHeartTextures()
  const pickables: THREE.Object3D[] = []

  // Helper materials
  const makeMyoMat = (tint: number, roughness = 0.56, doubleSide = true) =>
    new THREE.MeshPhysicalMaterial({
      color: tint,
      map: textures.myocardiumColor,
      bumpMap: textures.myocardiumBump,
      bumpScale: 0.034,
      roughnessMap: textures.myocardiumRoughness,
      roughness,
      metalness: 0.02,
      clearcoat: 0.16,
      clearcoatRoughness: 0.46,
      sheen: 0.28,
      sheenColor: new THREE.Color(0xe68a84),
      sheenRoughness: 0.72,
      emissive: new THREE.Color(0x300e14),
      emissiveIntensity: 0.38,
      side: doubleSide ? THREE.DoubleSide : THREE.FrontSide,
      clippingPlanes: [clipPlane],
    })

  const makeInnerCavityMat = (tint: number) =>
    new THREE.MeshStandardMaterial({
      color: tint,
      map: textures.endocardiumColor,
      bumpMap: textures.myocardiumBump,
      bumpScale: 0.045,
      roughness: 0.62,
      metalness: 0.02,
      emissive: new THREE.Color(0x2e0f18),
      emissiveIntensity: 0.45,
      side: THREE.BackSide,
      clippingPlanes: [clipPlane],
    })

  const lvOuterMat = makeMyoMat(0xd46064, 0.52)
  const lvInnerMat = makeInnerCavityMat(0xa83844)
  const rvOuterMat = makeMyoMat(0xb85c6e, 0.55)
  const rvInnerMat = makeInnerCavityMat(0x604c74) // faint cool hue inside RV to distinguish venous side subtly
  const septumMat = makeMyoMat(0xc85458, 0.58)
  const raMat = makeMyoMat(0xa8586c, 0.56)
  const laMat = makeMyoMat(0xc85c66, 0.54)

  const aortaMat = new THREE.MeshPhysicalMaterial({
    color: 0xba484e,
    bumpMap: textures.myocardiumBump,
    bumpScale: 0.014,
    roughness: 0.58,
    clearcoat: 0.14,
    clearcoatRoughness: 0.52,
    sheen: 0.26,
    sheenColor: new THREE.Color(0xe69896),
    side: THREE.DoubleSide,
    clippingPlanes: [clipPlane],
  })

  const veinBlueMat = new THREE.MeshPhysicalMaterial({
    color: 0x456b96,
    bumpMap: textures.myocardiumBump,
    bumpScale: 0.012,
    roughness: 0.62,
    clearcoat: 0.12,
    sheen: 0.22,
    sheenColor: new THREE.Color(0x98bddc),
    side: THREE.DoubleSide,
    clippingPlanes: [clipPlane],
  })

  // Ventricles group (contracts synchronously around apex-base axis)
  const ventriclesGroup = new THREE.Group()
  heroGroup.add(ventriclesGroup)

  // Left Ventricle (anatomical left = viewer's right +X, thick muscular cone)
  const lvGroup = new THREE.Group()
  lvGroup.position.set(0.36, -0.34, -0.06)
  ventriclesGroup.add(lvGroup)

  const lvOuter = new THREE.Mesh(createSculptedChamber(0.68, 0.96, 0.62, 0.85, 0.14, 0.12, 40), lvOuterMat)
  lvOuter.castShadow = true
  lvOuter.receiveShadow = true
  tagPickable(lvOuter, 'lv', pickables)
  lvGroup.add(lvOuter)

  // Noticeably smaller inner cavity creates real thick ~12–14mm LV wall on every cut plane!
  const lvInner = new THREE.Mesh(createSculptedChamber(0.42, 0.72, 0.38, 0.88, 0.10, 0.09, 32), lvInnerMat)
  lvInner.position.set(0.02, 0.08, 0.0)
  lvGroup.add(lvInner)

  // Sculpted thick rim band inside LV to emphasize wall thickness on cut
  const lvCutCoreMat = new THREE.MeshStandardMaterial({
    color: 0x5c141d,
    bumpMap: textures.myocardiumBump,
    bumpScale: 0.03,
    roughness: 0.62,
    side: THREE.BackSide,
    clippingPlanes: [clipPlane],
  })
  const lvMidWall = new THREE.Mesh(createSculptedChamber(0.56, 0.85, 0.50, 0.86, 0.12, 0.10, 32), lvCutCoreMat)
  lvGroup.add(lvMidWall)

  // Right Ventricle (anatomical right = viewer's left -X, anterior crescent, thinner wall)
  const rvGroup = new THREE.Group()
  rvGroup.position.set(-0.34, -0.26, 0.10)
  rvGroup.rotation.z = -0.14
  ventriclesGroup.add(rvGroup)

  const rvOuter = new THREE.Mesh(createSculptedChamber(0.60, 0.82, 0.54, 0.72, 0.16, 0.10, 38), rvOuterMat)
  tagPickable(rvOuter, 'rv', pickables)
  rvGroup.add(rvOuter)

  // Larger inner cavity ratio -> visibly thinner RV free wall (4–5mm vs LV 12–14mm)!
  const rvInner = new THREE.Mesh(createSculptedChamber(0.50, 0.70, 0.44, 0.74, 0.13, 0.09, 30), rvInnerMat)
  rvInner.position.set(0.02, 0.06, 0.0)
  rvGroup.add(rvInner)

  // Interventricular Septum (thick muscular divider between RV & LV)
  const septumGeo = new THREE.CylinderGeometry(0.11, 0.16, 1.38, 22, 16)
  septumGeo.scale(1.0, 1.0, 3.2)
  const septum = new THREE.Mesh(septumGeo, septumMat)
  septum.position.set(-0.02, -0.28, 0.0)
  septum.rotation.z = 0.08
  tagPickable(septum, 'septum', pickables)
  ventriclesGroup.add(septum)

  // Papillary muscles + Chordae tendineae anchoring AV valves
  const papMat = new THREE.MeshStandardMaterial({
    color: 0x6f1a25,
    roughness: 0.55,
    clippingPlanes: [clipPlane],
  })
  const chordaeMat = new THREE.MeshBasicMaterial({
    color: 0xdfd3be,
    transparent: true,
    opacity: 0.78,
    clippingPlanes: [clipPlane],
  })
  const addPapillaryAndChordae = (parent: THREE.Group, base: [number, number, number], target: [number, number, number]) => {
    const pap = new THREE.Mesh(new THREE.ConeGeometry(0.068, 0.28, 12), papMat)
    pap.position.set(base[0], base[1], base[2])
    parent.add(pap)
    for (let i = -1; i <= 1; i++) {
      const chord = createTubeFromPoints(
        [
          [base[0], base[1] + 0.12, base[2]],
          [(base[0] + target[0]) * 0.5 + i * 0.04, (base[1] + target[1]) * 0.5, (base[2] + target[2]) * 0.5 + i * 0.02],
          [target[0] + i * 0.075, target[1], target[2] + i * 0.035],
        ],
        0.0085,
        chordaeMat,
        10,
        5,
      )
      parent.add(chord)
    }
  }
  // LV papillary muscles -> mitral
  addPapillaryAndChordae(ventriclesGroup, [0.46, -0.66, 0.02], [0.36, 0.14, -0.02])
  addPapillaryAndChordae(ventriclesGroup, [0.28, -0.62, -0.14], [0.32, 0.14, -0.10])
  // RV papillary muscles -> tricuspid
  addPapillaryAndChordae(ventriclesGroup, [-0.46, -0.58, 0.12], [-0.40, 0.14, 0.08])
  addPapillaryAndChordae(ventriclesGroup, [-0.26, -0.56, 0.18], [-0.30, 0.14, 0.12])

  // Atria group
  const atriaGroup = new THREE.Group()
  heroGroup.add(atriaGroup)

  // Right Atrium (viewer's left, -X)
  const raMesh = new THREE.Mesh(createSculptedChamber(0.42, 0.44, 0.40, 0.15, -0.05, 0.0, 28), raMat)
  raMesh.position.set(-0.56, 0.58, 0.06)
  tagPickable(raMesh, 'ra', pickables)
  atriaGroup.add(raMesh)

  const raInner = new THREE.Mesh(createSculptedChamber(0.35, 0.37, 0.33, 0.15, -0.04, 0.0, 22), rvInnerMat)
  raInner.position.copy(raMesh.position)
  atriaGroup.add(raInner)

  // Left Atrium (viewer's right, posterior-superior)
  const laMesh = new THREE.Mesh(createSculptedChamber(0.44, 0.42, 0.40, 0.15, 0.04, -0.04, 28), laMat)
  laMesh.position.set(0.46, 0.62, -0.12)
  tagPickable(laMesh, 'la', pickables)
  atriaGroup.add(laMesh)

  const laInner = new THREE.Mesh(createSculptedChamber(0.36, 0.35, 0.33, 0.15, 0.03, -0.03, 22), lvInnerMat)
  laInner.position.copy(laMesh.position)
  atriaGroup.add(laInner)

  // Great Vessels
  // 1. Ascending Aorta + Aortic Arch + 3 supra-aortic branches
  const aortaArch = createTubeFromPoints(
    [
      [0.10, 0.34, -0.04],
      [0.24, 0.88, -0.02],
      [0.18, 1.32, -0.06],
      [-0.08, 1.48, -0.16],
      [-0.24, 1.32, -0.34],
      [-0.18, 0.40, -0.48],
      [-0.10, -1.15, -0.44],
    ],
    0.20,
    aortaMat,
    56,
    18,
  )
  tagPickable(aortaArch, 'aorta', pickables)
  heroGroup.add(aortaArch)

  // Three arch branches (brachiocephalic, left common carotid, left subclavian)
  const branch1 = createTubeFromPoints([[0.12, 1.40, -0.08], [0.16, 1.72, -0.06], [0.22, 1.94, -0.06]], 0.072, aortaMat, 14, 10)
  const branch2 = createTubeFromPoints([[-0.02, 1.48, -0.14], [-0.04, 1.80, -0.14], [-0.04, 1.98, -0.14]], 0.056, aortaMat, 14, 10)
  const branch3 = createTubeFromPoints([[-0.18, 1.42, -0.22], [-0.24, 1.74, -0.22], [-0.28, 1.94, -0.24]], 0.062, aortaMat, 14, 10)
  heroGroup.add(branch1, branch2, branch3)

  // 2. Pulmonary Trunk crossing anteriorly from RV -> L/R Pulmonary Arteries
  const pulmTrunk = createTubeFromPoints(
    [
      [-0.14, 0.24, 0.28],
      [-0.06, 0.72, 0.30],
      [0.12, 1.02, 0.22],
      [0.36, 1.06, 0.06],
    ],
    0.165,
    veinBlueMat,
    36,
    16,
  )
  tagPickable(pulmTrunk, 'pulmonary-trunk', pickables)
  heroGroup.add(pulmTrunk)

  const pulmLeft = createTubeFromPoints([[0.22, 1.04, 0.14], [0.68, 1.04, -0.04], [1.06, 0.98, -0.18]], 0.11, veinBlueMat, 18, 12)
  const pulmRight = createTubeFromPoints([[0.06, 0.98, 0.22], [-0.46, 0.98, 0.04], [-0.98, 0.94, -0.10]], 0.11, veinBlueMat, 18, 12)
  heroGroup.add(pulmLeft, pulmRight)

  // 3. Superior & Inferior Vena Cava -> RA
  const svc = createTubeFromPoints([[-0.58, 0.66, -0.14], [-0.60, 1.32, -0.14], [-0.58, 1.78, -0.14]], 0.13, veinBlueMat, 22, 14)
  const ivc = createTubeFromPoints([[-0.56, 0.24, -0.22], [-0.56, -0.38, -0.24], [-0.56, -1.06, -0.24]], 0.135, veinBlueMat, 22, 14)
  heroGroup.add(svc, ivc)

  // 4. Four Pulmonary Veins -> LA (oxygenated red!)
  const pv1 = createTubeFromPoints([[0.72, 0.72, -0.14], [1.08, 0.78, -0.22]], 0.072, aortaMat, 10, 10)
  const pv2 = createTubeFromPoints([[0.70, 0.56, -0.20], [1.06, 0.54, -0.30]], 0.072, aortaMat, 10, 10)
  const pv3 = createTubeFromPoints([[0.20, 0.68, -0.32], [-0.26, 0.72, -0.44]], 0.068, aortaMat, 10, 10)
  const pv4 = createTubeFromPoints([[0.18, 0.52, -0.36], [-0.26, 0.50, -0.48]], 0.068, aortaMat, 10, 10)
  heroGroup.add(pv1, pv2, pv3, pv4)

  // 4 Animated Multi-Leaflet Heart Valves
  const tricuspid = createValveRig(3, 0.25, 0xeadfcd, clipPlane, -1)
  tricuspid.group.position.set(-0.42, 0.20, 0.08)
  tricuspid.group.rotation.z = -0.14
  tagPickable(tricuspid.group, 'tricuspid', pickables)
  heroGroup.add(tricuspid.group)

  const mitral = createValveRig(2, 0.23, 0xf0e4d0, clipPlane, -1)
  mitral.group.position.set(0.36, 0.22, -0.06)
  mitral.group.rotation.z = 0.14
  tagPickable(mitral.group, 'mitral', pickables)
  heroGroup.add(mitral.group)

  const pulmonary = createValveRig(3, 0.155, 0xe8dfd0, clipPlane, 1)
  pulmonary.group.position.set(-0.13, 0.32, 0.27)
  pulmonary.group.rotation.x = 0.12
  tagPickable(pulmonary.group, 'pulmonary', pickables)
  heroGroup.add(pulmonary.group)

  const aortic = createValveRig(3, 0.16, 0xf4ead8, clipPlane, 1)
  aortic.group.position.set(0.11, 0.34, -0.02)
  aortic.group.rotation.x = -0.1
  tagPickable(aortic.group, 'aortic', pickables)
  heroGroup.add(aortic.group)

  // Coronary Artery Tree draped tightly across epicardial surface
  const coronaryGroup = new THREE.Group()
  heroGroup.add(coronaryGroup)

  const makeCoronaryMat = () =>
    new THREE.MeshPhysicalMaterial({
      color: 0xe64848,
      roughness: 0.32,
      clearcoat: 0.45,
      emissive: new THREE.Color(0x280508),
      emissiveIntensity: 0.35,
      clippingPlanes: [],
    })
  const ladMat = makeCoronaryMat()
  const rcaMat = makeCoronaryMat()
  const lcxMat = makeCoronaryMat()

  // LAD descending along anterior interventricular groove
  const ladMain = createTubeFromPoints(
    [
      [0.06, 0.38, 0.44],
      [0.08, 0.10, 0.56],
      [0.14, -0.22, 0.58],
      [0.24, -0.58, 0.50],
      [0.36, -0.92, 0.34],
      [0.44, -1.16, 0.16],
    ],
    0.026,
    ladMat,
    30,
    8,
  )
  const ladDiag1 = createTubeFromPoints([[0.12, -0.14, 0.58], [0.42, -0.28, 0.56], [0.68, -0.46, 0.40]], 0.015, ladMat, 14, 6)
  const ladDiag2 = createTubeFromPoints([[0.22, -0.50, 0.52], [0.54, -0.64, 0.42], [0.76, -0.82, 0.22]], 0.014, ladMat, 14, 6)
  tagPickable(ladMain, 'lad', pickables)
  coronaryGroup.add(ladMain, ladDiag1, ladDiag2)

  // LCX wrapping laterally around left AV groove
  const lcxMain = createTubeFromPoints(
    [
      [0.08, 0.38, 0.40],
      [0.44, 0.32, 0.42],
      [0.78, 0.22, 0.24],
      [0.92, 0.06, -0.06],
      [0.82, -0.14, -0.34],
    ],
    0.024,
    lcxMat,
    26,
    8,
  )
  const lcxMarg = createTubeFromPoints([[0.82, 0.16, 0.16], [0.96, -0.18, 0.10], [0.92, -0.54, -0.02]], 0.014, lcxMat, 14, 6)
  tagPickable(lcxMain, 'lcx', pickables)
  coronaryGroup.add(lcxMain, lcxMarg)

  // RCA wrapping around right AV groove -> inferior margin
  const rcaMain = createTubeFromPoints(
    [
      [-0.08, 0.36, 0.44],
      [-0.42, 0.30, 0.48],
      [-0.76, 0.18, 0.32],
      [-0.86, -0.12, 0.12],
      [-0.74, -0.44, 0.08],
      [-0.44, -0.68, 0.14],
    ],
    0.026,
    rcaMat,
    28,
    8,
  )
  const rcaMarg = createTubeFromPoints([[-0.76, -0.10, 0.28], [-0.52, -0.46, 0.46], [-0.22, -0.78, 0.42]], 0.014, rcaMat, 14, 6)
  tagPickable(rcaMain, 'rca', pickables)
  coronaryGroup.add(rcaMain, rcaMarg)

  // Occlusion stenosis/thrombus glow rings (shown when vessel is blocked)
  const makeStenosisRing = (pos: [number, number, number], rot: [number, number, number]) => {
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffd166,
      transparent: true,
      opacity: 0.92,
    })
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.018, 10, 24), mat)
    ring.position.set(pos[0], pos[1], pos[2])
    ring.rotation.set(rot[0], rot[1], rot[2])
    ring.visible = false
    coronaryGroup.add(ring)
    return ring
  }
  const stenosisRings: Record<Exclude<OcclusionMode, 'none'>, THREE.Mesh> = {
    lad: makeStenosisRing([0.11, 0.04, 0.57], [0.2, 0.1, 0]),
    rca: makeStenosisRing([-0.56, 0.24, 0.43], [0.2, 0.8, 0]),
    lcx: makeStenosisRing([0.56, 0.28, 0.36], [0.1, -0.7, 0]),
  }

  // Electrical Conduction System (SA -> Internodal -> AV -> His -> Bundle Branches -> Purkinje)
  const conductionGroup = new THREE.Group()
  heroGroup.add(conductionGroup)

  const makeCondMat = () =>
    new THREE.MeshStandardMaterial({
      color: 0xffe49c,
      emissive: new THREE.Color(0xffb830),
      emissiveIntensity: 0.35,
      roughness: 0.2,
      metalness: 0.1,
      transparent: true,
      opacity: 0.94,
    })
  const conductionMats = {
    sa: makeCondMat(),
    internodal: makeCondMat(),
    av: makeCondMat(),
    his: makeCondMat(),
    branches: makeCondMat(),
    purkinje: makeCondMat(),
  }

  const saNode = new THREE.Mesh(new THREE.SphereGeometry(0.062, 16, 16), conductionMats.sa)
  saNode.position.set(-0.56, 0.80, 0.18)
  tagPickable(saNode, 'sa', pickables)
  conductionGroup.add(saNode)

  const avNode = new THREE.Mesh(new THREE.SphereGeometry(0.056, 16, 16), conductionMats.av)
  avNode.position.set(-0.18, 0.30, 0.10)
  tagPickable(avNode, 'av', pickables)
  conductionGroup.add(avNode)

  // Internodal tracts + Bachmann bundle to LA
  conductionGroup.add(
    createTubeFromPoints([[-0.56, 0.80, 0.18], [-0.40, 0.62, 0.20], [-0.18, 0.30, 0.10]], 0.015, conductionMats.internodal, 18, 7),
    createTubeFromPoints([[-0.56, 0.80, 0.18], [-0.30, 0.72, 0.14], [-0.18, 0.30, 0.10]], 0.012, conductionMats.internodal, 18, 7),
    createTubeFromPoints([[-0.56, 0.80, 0.18], [-0.08, 0.78, 0.06], [0.42, 0.70, -0.02]], 0.013, conductionMats.internodal, 18, 7),
  )

  // Bundle of His
  const hisMesh = createTubeFromPoints([[-0.18, 0.30, 0.10], [-0.06, 0.18, 0.08], [-0.02, -0.04, 0.08]], 0.022, conductionMats.his, 14, 8)
  tagPickable(hisMesh, 'his', pickables)
  conductionGroup.add(hisMesh)

  // Left & Right Bundle Branches descending septum
  const lbb = createTubeFromPoints([[-0.02, -0.04, 0.08], [0.10, -0.34, 0.10], [0.24, -0.78, 0.08], [0.42, -1.04, 0.04]], 0.018, conductionMats.branches, 22, 7)
  const rbb = createTubeFromPoints([[-0.02, -0.04, 0.08], [-0.14, -0.36, 0.12], [-0.26, -0.72, 0.14], [-0.36, -0.88, 0.12]], 0.016, conductionMats.branches, 22, 7)
  conductionGroup.add(lbb, rbb)

  // Branching Purkinje fiber network climbing outer ventricular subendocardium
  const pkPaths: [number, number, number][][] = [
    [[0.42, -1.04, 0.04], [0.68, -0.82, 0.16], [0.80, -0.44, 0.14], [0.76, -0.02, 0.04]],
    [[0.42, -1.04, 0.04], [0.66, -0.78, -0.14], [0.76, -0.38, -0.22], [0.66, -0.02, -0.18]],
    [[0.24, -0.78, 0.08], [0.54, -0.60, 0.24], [0.68, -0.24, 0.22]],
    [[-0.36, -0.88, 0.12], [-0.58, -0.64, 0.22], [-0.66, -0.28, 0.24], [-0.58, 0.04, 0.18]],
    [[-0.36, -0.88, 0.12], [-0.56, -0.62, -0.08], [-0.64, -0.24, -0.14]],
  ]
  pkPaths.forEach((pts, idx) => {
    const m = createTubeFromPoints(pts, 0.011, conductionMats.purkinje, 18, 6)
    if (idx === 0) tagPickable(m, 'purkinje', pickables)
    conductionGroup.add(m)
  })

  // Additive glow sprites for crisp luminous nodes
  const makeGlow = (pos: THREE.Vector3, scale: number) => {
    const mat = new THREE.SpriteMaterial({
      map: textures.glowSprite,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      opacity: 0.7,
    })
    const sp = new THREE.Sprite(mat)
    sp.position.copy(pos)
    sp.scale.setScalar(scale)
    conductionGroup.add(sp)
    return sp
  }
  const saGlow = makeGlow(saNode.position, 0.34)
  const avGlow = makeGlow(avNode.position, 0.30)
  const hisGlow = makeGlow(new THREE.Vector3(-0.04, 0.10, 0.08), 0.22)

  // Block indicator ring when 2:1 AV block halts a beat
  const blockCross = new THREE.Mesh(
    new THREE.RingGeometry(0.08, 0.115, 24),
    new THREE.MeshBasicMaterial({ color: 0xff5a5a, side: THREE.DoubleSide, transparent: true, opacity: 0.9 }),
  )
  blockCross.position.copy(avNode.position).add(new THREE.Vector3(0, 0, 0.06))
  blockCross.visible = false
  conductionGroup.add(blockCross)

  // Subtle translucent clipping plane guide ring (appears softly during custom slice adjustments)
  const clipVisualizer = new THREE.Mesh(
    new THREE.RingGeometry(1.56, 1.59, 64),
    new THREE.MeshBasicMaterial({
      color: 0xffd166,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.0,
    }),
  )
  heroGroup.add(clipVisualizer)

  // Dual Circulation Overview (Systemic & Pulmonary Loops)
  const circulationGroup = new THREE.Group()
  circulationGroup.visible = false
  root.add(circulationGroup)

  const lungMat = new THREE.MeshPhysicalMaterial({
    color: 0x3b6588,
    roughness: 0.75,
    transparent: true,
    opacity: 0.16,
    depthWrite: false,
  })
  const lungGeo = new THREE.SphereGeometry(0.95, 24, 24)
  lungGeo.scale(0.88, 1.25, 0.65)
  const lungL = new THREE.Mesh(lungGeo, lungMat)
  lungL.position.set(2.55, 1.15, -0.25)
  const lungR = new THREE.Mesh(lungGeo, lungMat)
  lungR.position.set(-2.55, 1.15, -0.25)
  circulationGroup.add(lungL, lungR)

  // Vessel loop tubes
  const pulmonaryLoopCurve = new THREE.CatmullRomCurve3(
    [
      new THREE.Vector3(-0.14, 0.28, 0.28),
      new THREE.Vector3(0.08, 1.02, 0.22),
      new THREE.Vector3(1.55, 1.18, -0.05),
      new THREE.Vector3(2.85, 1.02, -0.28),
      new THREE.Vector3(2.35, 0.56, -0.34),
      new THREE.Vector3(1.05, 0.62, -0.24),
      new THREE.Vector3(0.46, 0.62, -0.12),
    ],
    false,
  )
  const pulmTubeMat = new THREE.MeshBasicMaterial({ color: 0x4b8fd9, transparent: true, opacity: 0.28 })
  circulationGroup.add(new THREE.Mesh(new THREE.TubeGeometry(pulmonaryLoopCurve, 64, 0.06, 10, false), pulmTubeMat))

  const pulmLoopMirror = new THREE.CatmullRomCurve3(
    pulmonaryLoopCurve.points.map((p, i) => (i >= 2 && i <= 5 ? new THREE.Vector3(-p.x, p.y, p.z) : p.clone())),
  )
  circulationGroup.add(new THREE.Mesh(new THREE.TubeGeometry(pulmLoopMirror, 64, 0.055, 10, false), pulmTubeMat))

  const systemicLoopCurve = new THREE.CatmullRomCurve3(
    [
      new THREE.Vector3(0.12, 0.34, -0.04),
      new THREE.Vector3(0.18, 1.48, -0.12),
      new THREE.Vector3(-0.12, 2.55, -0.18),
      new THREE.Vector3(0.85, 2.95, -0.10),
      new THREE.Vector3(1.45, 2.35, -0.10),
      new THREE.Vector3(-0.22, 1.95, -0.34),
      new THREE.Vector3(-0.66, 1.38, -0.04),
    ],
    false,
  )
  const sysTubeArtMat = new THREE.MeshBasicMaterial({ color: 0xe05252, transparent: true, opacity: 0.26 })
  const sysTubeVenMat = new THREE.MeshBasicMaterial({ color: 0x3b7ec9, transparent: true, opacity: 0.24 })

  const lowerSysCurve = new THREE.CatmullRomCurve3(
    [
      new THREE.Vector3(0.12, 1.46, -0.14),
      new THREE.Vector3(-0.18, 0.25, -0.50),
      new THREE.Vector3(-0.10, -2.0, -0.42),
      new THREE.Vector3(0.58, -3.1, -0.18),
      new THREE.Vector3(-0.28, -3.25, -0.12),
      new THREE.Vector3(-0.78, -2.15, -0.16),
      new THREE.Vector3(-0.62, -0.35, -0.16),
    ],
    false,
  )
  circulationGroup.add(new THREE.Mesh(new THREE.TubeGeometry(systemicLoopCurve, 64, 0.055, 10, false), sysTubeArtMat))
  circulationGroup.add(new THREE.Mesh(new THREE.TubeGeometry(lowerSysCurve, 72, 0.055, 10, false), sysTubeVenMat))

  // Complete continuous RBC ride-along path (matches describeRbcLoopStop t ∈ [0,1))
  const rbcRideCurve = new THREE.CatmullRomCurve3(
    [
      new THREE.Vector3(-0.68, 1.72, -0.04), // 0.00 SVC
      new THREE.Vector3(-0.56, 0.62, 0.06),  // 0.12 RA
      new THREE.Vector3(-0.42, 0.18, 0.08),  // 0.20 Tricuspid
      new THREE.Vector3(-0.34, -0.36, 0.14), // 0.26 RV
      new THREE.Vector3(-0.13, 0.34, 0.27),  // 0.32 Pulmonary valve
      new THREE.Vector3(0.18, 1.04, 0.18),   // 0.36 Pulmonary trunk
      new THREE.Vector3(1.85, 1.15, -0.05),  // 0.42 Right lung capillary
      new THREE.Vector3(2.35, 0.72, -0.25),  // 0.48 Lung return
      new THREE.Vector3(0.95, 0.68, -0.22),  // 0.54 Pulmonary vein
      new THREE.Vector3(0.46, 0.62, -0.12),  // 0.58 LA
      new THREE.Vector3(0.36, 0.20, -0.06),  // 0.64 Mitral
      new THREE.Vector3(0.38, -0.44, -0.04), // 0.70 LV
      new THREE.Vector3(0.11, 0.36, -0.02),  // 0.76 Aortic valve
      new THREE.Vector3(0.14, 1.44, -0.10),  // 0.80 Aortic arch
      new THREE.Vector3(-0.22, 1.85, -0.32), // 0.88 Upper systemic loop
      new THREE.Vector3(-0.68, 1.72, -0.04), // return SVC
    ],
    true,
    'catmullrom',
    0.5,
  )

  // Blood Flow Particles (Biconcave RBC InstancedMesh!)
  const flowGroup = new THREE.Group()
  heroGroup.add(flowGroup)

  const deoxPath = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.66, 1.78, -0.05),
    new THREE.Vector3(-0.56, 0.60, 0.06),
    new THREE.Vector3(-0.42, 0.18, 0.08),
    new THREE.Vector3(-0.34, -0.40, 0.12),
    new THREE.Vector3(-0.14, 0.28, 0.26),
    new THREE.Vector3(0.08, 0.98, 0.22),
    new THREE.Vector3(0.86, 1.00, -0.12),
  ])
  const oxPath = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.98, 0.68, -0.22),
    new THREE.Vector3(0.46, 0.62, -0.12),
    new THREE.Vector3(0.36, 0.20, -0.06),
    new THREE.Vector3(0.38, -0.42, -0.02),
    new THREE.Vector3(0.12, 0.34, -0.02),
    new THREE.Vector3(0.16, 1.42, -0.10),
    new THREE.Vector3(-0.18, 1.32, -0.34),
    new THREE.Vector3(-0.12, -0.95, -0.44),
  ])

  const rbcCount = 240
  const rbcGeo = createRbcGeometry()
  const rbcMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.34,
    metalness: 0.05,
    clearcoat: 0.5,
    emissive: new THREE.Color(0x20080c),
    emissiveIntensity: 0.28,
  })
  const rbcMesh = new THREE.InstancedMesh(rbcGeo, rbcMat, rbcCount)
  rbcMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  const rbcBlue = new THREE.Color(0x5288c8)
  const rbcRed = new THREE.Color(0xe25858)
  const rbcPhases = new Float32Array(rbcCount)
  const rbcJitter = new Float32Array(rbcCount * 3)
  for (let i = 0; i < rbcCount; i++) {
    rbcPhases[i] = i / (rbcCount * 0.5)
    const s = (i * 1.6180339887) % 1
    const t = ((i * 2.718281828) % 1) - 0.5
    rbcJitter[i * 3] = (s - 0.5) * 0.22
    rbcJitter[i * 3 + 1] = t * 0.18
    rbcJitter[i * 3 + 2] = (((i * 3.14159) % 1) - 0.5) * 0.20
    rbcMesh.setColorAt(i, i < rbcCount / 2 ? rbcBlue : rbcRed)
  }
  if (rbcMesh.instanceColor) rbcMesh.instanceColor.needsUpdate = true
  flowGroup.add(rbcMesh)

  // Reusable scratch objects to keep per-frame allocations at zero
  const dummy = new THREE.Object3D()
  const tmpPos = new THREE.Vector3()
  const tmpTan = new THREE.Vector3()
  const ischemicColor = new THREE.Color(0x32122d)
  const lvBaseColor = new THREE.Color(0xd46064)
  const rvBaseColor = new THREE.Color(0xb85c6e)
  const sepBaseColor = new THREE.Color(0xc85458)
  const healthyCor = new THREE.Color(0xe64848)
  const blockedCor = new THREE.Color(0x4a1d36)
  const selectedEmissive = new THREE.Color(0xffb838)
  const defaultEmissive = new THREE.Color(0x300e14)
  const s1Emissive = new THREE.Color(0xffd166)
  const blackColor = new THREE.Color(0x000000)
  const flowOffsets = { deox: 0, ox: 0 }
  let prevElapsed = 0

  const updateValve = (rig: ValveRig, open: number, flash: number, isSelected: boolean) => {
    for (const leaf of rig.leaflets) {
      leaf.pivot.rotation.z = open * leaf.openAngle
    }
    if (isSelected) {
      rig.ringMat.emissive.copy(selectedEmissive)
      rig.ringMat.emissiveIntensity = 0.9
    } else {
      rig.ringMat.emissive.copy(s1Emissive)
      rig.ringMat.emissiveIntensity = flash * 1.4
    }
  }

  const update: HeartRig['update'] = (frame, elapsedSec, cut, view, flags) => {
    const dt = Math.min(0.05, Math.max(0, elapsedSec - prevElapsed))
    prevElapsed = elapsedSec

    // Clipping plane update
    buildCutPlaneFromState(cut, clipPlane)
    const clipVizMat = clipVisualizer.material as THREE.MeshBasicMaterial
    if (cut.preset === 'custom') {
      clipVizMat.opacity = 0.14
      const n = clipPlane.normal.clone().negate()
      clipVisualizer.position.copy(n).multiplyScalar(-cut.depth * 0.45)
      clipVisualizer.lookAt(n.clone().multiplyScalar(5))
    } else {
      clipVizMat.opacity = 0
    }

    // Mechanical pumping motion with apex-base squeeze & subtle wringing torsion
    const vc = frame.ventricularContraction
    const ac = frame.atrialContraction
    const afibWobble = frame.atrialFibrillation * Math.sin(elapsedSec * 29) * 0.018
    const s = 1 - vc * 0.115
    const sy = 1 - vc * 0.075
    ventriclesGroup.scale.set(s, sy, s * (1 - vc * 0.03))
    ventriclesGroup.rotation.y = vc * 0.085
    ventriclesGroup.position.y = vc * 0.035

    const as = 1 - ac * 0.08 + afibWobble
    atriaGroup.scale.set(as, 1 - ac * 0.045, as)
    atriaGroup.position.y = -vc * 0.015

    // Subtle coronary ischemia tinting & hypokinesis feel
    const isch = frame.ischemia
    lvOuterMat.color.copy(lvBaseColor).lerp(ischemicColor, Math.max(isch.anteriorLv * 0.85, isch.lateralLv * 0.72))
    rvOuterMat.color.copy(rvBaseColor).lerp(ischemicColor, isch.inferiorRv * 0.82)
    septumMat.color.copy(sepBaseColor).lerp(ischemicColor, isch.septum * 0.78)

    // Selection highlight emissive
    const sel = flags.selectedPart
    const applyEmissive = (mat: THREE.MeshPhysicalMaterial, id: CardiacPartId) => {
      if (sel === id) {
        mat.emissive.copy(selectedEmissive)
        mat.emissiveIntensity = 0.34
      } else {
        mat.emissive.copy(defaultEmissive)
        mat.emissiveIntensity = 0.32
      }
    }
    applyEmissive(lvOuterMat, 'lv')
    applyEmissive(rvOuterMat, 'rv')
    applyEmissive(septumMat, 'septum')
    applyEmissive(raMat, 'ra')
    applyEmissive(laMat, 'la')

    // Coronary arteries & occlusion plaque ring
    coronaryGroup.visible = flags.showCoronary
    ladMat.color.copy(isch.occludedVessel === 'lad' ? blockedCor : healthyCor)
    rcaMat.color.copy(isch.occludedVessel === 'rca' ? blockedCor : healthyCor)
    lcxMat.color.copy(isch.occludedVessel === 'lcx' ? blockedCor : healthyCor)
    const ringPulse = 1 + 0.16 * Math.sin(elapsedSec * 7.5)
    for (const key of ['lad', 'rca', 'lcx'] as const) {
      const r = stenosisRings[key]
      r.visible = isch.occludedVessel === key && flags.showCoronary
      if (r.visible) r.scale.setScalar(ringPulse)
    }

    // 4 Heart Valves
    updateValve(valves.tricuspid, frame.tricuspidOpen, frame.s1Flash, sel === 'tricuspid')
    updateValve(valves.mitral, frame.mitralOpen, frame.s1Flash, sel === 'mitral')
    updateValve(valves.pulmonary, frame.pulmonaryOpen, frame.s2Flash, sel === 'pulmonary')
    updateValve(valves.aortic, frame.aorticOpen, frame.s2Flash, sel === 'aortic')

    // Electrical conduction waves
    conductionGroup.visible = flags.showConduction
    if (flags.showConduction) {
      const c = frame.conduction
      conductionMats.sa.emissiveIntensity = 0.2 + c.sa * 2.4 + (sel === 'sa' ? 1.0 : 0)
      conductionMats.internodal.emissiveIntensity = 0.15 + c.internodal * 2.0
      conductionMats.av.emissiveIntensity = 0.2 + c.av * 2.6 + (sel === 'av' ? 1.0 : 0)
      conductionMats.his.emissiveIntensity = 0.15 + c.his * 2.5 + (sel === 'his' ? 1.0 : 0)
      conductionMats.branches.emissiveIntensity = 0.12 + c.bundleBranches * 2.5
      conductionMats.purkinje.emissiveIntensity = 0.10 + c.purkinje * 2.7 + (sel === 'purkinje' ? 1.0 : 0)

      saGlow.scale.setScalar(0.24 + c.sa * 0.34)
      ;(saGlow.material as THREE.SpriteMaterial).opacity = 0.25 + c.sa * 0.72
      avGlow.scale.setScalar(0.22 + c.av * 0.34)
      ;(avGlow.material as THREE.SpriteMaterial).opacity = 0.2 + c.av * 0.75
      hisGlow.scale.setScalar(0.16 + c.his * 0.26)
      ;(hisGlow.material as THREE.SpriteMaterial).opacity = 0.15 + c.his * 0.7

      blockCross.visible = c.blockedAtAv && c.av > 0.12
      if (blockCross.visible) {
        blockCross.scale.setScalar(0.95 + 0.35 * Math.sin(elapsedSec * 12))
      }
    }

    // View mode visibility
    circulationGroup.visible = view === 'circulation' || view === 'rbc-ride'

    // Pulsatile RBC flow speed synced directly to actual valve openings!
    flowGroup.visible = flags.showFlow
    if (flags.showFlow) {
      const rateScale = frame.effectiveBpm / 72
      const deoxSpeed = (0.11 + frame.pulmonaryOpen * 0.42 + frame.tricuspidOpen * 0.18) * rateScale
      const oxSpeed = (0.11 + frame.aorticOpen * 0.46 + frame.mitralOpen * 0.18) * rateScale
      flowOffsets.deox = (flowOffsets.deox + dt * deoxSpeed) % 1
      flowOffsets.ox = (flowOffsets.ox + dt * oxSpeed) % 1

      const half = rbcCount / 2
      for (let i = 0; i < rbcCount; i++) {
        const isOx = i >= half
        const u = ((rbcPhases[i] + (isOx ? flowOffsets.ox : flowOffsets.deox)) % 1 + 1) % 1
        const curve = isOx ? oxPath : deoxPath
        curve.getPointAt(u, tmpPos)
        curve.getTangentAt(u, tmpTan)
        tmpPos.x += rbcJitter[i * 3]
        tmpPos.y += rbcJitter[i * 3 + 1]
        tmpPos.z += rbcJitter[i * 3 + 2]
        dummy.position.copy(tmpPos)
        dummy.lookAt(tmpPos.x + tmpTan.x, tmpPos.y + tmpTan.y, tmpPos.z + tmpTan.z)
        dummy.rotateX(i * 0.73 + elapsedSec * 1.4)
        dummy.rotateZ(i * 1.19 + elapsedSec * 0.9)
        dummy.scale.setScalar(view === 'circulation' ? 1.45 : 1.0)
        dummy.updateMatrix()
        rbcMesh.setMatrixAt(i, dummy.matrix)
      }
      rbcMesh.instanceMatrix.needsUpdate = true
    }

    void blackColor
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
      if (obj instanceof THREE.Sprite) {
        obj.material.dispose()
      }
    })
  }

  return {
    root,
    heroGroup,
    circulationGroup,
    clipPlane,
    clipVisualizer,
    textures,
    atriaGroup,
    ventriclesGroup,
    lvOuterMat,
    lvInnerMat,
    rvOuterMat,
    rvInnerMat,
    septumMat,
    raMat,
    laMat,
    ladMat,
    rcaMat,
    lcxMat,
    stenosisRings,
    valves,
    conductionGroup,
    conductionMats,
    conductionGlows: { sa: saGlow, av: avGlow, his: hisGlow, blockCross },
    coronaryGroup,
    flowGroup,
    rbcMesh,
    rbcRideCurve,
    systemicLoopCurve,
    pulmonaryLoopCurve,
    pickables,
    update,
    dispose,
  }
}
