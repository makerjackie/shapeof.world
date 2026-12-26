/**
 * A hand-built cutaway-scale Voyager. One batched mesh, in metres, dish pointing
 * along +Z. The large dimensions follow JPL's diagram. Small fasteners, blanket
 * folds, wiring and instrument housings are illustrative, not CAD.
 */
import * as T from 'three'
type Pos = [number, number, number]
type Finish = keyof typeof finishes
const finishes = {
  dish: ['#dddbcf', .07], ceramic: ['#ece8da', .17], steel: ['#969fa6', .72],
  rim: ['#c4cad0', .64], foil: ['#b28339', .78], gold: ['#f0b955', .69],
  tape: ['#78532c', .45], graphite: ['#252a32', .23], dark: ['#0b1015', .32],
  black: ['#02060b', .12], glass: ['#12406b', .92], blue: ['#40648b', .69],
  cable: ['#a64f31', .34], film: ['#515861', .5],
} as const
const tau = Math.PI * 2
const v = (p: Pos) => new T.Vector3(...p)
const coord = (a: T.Vector3) => a.toArray() as Pos
const add = (p: Pos, q: Pos): Pos => [p[0] + q[0], p[1] + q[1], p[2] + q[2]]
const circle = (a: number, r: number, z: number): Pos => [Math.cos(a) * r, Math.sin(a) * r, z]
const Z = new T.Vector3(0, 0, 1), Y = new T.Vector3(0, 1, 0)
const orient = (to: Pos, axis = Z) => new T.Quaternion().setFromUnitVectors(axis, v(to).normalize())

