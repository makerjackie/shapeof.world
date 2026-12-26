import * as THREE from 'three'
import { Batch, clamp01, rings, signedPower, TAU, type Point } from './mesh'
import { addPatient } from './patient'

// Reference bore, rotation time: SOMATOM go.Up (see SOURCE.md). Housing and details are original.
// Local units are metres. The isocentre lies one metre above the floor. +z points to the table.
const bore = .35, source = .52, reach = 1.079, halfAngle = .483
const arctic = 0xe7efec, white = 0xf9f9f3, pearl = 0xc0d3d5, teal = 0x147781
const graphite = 0x1b313f, seal = 0x0c1d29, steel = 0x89a6ae, bright = 0xd9e6e4, alloy = 0x456572
const copper = 0xbc6e35, amber = 0xffaa40, cyan = 0x55ffdc
const cylinderZ: Point = [Math.PI / 2, 0, 0]

function materials() {
  return {
    enamel: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .36, metalness: .076 }),
    metal: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .304, metalness: .54 }),
    textile: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .9, metalness: 0 }),
    light: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
  }
}

type Materials = ReturnType<typeof materials>
type SetOfParts = { shell: Batch; metal: Batch; light: Batch }
function parts(): SetOfParts { return { shell: new Batch(), metal: new Batch(), light: new Batch() } }
function attach(parent: THREE.Group, set: SetOfParts, mat: Materials, name: string) {
  set.shell.mount(parent, mat.enamel, name + ' · ceramic')
  set.metal.mount(parent, mat.metal, name + ' · metal')
  set.light.mount(parent, mat.light, name + ' · illumination')
}

type Section = [radius: number, z: number, square?: number]
/** Revolve a radial section. The main outer gantry transitions into a soft rectangular shell. */
function lathe(target: Batch, tint: number, profile: Section[], precision = 96) {
  target.add(rings(profile.length, precision, (row, a) => {
    const [r, z, rectangular = 0] = profile[row], c = Math.cos(a), s = Math.sin(a)
    const edgeX = signedPower(c, .658) * 1.116
    const edgeY = signedPower(s, .658) * (s > 0 ? 1.013 : .927)
    return [r * (c + (edgeX - c) * rectangular), r * (s + (edgeY - s) * rectangular), z]
  }), tint)
}

function ring(part: Batch, color: number, inner: number, outer: number, z: number, segments = 96) {
  part.add(new THREE.RingGeometry(inner, outer, segments).translate(0, 0, z), color)
}

function pin(part: Batch, center: Point, radius: number, depth: number, color: number, sides = 12) {
  part.add(new THREE.CylinderGeometry(radius, radius, depth, sides).rotateX(cylinderZ[0]).translate(...center), color)
}

function vents(set: SetOfParts, side: number) {
  const x = 1.111 * side
  set.shell.box([x, -.024, -.015], [.016, .36, .414], 0xb2c5c8, .008)
  for (let i = 0; i < 13; i++) {
    set.metal.box([x + .01 * side, -.166 + i * .024, -.017], [.006, .009, .32], alloy)
  }
}

/** A small status display, positioning rocker, backlit keys and a physical stop button on either side. */
function controls(set: SetOfParts, s: number) {
  const x = s * .982
  set.shell.box([x, .033, .396], [.166, .413, .056], pearl, .026, undefined, 2)
  set.shell.box([x, .062, .426], [.137, .303, .02], graphite, .009)
  set.metal.box([x, .142, .439], [.119, .111, .01], seal, .005)
  ringPanel(set, x)
  pin(set.shell, [x, .022, .443], .039, .012, steel, 20)
  pin(set.metal, [x, .022, .45], .032, .012, alloy, 20)
  pin(set.light, [x, .022, .46], .008, .004, cyan)
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2
    set.light.box([x + Math.cos(a) * .022, .022 + Math.sin(a) * .022, .458],
      [.004, .008, .003], white, 0, [0, 0, a])
  }
  for (let i = 0; i < 3; i++) {
    const px = x + .037 * (i - 1)
    set.shell.box([px, -.052, .441], [.029, .038, .012], i ? pearl : teal, .004)
    set.light.box([px, -.052, .448], [.017, .004, .002], i ? 0x44565a : cyan)
    if (i === 2) set.light.box([px, -.052, .448], [.004, .017, .002], 0x44565a)
  }
  pin(set.metal, [x, -.13, .428], .034, .019, 0xb99751, 18)
  pin(set.shell, [x, -.13, .442], .024, .026, 0xb83e2f, 18)
}

