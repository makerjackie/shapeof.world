/** The drop as the eye sees it: hanging from a leaf, with the pond upside down inside it. */
import { BufferAttribute, BufferGeometry, CatmullRomCurve3, DoubleSide, FrontSide, Group, LatheGeometry, Mesh, PlaneGeometry, Vector2, Vector3 } from 'three'
import { hangingDrop } from './model'
import { glow, type Optics } from './optics'

export const drop = hangingDrop()

/** The pond around the drop, by direction. The backdrop shows it blurred; the drop bends it. */
const pond = /* glsl */ `
  float bank(float around, float seed) {
    return .035 + .13 * sq(noise(vec3(around * 1.7, seed, 0.))) + .05 * noise(vec3(around * 6., seed, 3.));
  }
  vec3 pond(vec3 d, float sharp) {
    float around = atan(d.x, -d.z), up = d.y, soft = mix(.16, .012, sharp);
    // Evening light low over the far bank; dark, still water below it.
    vec3 sky = mix(vec3(.98, .92, .46), vec3(.16, .50, .30), smoothstep(.0, .40, up));
    sky = mix(sky, vec3(.008, .060, .070), smoothstep(.26, .9, up));
    vec3 water = mix(vec3(.30, .48, .20), vec3(.002, .026, .030), smoothstep(.02, -.42, up));
    water *= .72 + .5 * noise(vec3(around * 5., up * 60., 2.)) * sharp;
    vec3 color = mix(water, sky, smoothstep(-soft, soft, up));
    // Bushes on the bank, with grass along their edge, and both again in the water. Nothing stands
    // alone: the drop draws the pond out so far that a single reed would look like a scratch on it.
    float height = bank(around, 1.) * (up < 0. ? .75 : 1.), grass = 0.;
    for (int i = 0; i < 3; i++) {
      float n = float(i), at = around * (23. + n * 17.) + n * 3.7, r = hash(vec3(floor(at), n, 4.));
      grass += (.008 + .034 * r) * sq(1. - abs(2. * fract(at) - 1.));
    }
    height += grass * sharp * step(0., up); // ripples wipe it out of the reflection
    float bush = smoothstep(height + soft, height - soft, abs(up));
    color = mix(color, vec3(.010, .040, .016), bush * .94);
    // The sun just clears the bushes.
    float sun = dot(d, normalize(vec3(.34, .22, -.9)));
    color += vec3(1., .84, .46) * (smoothstep(.86, 1., sun) * .5 + smoothstep(.988, .996, sun) * 2.6 * sharp);
    return color;
  }
`

const backdropVertex = /* glsl */ `
  varying vec2 vAt;
  void main() { vAt = position.xy; gl_Position = vec4(position.xy, 1., 1.); }
`
const backdropFragment = /* glsl */ `
  ${pond}
  uniform mat3 uTurn; uniform vec2 uSpread;
  varying vec2 vAt;
  void main() {
    vec3 color = vec3(0.);
    // Once under the microscope nothing of the pond is left to see, so none of it is worked out.
    if (uInside < .75) {
      vec3 d = normalize(uTurn * vec3(vAt * uSpread, -1.));
      for (int i = 0; i < 5; i++) {
        float a = float(i) * 2.4, r = .06 * sqrt(float(i));
        color += pond(normalize(d + vec3(cos(a) * r, sin(a) * r, 0.)), 0.) * .2;
      }
      color = color * sqrt(color) * vec3(.050, .066, .064);
      // Lights on the water, far out of focus.
      for (int i = 0; i < 3; i++) {
        float n = float(i);
        vec2 grid = vAt * uSpread * (5.2 + n * 3.6) + n * 11.3, id = floor(grid);
        float r = hash(vec3(id, n)), wide = .16 + .20 * hash(vec3(id, n + 7.));
        vec2 off = fract(grid) - .5 - (vec2(hash(vec3(id, 5.)), hash(vec3(id, 9.))) - .5) * (1. - 2. * wide);
        float disc = smoothstep(wide, wide - .05, length(off)) * (.55 + .45 * smoothstep(.3, 1., length(off) / wide));
        float low = smoothstep(.22, -.06, d.y) * smoothstep(-.40, -.06, d.y);
        color += mix(vec3(.24, .60, .30), vec3(.95, .80, .36), step(.80, hash(vec3(id, 3.)))) * disc * step(.55, r) * low * (.012 + .050 * r * r * r);
      }
    }
    // Under the microscope the water keeps the green of the pond, only darker: daylight from above, weed-green below, cloudy as pond water is.
    if (uInside > 0.) {
      vec3 way = normalize(uTurn * vec3(vAt * uSpread * 2.6, -1.));
      float cloud = noise(way * 2.1 + 4.) * .65 + noise(way * 4.7 + 9.) * .35, up = clamp(vAt.y * .5 + .5, 0., 1.);
      vec3 field = mix(vec3(.0014, .0088, .0066), vec3(.0068, .0168, .0052), smoothstep(.1, 1., up)) * (.62 + .76 * cloud);
      field *= 1.18 - .82 * smoothstep(.1, 1.45, length(vAt * vec2(.86, 1.)));
      color = mix(color, field, smoothstep(.0, .75, uInside));
    }
    color += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - .5) * .0010;
    gl_FragColor = vec4(max(color, 0.), 1.);
  }
`

