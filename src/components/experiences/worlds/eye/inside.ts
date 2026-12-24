/**
 * Inside the eye. The camera floats behind the lens and looks at the retina, where the street lands upside down;
 * behind it the lens hangs in its threads. Every point of the picture is found by going back through the nodal point,
 * so it is turned over and bent by the bowl exactly as it should be. The second view shows what the nerve passes on.
 */
import { AdditiveBlending, BackSide, BufferAttribute, BufferGeometry, Color, DoubleSide, Group, LatheGeometry, Mesh, PlaneGeometry, ShaderMaterial, SphereGeometry, Vector2, Vector3, type PerspectiveCamera } from 'three'
import { disc, drawVessels, fundusGlsl } from './fundus'
import { noise, street as streetGlsl } from './glsl'
import { clamp, damp } from './math'
import type { Control, Place } from './places'
import type { Street } from './street'

/** Radius of the retina, and where rays seem to cross, measured from the centre of the eye. */
const bowl = 11.3, nodal = 5.4
/** A point of the retina, `x` and `y` millimetres along it from the middle of sight. */
export const onRetina = (x: number, y: number, out = new Vector3(), radius = bowl) => { const r = Math.hypot(x, y), a = r / bowl, k = r ? Math.sin(a) / r : 0; return out.set(x * k, y * k, -Math.cos(a)).multiplyScalar(radius) }
/** Things in the street worth looking at: tangent of their direction, right and up. */
const sights: [number, number][] = [[-0.03, 0.02], [0.04, -0.02], [-0.66, 0.42], [-0.02, 0.27], [0.25, 0.16], [0.79, 0.47], [-0.2, 0.19], [-0.7, -0.1], [0.05, 0.05]]