function ringPanel(set: SetOfParts, x: number) {
  set.light.add(new THREE.RingGeometry(.024, .026, 22).translate(x - .02, .143, .446), 0x44cfc1)
  set.light.box([x - .02, .134, .446], [.035, .002, .002], white)
  set.light.box([x - .016, .15, .446], [.002, .027, .002], amber)
  for (let i = 0; i < 5; i++) set.light.box([x + .034, .171 - i * .014, .446], [.017 + .008 * (i % 2), .004, .002], i === 0 ? amber : 0x8bd1d0)
}

function frame(set: SetOfParts) {
  const { shell, metal, light } = set
  // Fixed rear shell, rear bore liner and cast structural ring behind the moving assembly.
  lathe(shell, arctic, [
    [bore, -.281], [bore, -.391], [.359, -.433], [.393, -.463], [.48, -.475], [.816, -.465, .35],
    [.941, -.439, .88], [.983, -.403, 1], [1, -.321, 1], [1, .263, 1], [.997, .318, 1],
    [.98, .362, 1], [.949, .395, .94], [.92, .409, .45], [.894, .403], [.879, .361], [.879, .229],
  ])
  lathe(metal, alloy, [[1.001, -.193, 1], [1.001, -.185, 1]])
  lathe(metal, teal, [[1.001, .224, 1], [1.002, .248, 1]])
  lathe(metal, graphite, [[.9, .395], [.882, .399], [.869, .386], [.845, .294], [.845, -.218], [.817, -.264], [.362, -.264], [bore, -.281]])
  lathe(metal, steel, [[.391, -.261], [.372, -.254], [.358, -.24], [bore, -.227], [bore, -.281]])
  ring(light, 0x30a999, .358, .364, -.219)
  ring(metal, bright, .872, .88, .39)
  for (const s of [-1, 1]) {
    vents(set, s)
    controls(set, s)
    shell.box([s * .731, -.843, -.031], [.416, .231, .713], pearl, .085, undefined, 2)
    metal.box([s * .731, -.926, -.031], [.391, .111, .688], graphite, .041)
  }
  metal.box([0, -.962, -.006], [1.912, .07, .745], seal, .034)
  shell.box([0, -.909, -.022], [1.883, .102, .719], arctic, .049)
  shell.box([0, .947, .383], [.399, .053, .04], steel, .017)
  shell.box([0, .947, .407], [.378, .036, .012], seal, .006)
  light.box([-.043, .947, .415], [.236, .012, .002], cyan)
  for (let i = 0; i < 4; i++) light.box([.099 + .017 * i, .947, .415], [.009, .012, .002], i === 0 ? amber : 0x6aacaa)
}