const waterVertex = /* glsl */ `
  varying vec3 vPlace, vOut, vView;
  void main() {
    vec4 view = modelViewMatrix * vec4(position, 1.);
    vPlace = position; vOut = normal; vView = view.xyz;
    gl_Position = projectionMatrix * view;
  }
`
/** Light enters the front, crosses to the back and leaves: that turns the pond upside down. */
const waterFragment = /* glsl */ `
  ${pond}
  uniform vec3 uEye, uSize; uniform float uTop, uSurface;
  varying vec3 vPlace, vOut, vView;
  void main() {
    vec3 n = normalize(vOut), i = normalize(vPlace - uEye);
    float facing = clamp(-dot(i, n), 0., 1.), edge = 1. - facing;
    // The drop thins to nothing where it clings to the leaf.
    float hold = smoothstep(uTop, uTop * .68, vPlace.y);
    vec3 color; float alpha;
    if (uSurface < .5) {
      vec3 inward = refract(i, n, 1. / 1.333);
      vec3 p = n, q = normalize(inward);
      vec3 far = p - 2. * dot(p, q) * q;            // the point where the ray meets the back
      vec3 wall = normalize(far * uSize.x / uSize);
      vec3 outward = refract(q, -wall, 1.333);
      float lost = step(length(outward), .01);
      vec3 seen = mix(outward, reflect(q, -wall), lost);
      color = pond(normalize(seen + 1e-5), mix(.9, .1, smoothstep(.42, .74, vPlace.y / uTop))) * mix(.46, .22, lost);
      // Light gathers low on the side away from the sun.
      float pool = smoothstep(.35, 1., dot(n, normalize(vec3(-.35, -.82, .28))));
      color += vec3(.62, .85, .34) * pool * pool * .22;
      color *= smoothstep(1.02, .80, edge) * .9 + .1;
      color *= mix(1., .8, smoothstep(.0, .4, vPlace.y / uTop));
      alpha = hold;
      float open = 1. - smoothstep(.0, .55, uInside);
      color *= open * hold; alpha *= open;
    } else {
      float mirror = .02 + .98 * pow(edge, 5.);
      vec3 r = reflect(i, n);
      color = pond(r, .4) * mirror * .5;
      // A window's worth of sky, bent over the shoulder of the drop.
      vec2 pane = (vec2(atan(n.x, n.z), asin(clamp(n.y, -1., 1.))) - vec2(-.80, .36)) / vec2(.15, .27);
      float window = smoothstep(1., .72, abs(pane.x + pane.y * pane.y * .16)) * smoothstep(1., .82, abs(pane.y)) * smoothstep(uTop * .46, uTop * .30, vPlace.y);
      window *= .55 + .45 * smoothstep(-1., .8, pane.y);
      color += vec3(.86, .97, 1.) * window * .95;
      vec2 spark = (vec2(atan(n.x, n.z), n.y) - vec2(.72, -.52)) / vec2(.16, .055);
      color += vec3(1., .92, .66) * exp(-dot(spark, spark) * 1.6) * .8;
      // Light from the sides: the outline glows.
      vec3 side = sideLight(normalize((viewMatrix * vec4(n, 0.)).xy + 1e-4));
      color += side * (pow(edge, 5.) * .5 + smoothstep(.86, .985, edge) * .55) * vec3(.75, 1., .95);
      // As the lens passes through the surface, the surface thins out.
      float close = smoothstep(.15, 1.6, -vView.z);
      color *= close * hold; alpha = 0.;
    }
    gl_FragColor = vec4(color, alpha);
  }
`

const leafVertex = /* glsl */ `
  attribute vec2 aLeaf;
  varying vec3 vNormal, vView; varying vec2 vLeaf;
  void main() {
    vec4 view = modelViewMatrix * vec4(position, 1.);
    vNormal = normalMatrix * normal; vView = view.xyz; vLeaf = aLeaf;
    gl_Position = projectionMatrix * view;
  }
`
const leafFragment = /* glsl */ `
  varying vec3 vNormal, vView; varying vec2 vLeaf;
  void main() {
    vec3 n = normalize(vNormal), v = normalize(-vView);
    if (dot(n, v) < 0.) n = -n;
    float across = vLeaf.y, along = vLeaf.x;
    float sharp = smoothstep(.62, .06, along);
    float vein = pow(.5 + .5 * cos(across * 34.), 8.) * sharp;
    float middle = exp(-across * across * 210.);
    float cells = noise(vec3(along * 260., across * 26., 1.)) * sharp;
    float through = .35 + .65 * smoothstep(-.6, .8, dot(n, normalize(vec3(-.3, .7, .2))));
    vec3 color = mix(vec3(.035, .13, .022), vec3(.16, .40, .05), through) * (.62 + cells * .5);
    color += vec3(.22, .44, .10) * vein * .35 + vec3(.55, .85, .30) * middle * .35;
    float rim = smoothstep(.86, .99, abs(across));
    color += vec3(.75, 1., .55) * rim * .55 * (.3 + .7 * sharp);
    color += vec3(.8, .95, 1.) * pow(max(dot(reflect(-v, n), normalize(vec3(-.4, .75, .5))), 0.), 24.) * .28;
    float dim = mix(1., .16, smoothstep(.12, .95, along)) * (1. - smoothstep(.0, .5, uInside));
    gl_FragColor = vec4(color * dim * .62, 1. - smoothstep(.0, .5, uInside));
  }
`