export function probeGeometry() {
  const vertices: number[] = [], normals: number[] = [], colors: number[] = [], indices: number[] = []
  const paint = (geometry: T.BufferGeometry, type: Finish, at: Pos, rotation?: T.Quaternion) => {
    if (rotation) geometry.applyQuaternion(rotation)
    const { position, normal } = geometry.attributes
    const offset = vertices.length / 3, [hex, finish] = finishes[type], tint = new T.Color(hex)
    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i), y = position.getY(i), z = position.getZ(i)
      vertices.push(x + at[0], y + at[1], z + at[2])
      normals.push(normal.getX(i), normal.getY(i), normal.getZ(i))
      const k = type === 'dish' ? (.77 + Math.min(1, x * x + y * y) * .23) : 1
      colors.push(tint.r * k, tint.g * k, tint.b * k, finish)
    }
    for (let i = 0; i < (geometry.index?.count ?? position.count); i++) indices.push(offset + (geometry.index?.getX(i) ?? i))
    geometry.dispose()
  }
  const box = (at: Pos, size: Pos, finish: Finish, rotation?: T.Quaternion) => paint(new T.BoxGeometry(...size), finish, at, rotation)
  const rod = (a: Pos, b: Pos, radius: number, finish: Finish, top = radius, n = 8) => {
    const extent = v(b).sub(v(a)), centre = v(a).addScaledVector(extent, .5)
    paint(new T.CylinderGeometry(top, radius, extent.length(), n), finish, coord(centre), orient(coord(extent), Y))
  }
  const disk = (at: Pos, r: number, thickness: number, f: Finish, normal: Pos = [0, 0, 1], n = 40) => {
    const dir = v(normal).normalize()
    rod(coord(v(at).addScaledVector(dir, -.5 * thickness)), coord(v(at).addScaledVector(dir, .5 * thickness)), r, f, r, n)
  }
  const rim = (at: Pos, r: number, tube: number, f: Finish, normal: Pos = [0, 0, 1], n = 64) =>
    paint(new T.TorusGeometry(r, tube, 6, n), f, at, orient(normal))
  // Each span of the deployable boom has three longitudinal spars and diagonal stays.
  const truss = (a: Pos, b: Pos, width: number, count: number, thick: number) => {
    const d = v(b).sub(v(a)), q = orient(coord(d))
    const corner = (i: number, j: number) => coord(v(circle(j * tau / 3, width, 0)).applyQuaternion(q).add(v(a)).addScaledVector(d, i / count))
    for (let j = 0; j < 3; j++) {
      rod(corner(0, j), corner(count, j), thick, 'rim', thick, 6)
      for (let i = 0; i < count; i++) {
        rod(corner(i, j), corner(i, j + 1), thick * .62, 'steel', thick * .62, 4)
        rod(corner(i, j), corner(i + 1, j + 1), thick * .68, 'rim', thick * .68, 4)
      }
    }
    rod(a, b, thick * 1.3, 'graphite')
  }

  // High-gain antenna. Parabolic reflector, folded rim, rear ribs and feed.
  const rimRadius = 1.83, surface = (r: number) => r * r / 6.3
  const dish = new T.LatheGeometry(Array.from({ length: 39 }, (_, i) => {
    const r = rimRadius * i / 38
    return new T.Vector2(r, surface(r))
  }), 128)
  dish.rotateX(Math.PI / 2)
  paint(dish, 'dish', [0, 0, 0])
  rim([0, 0, surface(rimRadius)], rimRadius, .023, 'ceramic', [0, 0, 1], 144)
  rim([0, 0, surface(rimRadius) - .049], rimRadius - .013, .027, 'steel', [0, 0, 1], 144)
  for (const [r, height] of [[.58, .024], [1.27, .017], [1.79, .012]]) rim([0, 0, surface(r) - .055], r, height, 'steel', [0, 0, 1], 96)
  for (let i = 0; i < 32; i++) {
    const a = tau * i / 32
    rod(circle(a, .48, -.066), circle(a, 1.22, .17), .025, 'steel', .019, 5)
    rod(circle(a, 1.22, .17), circle(a, 1.81, .48), .019, 'rim', .015, 5)
    if (i % 4 === 0) rod(circle(a, .7, -.27), circle(a, 1.22, .16), .024, 'steel')
    if (i % 8 === 0) {
      const start = circle(a + .35, 1.39, surface(1.39))
      rod(start, circle(a + .35, .139, 1.16), .014, 'graphite')
      disk(start, .047, .035, 'steel')
    }
  }
  disk([0, 0, .041], .245, .089, 'steel')
  disk([0, 0, .098], .19, .037, 'dark')
  rod([0, 0, .116], [0, 0, .61], .06, 'graphite', .1)
  disk([0, 0, .65], .11, .073, 'foil')
  disk([0, 0, .691], .091, .03, 'black')
  rod([0, 0, 1.05], [0, 0, 1.17], .186, 'dark', .137, 24)
  rim([0, 0, 1.048], .188, .015, 'rim')
  disk([0, 0, 1.242], .117, .166, 'foil')
  disk([0, 0, 1.36], .072, .115, 'ceramic')

  // The ten instrument bays. Small independent folds catch the light on the thermal blankets.
  disk([0, 0, -.18], .62, .36, 'dark')
  disk([0, 0, -.585], .9, .52, 'graphite', [0, 0, 1], 10)
  for (const z of [-.316, -.855]) disk([0, 0, z], .933, .035, 'foil', [0, 0, 1], 10)
  for (let i = 0; i < 10; i++) {
    const a = tau * i / 10 - Math.PI / 2, q = new T.Quaternion().setFromAxisAngle(Z, a)
    const at = (u: number, r: number, z: number) => coord(new T.Vector3(r, u, z).applyQuaternion(q))
    box(at(0, .89, -.59), [.08, .53, .475], i === 0 ? 'graphite' : i % 3 ? 'dark' : 'foil', q)
    for (const u of [-.259, .259]) {
      box(at(u, .934, -.59), [.013, .014, .463], 'steel', q)
      for (const z of [-.81, -.38]) disk(at(u, .947, z), .015, .012, 'rim', circle(a, 1, 0), 6)
    }
    if (i === 0) continue
    if (i % 3 === 0) {
      for (let j = 0; j < 11; j++) box(at(-.22 + j * .044, .94, -.59), [.023, .04, .408], 'graphite', q)
    } else {
      for (let j = 0; j < 8; j++) {
        const e = q.clone().multiply(new T.Quaternion().setFromAxisAngle(Z, Math.sin(j * 7.12 + i) * .34))
        box(at(-.208 + j * .06, .941, -.59), [.017, .063, .451], i % 2 ? 'graphite' : 'foil', e)
      }
      box(at(0, .96, -.68), [.013, .5, .018], 'tape', q)
    }
  }
  disk([0, 0, -.953], .465, .2, 'steel')
  disk([0, 0, -1.074], .37, .05, 'graphite')
  rim([0, 0, -1.11], .452, .036, 'rim')
  for (const x of [-1, 1]) for (const y of [-1, 1]) {
    const a: Pos = [.47 * x, .47 * y, -.93]
    box(a, [.15, .2, .14], 'foil')
    rod(a, add(a, [.05 * x, .05 * y, -.23]), .019, 'graphite', .067, 12)
  }

  // Protective cover of the Golden Record, with simplified line diagrams.
  const back: Pos = [0, -1, 0], record = (x: number, z: number, h = .978): Pos => [x, -h, -.589 + z]
  disk(record(0, 0, .95), .175, .033, 'tape', back, 72)
  disk(record(0, 0, .969), .166, .013, 'gold', back, 72)
  rim(record(0, 0), .162, .006, 'rim', back, 72)
  for (let i = 0; i < 8; i++) {
    const a = i * tau / 8
    disk(record(.149 * Math.cos(a), .149 * Math.sin(a), .98), .0048, .007, 'tape', back, 6)
  }
  for (const x of [-1, 1]) for (const y of [-1, 1]) {
    box(record(.169 * x, .174 * y, .944), [.108, .019, .032], 'steel')
    disk(record(.194 * x, .174 * y, .953), .013, .016, 'gold', back, 6)
    disk(record(.194 * x, .174 * y, .962), .007, .003, 'graphite', back, 6)
  }
  rim(record(-.062, .063), .046, .0018, 'tape', back, 48)
  rim(record(-.062, .063), .008, .0016, 'tape', back, 16)
  for (let i = 0; i < 14; i++) {
    const a = tau * i / 14, radius = .045 + .029 * Math.abs(Math.sin(i * 9.1))
    rod(record(-.042, -.052), record(-.042 + radius * Math.sin(a), -.052 + radius * Math.cos(a)), .0011, 'tape', .0011, 4)
  }
  for (let i = 0; i < 6; i++) {
    const z = .024 + .01 * i
    rod(record(.01, z), record(.09 - .012 * (i % 3), z), .0016, 'tape', .0016, 4)
  }
  box(record(.068, -.045), [.053, .002, .057], 'tape')
  box(record(.068, -.045, .98), [.046, .002, .049], 'gold')
  rim(record(.068, -.045, .982), .018, .0019, 'tape', back, 24)

  // Three finned power units in line on the opposite side to the imaging platform.
  truss([-.72, .02, -.56], [-2.55, -.17, -.66], .12, 5, .021)
  for (let i = 0; i < 3; i++) {
    const c: Pos = [-2.86 - i * .575, -.17, -.66]
    disk(c, .167, .535, 'graphite', [1, 0, 0], 24)
    for (const dx of [-.245, .245]) disk(add(c, [dx, 0, 0]), .19, .045, 'steel', [1, 0, 0], 24)
    for (let k = 0; k < 10; k++) {
      const a = k * tau / 10
      box(add(c, [0, .216 * Math.cos(a), .216 * Math.sin(a)]), [.45, .136, .018], 'film', new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), a))
    }
    rod(add(c, [-.28, 0, 0]), add(c, [-.34, 0, 0]), .06, 'foil')
  }
  for (const x of [-2.82, -3.4, -3.98]) {
    for (const sign of [-1, 1]) {
      rod([x + .189 * sign, -.22, -.443], [x + .189 * sign, .09, -.55], .014, 'steel')
      disk([x + .189 * sign, .09, -.55], .027, .067, 'foil', [1, 0, 0], 8)
    }
    for (const y of [.09, .058]) rod([x - .267, y, -.55], [x + .267, y, -.55], .011, 'tape')
  }
  rod([-.82, .1, -.5], [-4.24, .09, -.55], .012, 'cable')
  // Optical platform and two different apertures; the larger IR assembly sits behind the cameras.
  truss([.84, .06, -.57], [3.18, .16, -.58], .148, 7, .019)
  for (const y of [-.035, .024]) rod([.77, y, -.42], [3.1, y + .09, -.44], .013, y < 0 ? 'tape' : 'cable')
  box([1.45, .32, -.52], [.31, .25, .245], 'gold')
  box([2.12, .175, -.43], [.29, .27, .3], 'graphite')
  disk([2.12, .175, -.213], .112, .15, 'steel')
  box([2.56, .144, -.56], [.255, .42, .42], 'foil')
  disk([3.18, .16, -.51], .215, .46, 'steel', [0, 1, 0])
  box([3.47, .14, -.54], [.74, .66, .52], 'dark')
  box([3.48, .14, -.25], [.68, .6, .065], 'foil')
  for (let i = 0; i < 2; i++) {
    const x = 3.32 + i * .327, r = i ? .115 : .148, z = i ? .07 : .3
    box([x, .035, -.185], [.31, .326, .17], 'graphite')
    rod([x, .035, -.11], [x, .035, z], r * .82, 'dark', r, 24)
    for (let j = 0; j < 5; j++) {
      const ratio = (j + 1) / 6
      rim([x, .035, -.093 + (z + .096) * ratio], r * (.83 + .17 * ratio), .007, j === 0 || j === 4 ? 'steel' : 'graphite', [0, 0, 1], 32)
    }
    for (const sx of [-1, 1]) for (const sy of [-1, 1])
      disk([x + sx * .13, .035 + sy * .135, -.09], .012, .026, 'rim', [0, 0, 1], 6)
    disk([x, .035, z + .005], r, .034, 'rim')
    disk([x, .035, z + .028], r * .87, .021, 'black')
    disk([x, .035, z + .041], r * .59, .009, 'glass')
    for (const scale of [.697, .794]) rim([x, .035, z + .038], r * scale, .004, 'film', [0, 0, 1], 32)
    rim([x, .035, z + .045], r * .62, .004, 'blue')
  }
  disk([3.49, .537, -.24], .24, .34, 'ceramic', [0, 0, 1])
  disk([3.49, .537, -.053], .195, .04, 'black')
  disk([3.49, .537, -.021], .133, .025, 'glass')
  disk([3.49, .537, .027], .047, .06, 'dark')
  for (const sign of [-1, 1]) {
    rod([3.49 + .181 * sign, .537, -.027], [3.49, .537, .025], .007, 'rim')
    rod([3.49, .537 + .181 * sign, -.027], [3.49, .537, .025], .007, 'rim')
    rim([3.49, .537, -.25 + .106 * sign], .237, .011, 'steel')
    box([3.49 + .312 * sign, .154, -.196], [.034, .766, .042], 'film')
    box([3.47 + .38 * sign, .116, -.484], [.016, .5, .46], 'steel')
  }
  for (let i = 0; i < 9; i++) box([3.862, -.073 + i * .048, -.452], [.032, .018, .35], 'dark')
  box([3.913, .168, -.489], [.208, .267, .585], 'foil')
  disk([3.913, .168, -.164], .076, .081, 'dark')
  for (const x of [1.45, 2.56, 3.913]) {
    const y = x === 1.45 ? .32 : .156, z = x === 1.45 ? -.52 : x === 2.56 ? -.56 : -.489
    const w = x === 1.45 ? .315 : x === 2.56 ? .257 : .211, h = x === 1.45 ? .253 : x === 2.56 ? .423 : .271, length = x === 1.45 ? .248 : x === 2.56 ? .423 : .59
    for (const sign of [-1, 1]) {
      box([x + .33 * w * sign, y, z], [.017, h, length], 'tape')
      box([x, y + .498 * h * sign, z], [w + .012, .011, length + .007], 'graphite')
      for (const side of [-1, 1]) disk([x + side * (w / 2), y + h * .394 * sign, z + length * .405], .013, .022, 'rim', [1, 0, 0], 6)
    }
  }
  // 13 m magnetometer mast. Two ten-metre, mutually perpendicular radio antennae below.
  const root: Pos = [-.55, .638, -.65], end = v([-1, .82, -.27]).setLength(13)
  truss(root, coord(v(root).add(end)), .096, 39, .012)
  for (const k of [.5, 1]) {
    const head = coord(v(root).addScaledVector(end, k))
    box(head, [.32, .23, .24], 'graphite')
    box(add(head, [0, 0, .12]), [.207, .175, .044], 'gold')
  }
  for (const sign of [-1, 1]) {
    const start: Pos = [.565 * sign, -.63, -.718], axis = v([sign, -.86, -.51]).setLength(10)
    rod(start, coord(v(start).add(axis)), .017, 'rim', .006)
    rod(start, coord(v(start).addScaledVector(axis, .064)), .041, 'foil', .035)
  }
  const geometry = new T.BufferGeometry()
  geometry.setIndex(indices)
  geometry.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  geometry.setAttribute('normal', new T.Float32BufferAttribute(normals, 3))
  geometry.setAttribute('finish', new T.Float32BufferAttribute(colors, 4))
  return geometry
}