function face(set: SetOfParts) {
  const { shell, metal, light } = set
  lathe(shell, white, [
    [.867, .316], [.867, .373], [.859, .404], [.843, .425], [.802, .441], [.763, .451],
    [.678, .461], [.593, .46], [.55, .45], [.536, .433], [.53, .419],
  ])
  lathe(metal, teal, [[.801, .445], [.797, .447], [.79, .448]])
  lathe(metal, steel, [[.86, .393], [.858, .408], [.849, .419]])
  lathe(metal, graphite, [[.542, .438], [.533, .444], [.517, .442], [.477, .426], [.443, .403], [.427, .395], [.405, .384]])
  lathe(shell, arctic, [[.406, .385], [.39, .39], [.376, .383], [.361, .365], [bore, .32], [bore, .216], [bore, .076]])
  lathe(shell, arctic, [[bore, -.076], [bore, -.227]])
  lathe(metal, steel, [[.415, .392], [.409, .396], [.405, .389], [.39, .388]])
  lathe(light, cyan, [[.435, .402], [.426, .401], [.419, .396]])
  lathe(metal, steel, [[.532, .445], [.527, .446], [.523, .446]])
  lathe(metal, seal, [[bore, .076], [bore, .063], [bore, -.063], [bore, -.076]])
  for (let i = 0; i < 72; i++) {
    const a = TAU * i / 72, major = i % 6 === 0
    const x = .497 * Math.cos(a), y = .497 * Math.sin(a)
    light.box([x, y, .438], [major ? .021 : .011, major ? .007 : .004, .003], major ? 0xd0e4e6 : 0x7e9b9e, 0, [0, 0, a])
    if (i % 18 === 0) {
      light.box([.456 * Math.cos(a), .456 * Math.sin(a), .423], [.044, .006, .002], amber, 0, [0, 0, a])
    }
  }
  // Cross-hair projector housings and an optical alignment aperture, without a fabricated laser beam.
  for (const s of [-1, 1]) {
    const x = s * .646
    shell.box([x, 0, .46], [.068, .093, .024], steel, .012)
    metal.box([x, 0, .475], [.049, .078, .012], seal, .006)
    light.box([x, 0, .483], [.032, .004, .002], amber)
    light.box([x, 0, .483], [.004, .043, .002], amber)
  }
  shell.box([0, .671, .462], [.292, .091, .018], pearl, .009)
  metal.box([0, .671, .472], [.277, .079, .014], seal, .007)
  pin(metal, [0, .671, .487], .028, .016, steel, 20)
  pin(shell, [0, .671, .496], .022, .006, seal, 20)
  pin(light, [-.004, .676, .5], .007, .002, 0x5b97ac)
  for (const s of [-1, 1]) light.box([s * .088, .671, .483], [.062, .012, .006], cyan)
}


/** Rotation centre is fixed. All detector elements face the focal spot on the opposite side. */
function receiver(set: SetOfParts) {
  const { shell, metal, light } = set
  const count = 36, increment = 2 * halfAngle / count
  for (let i = 0; i < count; i++) {
    const a = -halfAngle + (i + .5) * increment
    const rot: Point = [0, 0, a]
    const at = (r: number, z: number): Point => [Math.sin(a) * r, source - Math.cos(a) * r, z]
    metal.box(at(reach + .061, -.005), [.0295, .125, .249], i % 4 ? alloy : steel, 0, rot)
    shell.box(at(reach + .019, 0), [.027, .039, .173], teal, 0, rot)
    for (const z of [-.056, -.018, .018, .056]) light.box(at(reach - .002, z), [.024, .004, .032], 0x75ece2, 0, rot)
    light.box(at(reach + .03, .119), [.022, .044, .008], i % 2 ? 0x8deedc : 0x4abcb3, 0, rot)
    metal.box(at(reach + .088, .133), [.009, .053, .025], copper, 0, rot)
  }
  for (const r of [reach + .002, reach + .066, reach + .131]) {
    const rail: Point[] = Array.from({ length: 9 }, (_, i) => {
      const a = halfAngle * (i / 4 - 1)
      return [Math.sin(a) * r, source - Math.cos(a) * r, .125]
    })
    metal.tube(rail, .006, r === reach + .131 ? copper : bright, 34, 5)
  }
}

function emitter(set: SetOfParts) {
  const { shell, metal, light } = set
  const y = .654
  const core = (profile: [number, number][], tint: number) => {
    metal.add(rings(profile.length, 20, (i, a) => {
      const [x, r] = profile[i]
      return [x, y + Math.cos(a) * r, Math.sin(a) * r]
    }), tint)
  }
  core([[-.204, 0], [-.204, .069], [-.183, .075], [-.159, .103], [-.126, .109],
    [.127, .109], [.143, .098], [.162, .076], [.189, .069], [.189, 0]], 0xc9823c)
  for (let j = 0; j < 16; j++) {
    const x = -.145 + j * .018
    core([[x, .095], [x + .001, .116], [x + .006, .116], [x + .008, .095]], j % 5 === 0 ? bright : alloy)
  }
  for (const s of [-1, 1]) {
    shell.box([.178 * s, y, -.035], [.054, .179, .193], alloy, .016)
    metal.box([.184 * s, y, .065], [.06, .148, .023], steel, .008)
    for (const sign of [-1, 1]) pin(metal, [s * .184, y + .054 * sign, .08], .009, .013, graphite, 6)
    metal.tube([[s * .194, y, -.011], [s * .248, .636, -.019], [s * .292, .572, .047],
      [s * .366, .546, .098], [s * .48, .419, .11]], .019, copper, 18, 8)
  }
  shell.box([0, .552, 0], [.146, .062, .139], graphite, .012)
  metal.box([0, .534, .005], [.094, .031, .174], bright, .006)
  light.box([0, .518, 0], [.035, .008, .128], amber)
  light.box([0, .539, .094], [.074, .019, .005], amber)
  metal.box([0, .661, .116], [.146, .103, .025], copper, .01)
  shell.box([0, .661, .131], [.127, .086, .014], 0x763f28, .006)
  pin(light, [0, .656, .146], .026, .018, amber, 20)
  pin(light, [0, .656, .157], .012, .008, 0xffe9ad, 16)
  for (const s of [-1, 1]) metal.box([s * .047, .657, .142], [.006, .061, .007], bright)
}