/** A grass-like blade that comes down from the upper right and ends in the drop. */
function leaf() {
  const spine = new CatmullRomCurve3([
    new Vector3(20, drop.top - 520, 0), new Vector3(190, drop.top + 260, -60), new Vector3(620, drop.top + 1150, -260),
    new Vector3(1900, drop.top + 2500, -900), new Vector3(4600, drop.top + 4100, -2300), new Vector3(9800, drop.top + 5400, -5200),
  ])
  const rowsAlong = 160, across = 16
  const positions: number[] = [], place: number[] = [], index: number[] = []
  const at = new Vector3(), ahead = new Vector3(), side = new Vector3(), up = new Vector3(), point = new Vector3()
  for (let i = 0; i <= rowsAlong; i++) {
    const u = i / rowsAlong
    spine.getPointAt(u, at)
    spine.getTangentAt(u, ahead)
    side.set(0.84, 0.05, 0.54).addScaledVector(ahead, -ahead.dot(side)).normalize()
    up.crossVectors(ahead, side).normalize()
    const width = 1650 * (1 - Math.exp(-(((u + 0.002) / 0.118) ** 0.86)))
    for (let j = 0; j <= across; j++) {
      const w = j / across * 2 - 1
      point.copy(at).addScaledVector(side, w * width).addScaledVector(up, Math.abs(w) ** 1.4 * width * 0.42)
      positions.push(point.x, point.y, point.z)
      place.push(u, w)
      if (i < rowsAlong && j < across) {
        const a = i * (across + 1) + j, b = a + across + 1
        index.push(a, b, a + 1, b, b + 1, a + 1)
      }
    }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3))
  geometry.setAttribute('aLeaf', new BufferAttribute(new Float32Array(place), 2))
  geometry.setIndex(index)
  geometry.computeVertexNormals()
  return geometry
}

export function createDrop(shared: Optics) {
  const group = new Group()
  const eye = { value: new Vector3() }
  const outline = drop.outline.filter((_, i) => i % 3 === 0 || i === drop.outline.length - 1).map(({ r, z }) => new Vector2(r, z))
  // Where the drop meets the leaf it draws up into a thin collar.
  for (let i = 1; i <= 14; i++) {
    const rise = i / 14
    outline.push(new Vector2(450 * Math.sqrt(1 - rise * rise), drop.top + rise * 330))
  }
  const body = new LatheGeometry(outline, 128)
  // The leaf pulls the neck of the drop along with it.
  const points = body.getAttribute('position')
  for (let i = 0; i < points.count; i++) {
    const above = Math.max(0, points.getY(i) - (drop.top - 1100)) / 1000
    points.setX(i, points.getX(i) + above * above * 190)
    points.setZ(i, points.getZ(i) - above * above * 34)
  }
  const uniforms = { uEye: eye, uSize: { value: new Vector3(drop.radius, (drop.top - drop.bottom) / 2, drop.radius) }, uTop: { value: drop.top + 240 } }
  const inside = new Mesh(body, glow(shared, { vertexShader: waterVertex, fragmentShader: waterFragment, side: FrontSide, uniforms: { ...uniforms, uSurface: { value: 0 } } }))
  const surface = new Mesh(body, glow(shared, { vertexShader: waterVertex, fragmentShader: waterFragment, side: FrontSide, uniforms: { ...uniforms, uSurface: { value: 1 } } }))
  const blade = new Mesh(leaf(), glow(shared, { vertexShader: leafVertex, fragmentShader: leafFragment, side: DoubleSide }))
  blade.renderOrder = 1
  inside.renderOrder = 2
  surface.renderOrder = 30
  group.add(blade, inside, surface)
  for (const mesh of [blade, inside, surface]) mesh.frustumCulled = false
  return {
    group, eye, blade, inside, surface,
    dispose() { for (const mesh of [blade, inside, surface]) { mesh.geometry.dispose(); mesh.material.dispose() } },
  }
}

export function createBackdrop(shared: Optics) {
  const material = glow(shared, { vertexShader: backdropVertex, fragmentShader: backdropFragment, depthTest: false, uniforms: { uTurn: { value: null }, uSpread: { value: new Vector2(1, 1) } } })
  const mesh = new Mesh(new PlaneGeometry(2, 2), material)
  mesh.renderOrder = 0
  mesh.frustumCulled = false
  return { mesh, uniforms: material.uniforms as { uTurn: { value: unknown }; uSpread: { value: Vector2 } }, dispose() { mesh.geometry.dispose(); material.dispose() } }
}
