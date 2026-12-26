import * as T from 'three'
import { glowMap, type V } from './geometry'
import { clamp, mix, smooth, TAU, FLOOR as H } from './model'
import { head, hair, mask } from './people/head'
import { patientJacket, shoe, staff, top, waitingJacket } from './people/clothes'
import { waitingArms, waitingKnee } from './people/sit'
import { createLimbs } from './people/limbs'
import { Batch } from './imaging/mesh'

type Role = 'visitor' | 'patient' | 'nurse' | 'doctor' | 'surgeon' | 'pharmacist' | 'porter'
type Pose = 'walk' | 'stand' | 'sit' | 'reach' | 'type'
const suits = [0x947061, 0x5e93bf, 0xd49378, 0x829e94, 0xc2b5a8, 0x5b627b, 0x904e58]
const skins = [0xd39b77, 0xae795a, 0xf2c29a, 0xe9b795, 0xc18459, 0x855440, 0xf3c7a0]
const cuts = [0x282021, 0x42302b, 0x573829, 0x222731, 0x3c2926, 0x6c584e, 0x8a8782]
const uniform: Record<Role, number> = {
  visitor: 0, patient: 0xf3892e, nurse: 0x47a8ae, doctor: 0xf5f6ee,
  surgeon: 0x258e85, pharmacist: 0xe5efef, porter: 0x4e7792,
}
const neutral = new T.Color(0xffffff)
const skin = new T.Color(), cloth = new T.Color(), pants = new T.Color(), gloves = new T.Color(0xd4eddf)
const tint = new T.Color()
const dummy = new T.Object3D(), body = new T.Matrix4()
const sides = [-1, 1] as const

function group(g: T.BufferGeometry, max: number, material: T.Material, name: string) {
  const mesh = new T.InstancedMesh(g, material, max)
  mesh.name = name
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  mesh.frustumCulled = false
  mesh.count = 0
  return mesh
}

/** Reuse the same contours for the atrium and the close-ups. Only the close-up
 * set includes stitching, laces and small facial features. */
function figures(fine: boolean, mat: T.Material) {
  const thumb = new Batch()
  thumb.ball([0, 0, 0], [.012, .033, .013], 0xffffff, 6)
  const seat = new Batch()
  seat.ball([0, .004, -.016], [.167, .099, .135], 0xffffff, fine ? 14 : 9)
  const waiting = waitingJacket(fine, uniform.patient)
  const layers = {
    waiting: group(waiting.geometry, 1, mat, 'A17 seated jacket and satchel'),
    jacket: group(top(fine, false, false), 64, mat, 'Jackets'),
    sitting: group(top(fine, true, false), 20, mat, 'Seated shirts'),
    coats: group(top(fine, false, true), 12, mat, 'Long coats'),
    lap: group(seat.geometry(), 20, mat, 'Seated trousers'),
    hero: group(patientJacket(fine), 1, mat, 'A17 scarf, hood and satchel'),
    medic: group(staff(fine, true), 12, mat, 'Lapel and stethoscope'),
    scrubs: group(staff(fine, false), 20, mat, 'Scrubs and identity cards'),
    face: group(head(fine), 64, mat, 'Faces'),
    tied: group(hair(fine, 'bun'), 64, mat, 'Tied hair'),
    short: group(hair(fine, 'short'), 64, mat, 'Short hair'),
    cap: group(hair(fine, 'cap'), 4, mat, 'Operating caps'),
    mask: group(mask(fine), 20, mat, 'Pleated masks'),
    shoes: group(shoe(fine), 128, mat, 'Shoes and soles'),
    thumb: group(thumb.geometry(), 128, mat, 'Thumbs'),
  }
  return { layers, fit: waiting.fit }
}

/** The local sole is at y=0. The planted foot travels back one step in body
 * coordinates while the torso advances. The swing foot lifts and rolls forward. */