function drive(set: SetOfParts) {
  const { shell, metal, light } = set
  lathe(metal, alloy, [[.827, -.233], [.827, -.162], [.789, -.145], [.419, -.145], [.386, -.15], [.381, -.231]])
  lathe(metal, steel, [[.839, -.185], [.839, .157], [.834, .181], [.808, .186], [.792, .171], [.792, -.149]])
  lathe(metal, bright, [[.414, -.138], [.389, -.117], [.384, -.117], [.379, -.147]])
  ring(metal, copper, .804, .814, .185)
  ring(metal, graphite, .819, .827, .186)
  ring(metal, graphite, .437, .483, -.142)
  for (let i = 0; i < 36; i++) {
    const a = TAU * i / 36
    const c = Math.cos(a), s = Math.sin(a)
    const rotation: Point = [0, 0, a]
    shell.box([.605 * c, .605 * s, -.131], [.325, .038, .032], graphite, 0, rotation)
    metal.box([.717 * c, .717 * s, -.117], [.133, .062, .043], steel, 0, rotation)
    const x = .817 * c, y = .817 * s
    pin(metal, [x, y, .189], .0113, .012, graphite, 8)
    pin(metal, [x, y, .197], .0062, .009, bright, 6)
    if (i % 3 === 0) light.box([.77 * c, .77 * s, -.072], [.009, .062, .029], 0x487b86, 0, rotation)
  }
  for (const s of [-1, 1]) {
    // Balanced side modules, bus bars and coolant lines on the moving ring.
    for (let i = -2; i <= 2; i++) {
      const a = i * .285, c = Math.cos(a), d = Math.sin(a)
      const pos = (r: number, offset: number, z: number): Point => [s * (r * c - offset * d), r * d + offset * c, z]
      const angle: Point = [0, 0, s * a]
      shell.box(pos(.623, 0, -.001), [.237, .136, .247], (i + s) % 2 ? 0x577887 : 0x344d60, .013, angle)
      metal.box(pos(.619, 0, .132), [.218, .123, .026], steel, .007, angle)
      shell.box(pos(.599, 0, .15), [.145, .113, .016], i % 2 ? teal : graphite, .007, angle)
      for (let j = 0; j < 7; j++) metal.box(pos(.541 + j * .019, 0, .163), [.007, .097, .014], bright, 0, angle)
      for (let j = 0; j < 3; j++) light.box(pos(.701, .032 * (j - 1), .148), [.028, .009, .008],
        j === 2 ? 0xfbb05a : 0x55d4ba, 0, angle)
      metal.tube([pos(.488, -.029, .06), pos(.458, -.079, .098), pos(.487, -.099, .157),
        pos(.545, -.089, .168), pos(.62, -.059, .146)], .008, i % 2 ? copper : 0xc88b56, 10, 5)
    }
    const harness: Point[] = [[.226 * s, -.671, .14], [.455 * s, -.566, .133], [.641 * s, -.368, .177],
      [.74 * s, -.081, .176], [.698 * s, .278, .167], [.461 * s, .571, .19], [.272 * s, .581, .128]]
    metal.tube(harness, .013, copper, 31, 7)
    metal.tube(harness.map(([x, y, z]) => [x * .972, y * .975, z + .023]), .008, bright, 30, 6)
  }
  emitter(set)
  receiver(set)
}