export function createInside(control: Control, street: Street, detail: number): Place & { gaze: Vector2 } {
  const group = new Group(), room = new Group(), vessels = drawVessels(detail < 1 ? 1536 : 2560), shared = { uWide: { value: street.wide }, uSeconds: { value: 0 }, uVessels: { value: vessels } }
  const lightOn = /* glsl */ `
    uniform sampler2D uWide; uniform float uSeconds;
    vec3 landing(vec3 p, float lod) { vec3 d = vec3(0., 0., ${nodal}) - p; vec2 at = onWide(vec2(-d.x, d.y) / max(d.z, .01)); return d.z < 1. ? vec3(0.) : min(textureLod(uWide, at, lod).rgb, vec3(7.)) * inside(at, .10); }
  `
  const shell = new Mesh(new SphereGeometry(bowl, 128, 96), new ShaderMaterial({
    side: BackSide, uniforms: shared, vertexShader: 'varying vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: /* glsl */ `
      ${noise} ${streetGlsl} ${lightOn} ${fundusGlsl} varying vec3 vP;
      void main() {
        vec3 n = normalize(vP); float a = acos(clamp(-n.z, -1., 1.)), r = a * ${bowl}; vec2 m = r > 1e-4 ? normalize(n.xy) * r : vec2(0.);
        vec3 back = fundus(m); vec3 hit = landing(vP, 0.), haze = landing(vP, 6.);
        vec3 c = back * (vec3(.21, .185, .16) * smoothstep(2.6, .3, a) + haze * .26);
        // The retina is almost clear: the picture lies on it and takes on some of its colour. The disc has nothing to catch it with.
        float plate = smoothstep(1.12, .92, length((m - vec2(${disc.x}, ${disc.y})) / vec2(${disc.wide}, ${disc.high})));
        c += hit * (vec3(.22) + back * vec3(.80, 1.5, 1.9)) * .80 * (1. - .85 * plate); c += back * plate * .55;
        vec3 v = normalize(cameraPosition - vP); float wet = pow(clamp(dot(reflect(-v, -n), normalize(vec3(.1, .2, 1.))), 0., 1.), 60.); c += vec3(.9, .6, .4) * wet * .025 * (.4 + cloud(vP * 2.));
        // Towards the front the retina ends in a scalloped line, and a brown band leads to the lens.
        float round = atan(vP.y, vP.x), teeth = 1.98 + .030 * abs(sin(round * 22.)) + .02 * cloud(vec3(round * 9., 1., 1.)); float brown = smoothstep(teeth, teeth + .015, a);
        vec3 band = mix(vec3(.050, .017, .009), vec3(.10, .036, .018), cloud(vec3(round * 40., a * 8., 2.))) * (.8 + .5 * cloud(vP * 3.)); c = mix(c, band * (.9 + 1.4 * smoothstep(2.0, 2.5, a)), brown);
        gl_FragColor = vec4(c, 1.);
      }`,
  }))
  room.add(shell)

  // ---------- the lens in its threads, seen from behind
  const curve = Array.from({ length: 40 }, (_, i) => { const r = 4.55 * i / 39; return new Vector2(r, 5.39 + 6.475 - Math.sqrt(6.475 ** 2 - r * r)) }), glass = new LatheGeometry(curve, 96); glass.rotateX(Math.PI / 2)
  const lens = new Mesh(glass, new ShaderMaterial({
    side: DoubleSide, uniforms: shared, vertexShader: 'varying vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: /* glsl */ `
      ${noise} ${streetGlsl} ${lightOn} varying vec3 vP;
      void main() {
        float r = length(vP.xy); vec3 n = normalize(vP - vec3(0., 0., 11.865)), v = normalize(cameraPosition - vP); vec2 q = vP.xy / 2.4;
        // Through the pupil comes the street, far too close to be a picture: only its colours.
        vec3 out_ = textureLod(uWide, vec2(.5) - q * .34 + (vP.xy - cameraPosition.xy) * .012, 5.6).rgb; float hole = smoothstep(2.42, 2.28, r + .05 * cloud(vec3(atan(vP.y, vP.x) * 12., 1., 1.)));
        vec3 c = mix(vec3(.018, .007, .004) * (1. + 1.5 * cloud(vec3(atan(vP.y, vP.x) * 40., r, 3.))), out_ * 2.6 + vec3(.16, .13, .11), hole);
        float star = pow(abs(cos(atan(vP.y, vP.x) * 1.5)), 60.) * smoothstep(2.6, .2, r); c += vec3(.25, .22, .2) * star * hole * .5;
        float edge = 1. - clamp(dot(n, v), 0., 1.); c += vec3(.75, .34, .13) * (.02 + .30 * edge * edge * edge) + vec3(1., .55, .25) * smoothstep(4.2, 4.55, r) * .16;
        c += landing(reflect(-v, n) * 11., 5.) * (.03 + .5 * fifth(dot(n, v)));
        gl_FragColor = vec4(c, 1.);
      }`,
  }))
  const flat = (from: [number, number], to: [number, number], paint: ShaderMaterial, rows = 10) => { const ring = 720, at = new Float32Array((ring + 1) * (rows + 1) * 3), uv = new Float32Array((ring + 1) * (rows + 1) * 2), index: number[] = []; for (let i = 0; i <= ring; i++) for (let k = 0; k <= rows; k++) { const a = i / ring * Math.PI * 2, t = k / rows, p = i * (rows + 1) + k, fold = paint.defines?.FOLDS ? Math.max(0, Math.cos(a * 72)) ** 1.6 * Math.sin(t * Math.PI) ** 0.7 : 0, r = from[0] + (to[0] - from[0]) * t - fold * 0.35, z = from[1] + (to[1] - from[1]) * t - fold * 1.15; at.set([Math.cos(a) * r, Math.sin(a) * r, z], p * 3); uv.set([i / ring, t], p * 2); if (i < ring && k < rows) index.push(p, p + 1, p + rows + 1, p + rows + 1, p + 1, p + rows + 2) } const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(at, 3)); g.setAttribute('uv', new BufferAttribute(uv, 2)); g.setIndex(index); g.computeVertexNormals(); return new Mesh(g, paint) }
  const threads = new ShaderMaterial({
    side: DoubleSide, transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: shared, vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: /* glsl */ `${noise} varying vec2 vUv; void main() { float s = vUv.x * 216. + .6 * sin(vUv.y * 5. + floor(vUv.x * 72.)), w = fwidth(s), a = 0.; a += smoothstep(.16 + w, .06, abs(fract(s) - .5)); a += .6 * smoothstep(.12 + w, .04, abs(fract(s * 1.7 + vUv.y * .8) - .5)); gl_FragColor = vec4(vec3(.62, .44, .30) * a * a * (.06 + .34 * hash(vec3(floor(s), 1., 1.))), 1.); }`,
  })
  const folds = new ShaderMaterial({
    side: DoubleSide, defines: { FOLDS: 1 }, uniforms: shared, vertexShader: 'varying vec2 vUv; varying vec3 vN, vP; void main() { vUv = uv; vN = normal; vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: /* glsl */ `${noise} varying vec2 vUv; varying vec3 vN, vP; void main() { vec3 n = normalize(vN), v = normalize(cameraPosition - vP); if (dot(n, v) < 0.) n = -n; n = normalize(n + bumps(vP * 3.) * .2); float tip = pow(max(0., cos(vUv.x * 452.389)), 1.5); vec3 c = mix(vec3(.035, .012, .007), vec3(.34, .13, .075), tip * sin(vUv.y * 3.14159)); float l = clamp(dot(n, normalize(vec3(-vP.xy * .25, -.8))) * .6 + .4, 0., 1.); c *= .25 + 1.1 * l * l; c += vec3(.8, .4, .2) * pow(1. - clamp(dot(n, v), 0., 1.), 4.) * .10; gl_FragColor = vec4(c, 1.); }`,
  })
  const net = flat([4.5, 7.25], [6.6, 7.9], threads, 6), ring = flat([5.9, 8.4], [8.6, 7.33], folds, 18), dark = flat([4.4, 7.9], [6.6, 8.6], new ShaderMaterial({ side: DoubleSide, vertexShader: 'void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'void main() { gl_FragColor = vec4(.012, .005, .003, 1.); }' }), 2); net.renderOrder = 3
  room.add(dark, ring, lens, net)

  // ---------- a few of the beams: the light from one point fills the pupil and comes together in one point
  const beams = new Group(), rays: [number, number, string, number][] = [[-0.02, 0.268, '#ffe9c4', 0.5], [-0.66, 0.42, '#ff4a22', 0.34], [0.79, 0.47, '#fff0dd', 0.26], [-0.075, 0.045, '#ff3a26', 0.4], [0.25, 0.16, '#ff5cb0', 0.3], [-0.2, 0.19, '#34d6c0', 0.25]]
  for (const [x, y, tone, strength] of rays) {
    // Along the ray from the scene through the nodal point, on to the bowl.
    const way = new Vector3(x, -y, -1).normalize(), b = way.z * nodal, far = -b + Math.sqrt(b * b - nodal * nodal + bowl * bowl), end = new Vector3(0, 0, nodal).addScaledVector(way, far), n = 28, at: number[] = [], uv: number[] = [], index: number[] = []
    for (let k = 0; k <= n; k++) { const a = k / n * Math.PI * 2; at.push(Math.cos(a) * 2.3, Math.sin(a) * 2.3, 5.75, end.x, end.y, end.z); uv.push(k / n, 0, k / n, 1); if (k < n) index.push(k * 2, k * 2 + 1, k * 2 + 2, k * 2 + 2, k * 2 + 1, k * 2 + 3) }
    const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(at), 3)); g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2)); g.setIndex(index); g.computeVertexNormals()
    const m = new Mesh(g, new ShaderMaterial({ side: DoubleSide, transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: { uTone: { value: new Color(tone) }, uStrong: { value: strength } }, vertexShader: 'varying vec2 vUv; varying vec3 vP, vN; void main() { vUv = uv; vP = position; vN = normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'uniform vec3 uTone; uniform float uStrong; varying vec2 vUv; varying vec3 vP, vN; void main() { float f = abs(dot(normalize(vN), normalize(cameraPosition - vP))), near = smoothstep(5., 14., distance(cameraPosition, vP)); gl_FragColor = vec4(uTone * uStrong * f * f * near * mix(.06, .22, vUv.y * vUv.y), 1.); }' })); m.renderOrder = 4; beams.add(m)
  }
  room.add(beams); group.add(room)

  // ---------- what the nerve passes on
  const gaze = new Vector2(-0.03, 0.02), aim = new Vector2(-0.03, 0.02), sheet = new PlaneGeometry(2, 2)
  const sent = new Mesh(sheet, new ShaderMaterial({
    depthTest: false, depthWrite: false, uniforms: { ...shared, uGaze: { value: gaze }, uHalf: { value: new Vector2(1.1, 0.74) }, uFill: { value: 0 }, uTall: { value: 900 } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: /* glsl */ `
      ${noise} ${streetGlsl} uniform sampler2D uWide; uniform vec2 uGaze, uHalf; uniform float uFill, uTall; varying vec2 vUv;
      const float DEG = 57.29578, FINE = 30.;     // cells five times larger than the eye's own, so that they can be seen
      void main() {
        vec2 at = (vUv * 2. - 1.) * uHalf + vec2(0., .0699), off = (at - uGaze) * DEG; float e = length(off), a = atan(off.y, off.x);
        vec3 clear = texture2D(uWide, onWide(at)).rgb;
        // Rings of cells that grow with distance from where the eye looks: size = (2.5 + e) / FINE degrees.
        float row = floor(log(1. + e / 2.5) * FINE), mid = 2.5 * (exp((row + .5) / FINE) - 1.), count = max(5., floor(6.28318 * mid * FINE / (2.5 + mid))), turn = a / 6.28318 * count + .5 * mod(row, 2.), cell = floor(turn);
        float size = (2.5 + e) / FINE, there = (cell + .5 - .5 * mod(row, 2.)) / count * 6.28318; vec2 centre = uGaze + vec2(cos(there), sin(there)) * mid / DEG;
        float dots = size / DEG / uHalf.y * uTall * .5;                       // cell size in pixels
        vec3 cellC = textureLod(uWide, onWide(centre), log2(max(1., size / DEG / .7404 * 640.)) - .3).rgb; cellC = min(cellC, vec3(2.4)); cellC = mix(cellC, vec3(dot(cellC, vec3(.3, .55, .15))), .45 * smoothstep(8., 45., e));
        float d = length(vec2((turn - cell - .5) * 6.28318 * mid / count, e - mid)) / size, dot_ = smoothstep(.60, .44, d);
        vec3 raw = mix(clear, mix(cellC * .30, cellC * 1.12, dot_), smoothstep(1.8, 4.2, dots));
        vec2 hole = (off - vec2(15.5, -1.5)) / vec2(2.75, 3.75); float gone = smoothstep(1.06, .94, length(hole)); raw *= 1. - gone;
        float ring = smoothstep(.10, .0, abs(length(hole) - 1.04)) * .5; raw += vec3(1., .62, .2) * ring;
        float fill = smoothstep(0., 1., clamp(uFill * 2.2 - e / 40., 0., 1.));
        gl_FragColor = vec4(mix(raw, clear, fill), 1.);
      }`,
  })); sent.frustumCulled = false; sent.renderOrder = 20; group.add(sent)

  const state = { clock: 0, hop: 1.2, pick: 0, touched: -9, last: { x: 0, y: 0 } }, eye = new Vector3(0, 0, -2.4), tallEye = new Vector3(1.7, 0.5, -2.4), spot = new Vector3(), flat2 = (sent.material as ShaderMaterial).uniforms
  return {
    group, gaze,
    shot: size => ({ at: size.upright ? tallEye : eye, distance: 7.2, focus: 14, yaw: size.upright ? 0.2 : 0.62, pitch: size.upright ? 0.16 : 0.24, x: size.upright ? 0.5 : 0.5, y: size.upright ? 0.5 : 0.5, fov: size.upright ? 84 : 66, open: 0.004, turn: [Math.PI * 1.2, 1.1, 0.95], near: [0, 0.9] }),
    update(delta, _camera, size) {
      const s = control.set; state.clock += delta; shared.uSeconds.value = state.clock; room.visible = !s.signal; sent.visible = s.signal
      if (!s.signal) return
      const wide = size.width / size.height, half = flat2.uHalf!.value as Vector2; if (wide > 1.5) half.set(1.1106, 1.1106 / wide); else half.set(0.7404 * wide, 0.7404); flat2.uTall!.value = size.height * 1.5
      // The eye goes where the pointer goes; left alone, it hops about as eyes do.
      if (control.pointer.x !== state.last.x || control.pointer.y !== state.last.y) { state.last = { ...control.pointer }; state.touched = state.clock; aim.set(control.pointer.x * half.x, control.pointer.y * half.y + 0.0699) }
      else if (state.clock - state.touched > 4 && (state.hop -= delta) < 0) { state.hop = 0.5 + Math.random() * 1.1; state.pick = (state.pick + 1 + Math.floor(Math.random() * 3)) % sights.length; const [x, y] = sights[state.pick]!; aim.set(clamp(x, -half.x * 0.85, half.x * 0.85), y) }
      gaze.set(damp(gaze.x, aim.x, 22, delta), damp(gaze.y, aim.y, 22, delta)); flat2.uFill!.value = damp(flat2.uFill!.value as number, s.filled ? 1 : 0, s.filled ? 1.6 : 4, delta)
    },
    pins(camera: PerspectiveCamera, size) {
      if (control.set.signal) return []
      const out: { id: string; x: number; y: number }[] = [], add = (id: string, p: Vector3) => { spot.copy(p).project(camera); if (spot.z < 1 && Math.abs(spot.x) < 0.97 && Math.abs(spot.y) < 0.9) out.push({ id, x: (spot.x + 1) / 2 * size.width, y: (1 - spot.y) / 2 * size.height }) }
      add('spot', onRetina(0, 0)); add('disc', onRetina(disc.x, disc.y)); add('vessel', onRetina(0.6, -4.35)); add('lens', new Vector3(3.2, 1.5, 6.2)); return out
    },
    mood: () => ({ gain: control.set.signal ? 1.5 : 1.55, glow: control.set.signal ? 0.25 : 0.5 }),
    dispose() { room.traverse(o => { if (o instanceof Mesh) { o.geometry.dispose(); (o.material as ShaderMaterial).dispose() } }); sheet.dispose(); (sent.material as ShaderMaterial).dispose(); vessels.dispose() },
  }
}