/** One material and one draw call, including the different finishes. The
 * studio light stays fixed in model space as the visitor rotates the camera.
 */
export function probeMaterial() {
  return new T.ShaderMaterial({
    side: T.DoubleSide,
    vertexShader: /* glsl */ `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      attribute vec4 finish;
      varying vec4 metal;
      varying vec3 point, n, toEye;
      void main() {
        metal = finish;
        point = position;
        n = normal;
        toEye = cameraPosition - position;
        vec4 mv = modelViewMatrix * vec4(position, 1.);
        gl_Position = projectionMatrix * mv;
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: /* glsl */ `
      #include <common>
      #include <logdepthbuf_pars_fragment>
      varying vec4 metal;
      varying vec3 point, n, toEye;
      float sq(float a) { return a * a; }
      float hash(vec3 p) {
        p = fract(p * vec3(.1031, .11369, .13787));
        p += dot(p, p.yzx + 17.33);
        return fract((p.x + p.y) * p.z);
      }
      float crinkle(vec3 p) {
        vec3 cell = floor(p), f = fract(p);
        float a = mix(mix(hash(cell), hash(cell + vec3(1.,0.,0.)), f.x),
                      mix(hash(cell + vec3(0.,1.,0.)), hash(cell + vec3(1.,1.,0.)), f.x), f.y);
        cell.z += 1.;
        float b = mix(mix(hash(cell), hash(cell + vec3(1.,0.,0.)), f.x),
                      mix(hash(cell + vec3(0.,1.,0.)), hash(cell + vec3(1.,1.,0.)), f.x), f.y);
        return mix(a, b, f.z);
      }
      void main() {
        #include <logdepthbuf_fragment>
        vec3 v = normalize(toEye), normal = normalize(n);
        if (dot(v, normal) < 0.) normal = -normal;
        vec3 tint = metal.rgb;
        float gloss = metal.a;
        bool blanket = abs(gloss - .78) < .005;
        float cloth = float(abs(gloss - .23) < .005);
        float fine = 1. - smoothstep(.006, .059, length(fwidth(point)));
        if (blanket || cloth > .5) {
          vec3 p = point * vec3(36., 26., 31.);
          vec3 wrinkle = vec3(crinkle(p), crinkle(p.yzx), crinkle(p.zxy)) - .5;
          float crease = crinkle(p * 2.38 + wrinkle);
          normal = normalize(normal + (wrinkle + .36 * (crease - .5)) * mix(1.46, .29, cloth) * fine);
          tint *= mix(1., .54 + .84 * crease, fine);
        }
        float front = max(dot(v, normal), 0.);
        vec3 l = normalize(vec3(-.93, .62, .93));
        vec3 fill = normalize(vec3(.6, -.15, -.95));
        float warm = max(0., dot(l, normal));
        float cold = max(0., dot(fill, normal));
        vec3 gold = vec3(1., .888, .72), ice = vec3(.38, .62, 1.);
        vec3 radiance = (gold * 1.36 * warm + ice * cold * .93 + vec3(.115, .147, .19)) * tint;
        vec3 reflection = reflect(-v, normal);
        // The bright plate, cool rim and dark rear deck reflected in bare metal.
        vec3 glint = mix(vec3(1.), tint, gloss);
        float plate = exp(-sq((reflection.y - .63) * 5.6));
        float lip = exp(-sq((reflection.z + .21) * 19.));
        float fresnel = pow(1. - front, 4.);
        radiance += gloss * glint * (ice * plate * .61 + gold * lip * .72 + .42 * fresnel);
        float highlight = max(0., dot(l, reflection));
        radiance += glint * pow(highlight, mix(21., 155., gloss)) * (2.4 * gloss + .064);
        radiance += ice * pow(max(dot(fill, reflection), 0.), 47.) * (.08 + .54 * gloss);
        // Coarse self-shadow on the central bay under the dish.
        float behind = 1. - smoothstep(-.44, .09, point.z);
        float covered = 1. - smoothstep(1.57, 1.91, length(point.xy + (.41 - point.z) * l.xy));
        radiance *= 1. - behind * covered * .55;
        if (abs(gloss - .69) < .005) {
          vec2 radial = point.xz + vec2(0., .589);
          float phi = atan(radial.y, radial.x) + .94 * v.z - v.x;
          float brush = .6 + .4 * sin(length(radial) * 1203.);
          float glint = 1.28 * pow(abs(sin(phi + .41)), 6.) + .26 * pow(abs(cos(phi)), 24.);
          radiance += tint * vec3(1., .89, .58) * (.56 + glint) * mix(1., .84 + .16 * brush, fine);
        }
        if (gloss > .90) {
          vec2 optical;
          if (point.y > .34) optical = (point.xy - vec2(3.49, .537)) / .134;
          else if (point.x < 3.48) optical = (point.xy - vec2(3.32, .035)) / .087;
          else optical = (point.xy - vec2(3.647, .035)) / .068;
          float r = length(optical);
          float iris = smoothstep(.57, .74, r) * (1. - smoothstep(.83, 1., r));
          float highlight = exp(-dot(optical + vec2(.35, -.49) + .35 * v.xy, optical + vec2(.35, -.49) + .35 * v.xy) * 12.);
          radiance = mix(vec3(.0018, .0045, .010), tint, .41 * iris + .41 * r);
          radiance += vec3(.28, .49, .91) * highlight + vec3(.16, .058, .063) * iris;
        }
        // The four stays cast thin, projected shadows on the paraboloid.
        if (gloss < .10) {
          vec2 uv = point.xy - point.z * l.xy / l.z;
          float shade = 0.;
          for (int j = 0; j < 4; j++) {
            float a = float(j) * 1.5707963 + .35;
            vec2 ray = vec2(cos(a), sin(a));
            vec2 p = 1.39 * ray - .307 * l.xy / l.z;
            vec2 q = .139 * ray - 1.16 * l.xy / l.z;
            float t = clamp(dot(uv - p, q - p) / dot(q - p, q - p), 0., 1.);
            float r = length(uv - mix(p, q, t));
            float blur = max(.002 + .014 * t, length(fwidth(uv)) * .45);
            shade += (1. - smoothstep(.002, .018 + blur, r)) * min(.89, .021 / blur);
          }
          vec2 tower = -l.xy / l.z;
          float u = clamp(dot(uv, tower) / dot(tower, tower), .04, .68);
          float core = length(uv - tower * u);
          shade += .84 * (1. - smoothstep(.054, .092, core));
          shade += .89 * (1. - smoothstep(.14, .196, length(uv - tower * 1.12)));
          radiance *= 1. - .82 * min(shade, 1.);
          radiance *= .74 + .26 * smoothstep(.17, .34, length(point.xy));
        }
        gl_FragColor = vec4(radiance, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
}

export const DETAILS = [
  {
    title: '高增益天线', action: '寻找金唱片',
    text: '直径约 3.7 米的天线始终朝向地球。拖动查看舱体，缩小能看到完整的 13 米磁强计伸杆。',
    target: [-.08, .12, -.18], eye: [.54, -.57, 1.1], span: 8.8, height: 5,
  },
  {
    title: '给陌生人的唱片', action: '寻找相机',
    text: '十面舱体上挂着镀金唱片。保护罩上的图案说明了播放方法。这里简化了刻纹。',
    target: [0, -.931, -.59], eye: [.062, -1, -.25], span: .87, height: .73,
  },
  {
    title: '飞过行星时的眼睛', action: '寻找电源',
    text: '窄角相机拍细节，广角相机看全景。它们装在能转动的扫描平台上。',
    target: [3.46, .187, -.19], eye: [.52, .31, 1], span: 2.22, height: 1.70,
  },
  {
    title: '远离太阳，靠什么发电？', action: '看完整飞船',
    text: '三台放射性同位素温差发电机排成一列，把衰变热转化为电能。外侧的散热片把余热送入太空。',
    target: [-3.34, -.16, -.656], eye: [-.58, .6, 1], span: 3.17, height: 1.81,
  },
  {
    title: '两根天线和一根长杆', action: '回到碟形天线',
    text: '两根约 10 米的天线探测等离子体波。磁强计远离舱体，减少飞船本身的磁场干扰。',
    target: [-1.36, .69, -1.58], eye: [.06, .08, 1], span: 19.3, height: 16.98,
  },
] as const