function fanBeam() {
  const positions: number[] = [], uvs: number[] = []
  const row = (i: number, distance: number) => {
    const a = halfAngle * (i / 18 - 1)
    positions.push(distance * Math.sin(a), source - distance * Math.cos(a), 0)
    uvs.push(i / 36, distance / reach)
  }
  for (let i = 0; i < 36; i++) {
    row(i + .5, 0)
    row(i, reach)
    row(i + 1, reach)
  }
  const shape = new THREE.BufferGeometry()
  shape.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  shape.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    depthTest: false,
    forceSinglePass: true,
    side: THREE.DoubleSide,
    toneMapped: false,
    uniforms: { alpha: { value: 0 }, sweep: { value: new THREE.Vector3() } },
    vertexShader: `
      varying vec2 beam;
      varying float cleared;
      uniform vec3 sweep;
      void main() {
        cleared = dot(position.xy, sweep.xy) - sweep.z;
        beam = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }
    `,
    fragmentShader: `
      varying vec2 beam;
      uniform float alpha;
      varying float cleared;
      void main() {
        if (cleared > 0.) discard;
        float edge = 1. - smoothstep(.0,.011,min(beam.x,1. - beam.x));
        float ray = 1. - smoothstep(.0,.107, abs(fract(beam.x * 18. + .5) - .5));
        float fade = 1. - smoothstep(.04,.95,beam.y);
        float contact = smoothstep(.912,1.,beam.y);
        vec3 c = mix(vec3(1.,.41,.045), vec3(1.,.84,.27), ray + edge * .24);
        gl_FragColor = vec4(c, alpha * min(.95,.126 + fade * .28 + ray * .35 + edge * .62 + contact * .25));
        #include <colorspace_fragment>
      }
    `,
  })
  const beam = new THREE.Mesh(shape, material)
  beam.name = 'Fan beam · explanatory overlay'
  beam.renderOrder = 8
  return beam
}

function pedestal(set: SetOfParts) {
  const { shell, metal, light } = set
  metal.box([0, .029, 1.62], [.664, .057, 2.057], seal, .026)
  shell.box([0, .09, 1.62], [.641, .121, 2.023], pearl, .055, undefined, 2)
  shell.box([0, .145, 1.611], [.54, .077, 1.886], arctic, .037)
  metal.box([0, .177, 1.516], [.443, .06, 1.159], alloy, .029)
  shell.box([0, .291, 1.487], [.423, .262, 1.022], pearl, .082, undefined, 2)
  metal.box([0, .396, 1.486], [.382, .149, .867], steel, .036)
  shell.box([0, .507, 1.487], [.351, .195, .812], arctic, .052)
  metal.box([0, .592, 1.529], [.446, .089, 1.054], graphite, .031)
  shell.box([0, .651, 1.64], [.531, .164, 2.089], arctic, .058, undefined, 2)
  metal.box([0, .734, 1.639], [.461, .044, 2.012], alloy, .02)
  metal.box([0, .756, 1.639], [.288, .012, 1.947], graphite)
  for (const s of [-1, 1]) {
    metal.box([s * .267, .667, 1.626], [.009, .041, 1.841], steel, .004)
    light.box([s * .271, .675, 1.501], [.004, .009, 1.53], 0x49c8bc)
    metal.box([s * .185, .762, 1.622], [.031, .016, 1.961], bright, .007)
    for (let i = 0; i < 26; i++) {
      metal.box([s * .059, .767, .701 + i * .074], [.106, .008, .011], alloy)
    }
    for (let i = 0; i < 9; i++) {
      metal.box([s * .214, .303, 1.279 + i * .046], [.006, .099, .014], steel)
    }
    shell.box([s * .222, .114, 2.426], [.128, .082, .211], graphite, .019)
    metal.box([s * .222, .165, 2.426], [.112, .031, .17], steel, .012, [-.17, 0, 0])
  }
  shell.box([0, .65, 2.686], [.251, .081, .024], graphite, .012)
  for (let i = -1; i <= 1; i++) {
    pin(shell, [i * .071, .65, 2.702], .025, .012, i ? steel : teal)
    light.box([i * .071, .65, 2.709], [.024, .004, .002], cyan)
  }
}