function stride(cycle: number, travel: number, strideLength: number) {
  const phase = cycle - Math.floor(cycle)
  const air = clamp((phase - .52) / .48)
  const arc = Math.sin(Math.PI * air)
  const z = (phase < .52 ? .26 - phase : .52 * (smooth(0, 1, air) - .5)) * strideLength * travel
  const pitch = travel * (.223 * Math.sin(TAU * air) + .112 * Math.cos(Math.PI * 2 * (phase - .54)))
  const pivot = Math.max(0, .164 * Math.sin(pitch) - .01, -.076 * Math.sin(pitch))
  return { z, pitch, lift: travel * arc * (.105 + .027 * Math.sin(TAU * air)) + pivot }
}

/** Eyes, clothing, accessories and feet are instanced by silhouette. Sleeves
 * and trousers share one streamed mesh so elbows and knees can really bend. */
export function createPeople() {
  const root = new T.Group()
  const mat = new T.MeshLambertMaterial({ vertexColors: true })
  const near = figures(true, mat), far = figures(false, mat)
  let instances = near
  const limbs = createLimbs()
  const shadows = group(new T.PlaneGeometry(), 200, new T.MeshBasicMaterial({
    color: '#020912', map: glowMap(), transparent: true, opacity: .69, depthWrite: false,
  }), 'Contact shadows')
  const groups = [...Object.values(near.layers), ...Object.values(far.layers), shadows]
  root.add(...groups, limbs.mesh)

  function place(x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
    dummy.position.set(x, y, z)
    dummy.rotation.set(rx, ry, rz, 'YXZ')
    dummy.scale.set(sx, sy, sz)
    dummy.updateMatrix()
    dummy.matrix.premultiply(body)
  }
  function add(mesh: T.InstancedMesh, color = neutral) {
    const i = mesh.count++
    mesh.setMatrixAt(i, dummy.matrix)
    if (mesh !== shadows) mesh.setColorAt(i, color)
  }

  function person(
    id: number, role: Role, pos: V, yaw: number, pose: Pose, t: number,
    gait = t * 1.04, scale = 1, strength = 1, sitAmount = 0,
  ) {
    const hero = role === 'patient', employee = role !== 'visitor' && !hero
    const medic = role === 'doctor' || role === 'pharmacist', theatre = role === 'surgeon'
    const seated = pose === 'sit' || pose === 'type'
    // Travel from the last walking mark to the seat centre, in metres.
    const retreat = .459
    const sit = hero && pose === 'stand' ? clamp(sitAmount) : 0
    const bow = sit > 0 ? Math.sin(Math.PI * sit) : 0
    const bend = .463 * bow - .062 * sit
    const settled = seated ? 1 : sit
    const female = hero || id % 3 === 1
    const size = scale * (hero ? 1 : .928 + .017 * (id % 8))
    const width = female ? .932 : 1.012 + (id % 4) * .014
    const walk = pose === 'walk' ? clamp(strength) : 0
    const phase = gait * TAU
    const sway = Math.sin(t * .868 + id * 4.379), breath = Math.sin(t * 2.13 + id * .37)
    const shift = .014 * Math.cos(phase) * walk + .006 * sway
    const height = pose === 'type' ? (id === 35 ? .507 : id === 40 ? .478 : .5) : (id === 17 ? .5 : .467)
    const upright = .915 - .017 * Math.cos(2 * phase) * walk
    const hip = seated ? height / size + .095 : mix(upright, .467 / size + .095, smooth(.02, .926, sit))
    const reaching = pose === 'reach' ? clamp(strength) : 0
    const lean = (pose === 'type' ? .144 : seated ? -.033 : .034 + walk * .042 + reaching * .121) +
      .012 * sway + bend
    const twist = .085 * Math.sin(phase) * walk + .015 * sway
    const shoulderZ = Math.sin(lean) * .446
    const shoulderY = hip + .445 * (sit > 0 ? Math.cos(bend) : 1) + .002 * breath
    const roll = .016 * Math.cos(phase) * walk
    skin.setHex(skins[hero ? 3 : (id * 5) % 7])
    cloth.setHex(role === 'visitor' ? suits[(id * 3) % 7] : uniform[role])
    pants.setHex(role === 'nurse' || theatre ? uniform[role] : hero ? 0x265266 : 0x334355)
    if (role === 'nurse' || theatre) pants.multiplyScalar(.8)
    body.makeRotationY(yaw).scale(dummy.scale.setScalar(size)).setPosition(pos[0], pos[1], pos[2])
    limbs.actor(pos, yaw, size)
    const f = instances.layers
    place(0, .015, .118 * settled, -Math.PI / 2, 0, 0, .895, mix(.746, 1.03, settled), 1)
    add(shadows)
    if (settled > 0) {
      const support = mix(.42, 1, smooth(.02, .66, settled))
      place(0, hip, 0, 0, 0, 0, support, support, support)
      add(f.lap, pants)
    }
    place(shift, hip, 0, lean, twist, roll, width, 1 + .005 * breath, 1)
    if (sit > 0) {
      instances.fit(smooth(.04, .68, sit))
      add(f.waiting)
    } else {
      add(seated ? f.sitting : medic ? f.coats : f.jacket, cloth)
      if (hero) add(f.hero)
    }
    if (employee && !theatre) add(role === 'doctor' ? f.medic : f.scrubs)

    const work = seated ? 1 : reaching
    const palm = sit > 0 ? smooth(0, .78, sit) : work
    const tilt = .012 + .1 * work + .029 * breath + .299 * bow + .071 * sit
    place(shift - roll * .65, hip + .658 * Math.cos(lean) + .003 * breath, .654 * Math.sin(lean) + .017,
      tilt, .11 * sway + twist * .5, roll * .6, female ? .965 : 1, 1, 1)
    add(f.face, skin)
    if (theatre) add(f.cap, tint.setHex(0x93d0ca))
    else add(female ? f.tied : f.short, tint.setHex(hero ? 0x3a2b2a : cuts[id % cuts.length]))
    if (role === 'nurse' || theatre) add(f.mask)

    for (const s of sides) {
      const step = stride(gait + (s === 1 ? .5 : 0), walk, (hero ? 1.15 : 1.273) / size)
      const footX = s * mix(.104 - .015 * walk, .108, settled)
      // Keep the soles planted until the last few centimetres of settling.
      const footZ = seated ? .427 + .024 * s : sit > 0
        ? retreat * sit + .035 * s - (retreat - .427 + .011 * s) * smooth(.48, 1, sit)
        : .035 * s * (1 - walk) + step.z
      const toe = s * mix(.149 - .088 * walk, .093, settled)
      place(footX, step.lift, footZ, step.pitch, toe)
      add(f.shoes, tint.setHex(employee || hero ? 0xf3f2e9 : 0x34404c))
      if (step.lift < .035) {
        place(footX, .011, footZ + .047, -Math.PI / 2, toe, 0, .264, .43, 1)
        add(shadows)
      }
      const ankle: V = [footX, step.lift + .092 * Math.cos(step.pitch), footZ + .092 * Math.sin(step.pitch)]
      const start: V = [s * mix(.08, .084, settled) + shift, hip, mix(-.005, -.051, settled)]
      const dy = hip - ankle[1], dz = ankle[2] - start[2]
      const span = Math.hypot(dy, dz)
      const flex = mix(.029, Math.sqrt(Math.max(.00049, .418 ** 2 - span ** 2 / 4)), walk)
      const knee: V = seated ? [s * .102, .524 / size, .394] : sit > 0
        ? waitingKnee(s, start, ankle, size, sit) : [
          s * .097, (hip + ankle[1]) * .5 + dz / span * flex, (start[2] + ankle[2]) * .5 + dy / span * flex,
        ]
      limbs.leg(start, knee, ankle, pants, settled)

      const armX = s * .177 * width
      const shoulder: V = [armX + shift - roll * .45, shoulderY + armX * roll,
        shoulderZ - armX * twist]
      const turn = -.459 * step.z
      const move = .016 * Math.sin(t * 2.62 + id + s)
      let elbow: V, wrist: V, fingers: V
      if (sit > 0) {
        [elbow, wrist, fingers] = waitingArms(s, width, hip, shoulder, shoulderZ, sway, sit, bow, palm)
      } else if (work > 0) {
        const typing = pose === 'type'
        const y = seated ? (typing ? (id === 35 ? .844 : .934) / size : hip + .138)
          : (theatre ? 1.144 : role === 'pharmacist' ? 1.204 : 1.103) / size
        const reach = reaching ? (role === 'pharmacist' || role === 'visitor' ? .531 : .427) : typing ? .467 : .253
        elbow = [s * .212 * width, hip + .166, shoulderZ + (reaching ? .138 : .046)]
        wrist = [s * (typing ? .121 : .14), y + move, reach + .019 * s]
        // Hands clear the counter edge before extending over the tray. Derive the
        // entire gesture from strength so rewinding the scene also reverses it.
        if (work < 1) {
          const lift = smooth(0, .73, work)
          elbow[0] = mix(s * .218 * width, elbow[0], work)
          elbow[1] = mix(hip + .176, elbow[1], work)
          elbow[2] = mix(shoulderZ - .049, elbow[2], work)
          wrist[0] = mix(s * .204 * width, wrist[0], work)
          wrist[1] = mix(hip - .077 + .006 * sway, wrist[1], lift)
          wrist[2] = mix(shoulderZ + .057, wrist[2], work)
        }
        fingers = [wrist[0] - s * mix(.009, .029, work), wrist[1] - mix(.133, .037, work),
          wrist[2] + mix(.033, .121, work)]
      } else {
        const bagSide = hero && s === 1
        elbow = [s * (.218 * width + (bagSide ? .018 : 0)), hip + .176 + Math.abs(turn) * .191,
          shoulderZ - .049 + turn]
        wrist = [s * (.204 * width + (bagSide ? .068 : 0)), hip - .077 + Math.abs(turn) * .69 + .006 * sway,
          shoulderZ + .057 + turn * (bagSide ? 1.09 : 1.77)]
        fingers = [wrist[0] - s * .009, wrist[1] - .133, wrist[2] + .033 + turn * .21]
      }
      const hand = theatre ? gloves : skin
      limbs.arm(shoulder, elbow, wrist, fingers, s, cloth, skin, hand, role === 'nurse', palm)
      if (instances === near) {
        place(wrist[0] - s * mix(.018, .044, palm), wrist[1] - mix(.051, .019, palm),
          wrist[2] + mix(.046, .045, palm), mix(-.453, 1.38, palm), 0, s * .19)
        add(f.thumb, hand)
      }
    }
  }

  function start(wide = false) {
    instances = wide ? far : near
    for (const mesh of groups) mesh.count = 0
    limbs.setup(wide)
  }
  function end() {
    limbs.finish()
    for (const mesh of groups) {
      mesh.visible = mesh.count > 0
      if (!mesh.visible) continue
      mesh.instanceMatrix.needsUpdate = true
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    }
  }

  function corridor(id: number, role: Role, from: number, to: number, z: number, floor: number, t: number, speed: number) {
    const trip = (to - from) / speed
    const phase = (t + id * 11.17) % (trip * 2 + 4)
    const returning = phase >= trip + 2
    const clock = returning ? phase - trip - 2 : phase
    const progress = clamp(clock / trip)
    const turn = smooth(trip + .41, trip + 1.66, clock)
    const angle = (returning ? -1 : 1) * (Math.PI * .5 - turn * Math.PI)
    const x = mix(from, to, returning ? 1 - progress : progress)
    const strength = smooth(0, .25, clock) * (1 - smooth(trip - .25, trip, clock))
    person(id, role, [x, floor * H, z], angle, clock < trip ? 'walk' : 'stand', t, clock * speed / 1.273, 1, strength)
  }
  return { root, start, end, person, corridor }
}