function tabletop(table: Batch, cloth: Batch) {
  table.box([0, .792, .69], [.449, .051, 2.275], graphite, .022, undefined, 2)
  table.box([0, .805, .69], [.462, .028, 2.269], pearl, .013)
  cloth.box([0, .829, .69], [.453, .034, 2.24], 0x8eabae, .016, undefined, 2)
  // Head cushion and arm support, moving together with the table top.
  cloth.box([0, .903, -.276], [.339, .051, .157], 0xcddedb, .025, undefined, 2)
  cloth.box([0, .864, -.131], [.342, .047, .517], 0xe2e9e2, .023, undefined, 2)
  for (const s of [-1, 1]) {
    cloth.ball([s * .091, .893, -.034], [.043, .032, .12], 0xcddedb, 14)
    table.box([s * .232, .805, .773], [.004, .009, 1.928], teal)
    for (let i = 0; i < 46; i++) {
      table.box([s * .233, .812, -.138 + i * .039], [.003, i % 5 ? .007 : .014, .003], graphite)
    }
  }
  cloth.box([0, .86, 1.077], [.389, .053, .15], 0x92acad, .024)
  addPatient(cloth)
}

/** A geometric wipe keeps the uncut half opaque. It avoids transparent layers over moving machinery. */
function cutaway(material: THREE.Material, reveal: { value: number }) {
  material.onBeforeCompile = shader => {
    shader.uniforms.ctReveal = reveal
    shader.vertexShader = 'varying float ctSide;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\nctSide = position.x + .31 * position.y;',
    )
    shader.fragmentShader = 'varying float ctSide;\nuniform float ctReveal;\n' + shader.fragmentShader.replace(
      '#include <color_fragment>',
      `#include <color_fragment>
        float sliver = ctSide - ctReveal;
        if (sliver < 0.) discard;
        diffuseColor.rgb = mix(vec3(.16,1.,.77), diffuseColor.rgb, smoothstep(.0,.009,sliver));
      `,
    )
  }
}

export function createScanner() {
  const root = new THREE.Group()
  root.name = 'CT scanner'
  const gantry = new THREE.Group(), rotor = new THREE.Group(), cover = new THREE.Group(), couch = new THREE.Group()
  gantry.name = 'Gantry'
  gantry.position.y = 1
  rotor.name = 'Source and detector'
  cover.name = 'Cutaway shell'
  couch.name = 'Translating patient table'
  root.add(gantry, couch)
  gantry.add(rotor, cover)

  const mat = materials()
  const housing = parts(), rotation = parts(), lid = parts(), support = parts()
  frame(housing)
  drive(rotation)
  face(lid)
  pedestal(support)
  attach(gantry, housing, mat, 'Stationary housing')
  attach(rotor, rotation, mat, 'Drive')
  attach(root, support, mat, 'Pedestal')
  const beam = fanBeam()
  rotor.add(beam)
  const reveal = { value: -1 }
  const finish = { enamel: mat.enamel.clone(), metal: mat.metal.clone(), light: mat.light.clone(), textile: mat.textile }
  for (const m of [finish.enamel, finish.metal, finish.light]) cutaway(m, reveal)
  attach(cover, lid, finish, 'Removable cover')
  const table = new Batch(), textile = new Batch()
  tabletop(table, textile)
  table.mount(couch, mat.enamel, 'Table top')
  textile.mount(couch, mat.textile, 'Patient')
  function update(t: number, open: number, scan: number) {
    const p = clamp01(open)
    reveal.value = -.922 + 1.844 * p
    cover.visible = p < .999
    rotor.visible = p > .001
    rotor.rotation.z = t * TAU / 4
    beam.material.uniforms.alpha.value = clamp01((p - .58) / .36)
    const c = Math.cos(rotor.rotation.z), s = Math.sin(rotor.rotation.z)
    beam.material.uniforms.sweep.value.set(c + .31 * s, .31 * c - s, reveal.value)
    beam.visible = p > .58
    couch.position.z = .797 - 1.326 * clamp01(scan)
  }
  update(0, 0, 0)
  return { root, update }
}
