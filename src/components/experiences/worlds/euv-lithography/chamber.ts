/**
 * The inside of the light source as seen from the point where the drop is hit: the bowl-shaped collector mirror with its
 * rings, the hole the laser comes through, and the vessel beyond the rim. The bowl is about 20 cm away and the drop is a
 * fraction of a millimetre, so what is behind the drop depends only on the direction one looks in. The tin reflects it too.
 */
import { BufferAttribute, BufferGeometry, Mesh, ShaderMaterial, Vector3 } from 'three'
import { noise } from './noise'

export function createGlow() {
  return {
    /** Light of the fireball on the walls, its colour, and the red of the laser in the hole. */
    uFlash: { value: 0 }, uFire: { value: new Vector3(0.44, 0.3, 1) }, uRed: { value: 0.25 }, uClock: { value: 0 }, uLamps: { value: 1 },
  }
}
export type Glow = ReturnType<typeof createGlow>

export const chamber = /* glsl */ `
  uniform float uFlash, uRed, uClock, uLamps; uniform vec3 uFire;
  vec3 rainbow(float x) { return clamp(vec3(abs(fract(x) * 6. - 3.) - 1., 2. - abs(fract(x) * 6. - 2.), 2. - abs(fract(x) * 6. - 4.)), 0., 1.); }
  /* One lamp on a surface covered in fine rings gives two bright wedges, like the light on a vinyl record. */
  vec3 wedge(vec3 l, vec3 v, vec3 n, vec3 t, vec3 b, vec3 tint, float tight) {
    vec3 h = normalize(l + v); float a = dot(h, t), g = pow(clamp(1. - a * a, 0., 1.), tight), face = smoothstep(-.2, .5, dot(n, l));
    float order = (dot(l, b) + dot(v, b)) * 1.35;
    return tint * g * face * (vec3(.52) + .62 * rainbow(order + .62));
  }
  vec3 bowl(vec3 d, float c, float soft) {
    float r = .36 / (1. + .8 * c); vec3 p = d * r, v = -d, n = normalize(normalize(vec3(0., 0., 1.6) - p) + v);
    vec3 t = normalize(vec3(-p.y, p.x, 1e-5)), b = cross(n, t); float q = length(p.xy) / .302, turn = atan(p.y, p.x);
    vec3 coat = mix(vec3(.36, .27, .74), vec3(.17, .37, .76), smoothstep(.25, .8, q)); coat = mix(coat, vec3(.27, .55, .70), smoothstep(.78, 1.02, q) * .7);
    float fine = sin(q * 620.) * (1. - soft), rings = .5 + .5 * sin(q * 96.), broad = smoothstep(-.6, .6, sin(q * 23.));
    vec3 col = coat * (.075 + .075 * broad + .05 * rings);
    float tight = mix(46., 20., soft);
    col += uLamps * coat * 1.15 * wedge(normalize(vec3(.75, .62, .55)), v, n, t, b, vec3(1.05, 1., 1.1), tight) * (.6 + .4 * rings);
    col += uLamps * coat * .8 * wedge(normalize(vec3(-.86, .35, .5)), v, n, t, b, vec3(.75, .85, 1.2), tight * 1.5) * (.75 + .25 * rings);
    col += uLamps * coat * .4 * wedge(normalize(vec3(.3, -.95, .35)), v, n, t, b, vec3(.95, .7, 1.2), tight * 1.5);
    col *= 1. + .28 * fine + .1 * (rings - .5);
    float near_ = .045 / (r * r);
    col += uFire * uFlash * near_ * (.34 + .34 * rings + .36 * broad + .18 * fine) * (.45 + 1.05 * coat);
    // Twelve faint radial joints of the cooling plate behind the mirror.
    float seam = abs(fract(turn * 12. / 6.2832) - .5) * 2.; col *= 1. - .1 * (1. - soft) * smoothstep(.985, 1., seam);
    return col;
  }
  vec3 vessel(vec3 d, float c, float soft) {
    // Steel walls narrowing towards the focus, lined with fins that catch stray tin.
    float s = length(d.xy), along = c / max(s, .05), a = atan(d.y, d.x), fin = fract(along * 5.5), lip = smoothstep(.0, .1 + soft * .2, fin) * smoothstep(1., .72 - soft * .2, fin);
    float lit = .5 + .5 * sin(a * 1. + .9); vec3 steel = vec3(.105, .115, .16) * (.35 + .85 * lit) * (.35 + .8 * lip);
    float post = abs(fract(a * 9. / 6.2832) - .5) * 2.; steel *= .72 + .28 * smoothstep(.04, .1 + soft * .1, post);
    float deep = smoothstep(.1, -1., c); steel *= mix(1., .4, deep);
    steel += uFire * uFlash * (.05 + .16 * lip) * mix(1., .45, deep);
    // The way out, where the light leaves for the scanner.
    float hole = smoothstep(-.985, -.995, c); steel = mix(steel, vec3(.004, .004, .008), hole); steel += vec3(.35, .33, .5) * smoothstep(.004 + soft * .01, 0., abs(c + .984)) * .5;
    // Two round windows with the lamps that watch the drops.
    for (int i = 0; i < 2; i++) { vec3 w = normalize(i == 0 ? vec3(.93, .1, .12) : vec3(-.84, .3, .3)); float k = acos(clamp(dot(d, w), -1., 1.)); steel += uLamps * vec3(1., .93, .84) * (1.35 * smoothstep(.085 + soft * .05, .07 - soft * .05, k) + .3 * smoothstep(.13 + soft * .05, .115, k) * smoothstep(.09, .1, k)); }
    return steel;
  }
  vec3 inside(vec3 d, float soft) {
    float c = -d.z, th = acos(clamp(c, -1., 1.)), w = .004 + soft * .03;
    vec3 col = vessel(d, c, soft);
    float dish = smoothstep(1.36 + w, 1.36 - w, th); if (dish > 0.) col = mix(col, bowl(d, max(c, .12), soft), dish);
    // The machined rim, and the hole for the laser.
    float rim = smoothstep(.05 + w, .05 - w * .5, abs(th - 1.4)); vec3 metal = vec3(.30, .32, .40) * (.35 + .75 * pow(.5 + .5 * sin(atan(d.y, d.x) * 2. + .6), 3.)); metal += uFire * uFlash * .22;
    float step_ = (th - 1.35) / .1; metal *= .45 + .55 * smoothstep(.0, .06 + soft * .1, abs(step_ - .32)) * smoothstep(0., .06 + soft * .1, abs(step_ - .7)); metal += vec3(.5, .5, .66) * .7 * (smoothstep(.09 + soft * .1, 0., abs(step_ - .4)) + smoothstep(.07 + soft * .1, 0., abs(step_ - .06)));
    col = mix(col, metal, rim);
    float open = smoothstep(.235 + w, .235 - w, th); vec3 tunnel = vec3(.02, .008, .012) + vec3(1., .05, .03) * uRed * exp(-th * th * 60.) * 1.2 + vec3(.4, .03, .02) * uRed * smoothstep(.12, .24, th);
    col = mix(col, tunnel, open); col += vec3(.5, .46, .6) * smoothstep(.018 + w, 0., abs(th - .245)) * .35;
    return col;
  }
`

/** Paints the chamber behind everything. */
export function createChamber(glow: Glow) {
  const shape = new BufferGeometry(); shape.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3))
  const paint = new ShaderMaterial({
    uniforms: { ...glow, uSoft: { value: 0.3 } }, depthWrite: false, depthTest: false,
    vertexShader: /* glsl */ `varying vec3 vDir; void main() { vec4 p = projectionMatrixInverse_ * vec4(position.xy, 1., 1.); vDir = mat3(cameraWorld_) * (p.xyz / p.w); gl_Position = vec4(position.xy, 1., 1.); }`.replace('varying', 'uniform mat4 projectionMatrixInverse_, cameraWorld_; varying'),
    fragmentShader: /* glsl */ `${noise}\n${chamber}\n varying vec3 vDir; uniform float uSoft; void main() { gl_FragColor = vec4(inside(normalize(vDir), uSoft), 1.); }`,
  })
  paint.uniforms.projectionMatrixInverse_ = { value: null }; paint.uniforms.cameraWorld_ = { value: null }
  const mesh = new Mesh(shape, paint); mesh.frustumCulled = false; mesh.renderOrder = -10
  mesh.onBeforeRender = (_gl, _scene, camera) => { paint.uniforms.projectionMatrixInverse_!.value = camera.projectionMatrixInverse; paint.uniforms.cameraWorld_!.value = camera.matrixWorld; paint.uniformsNeedUpdate = true }
  return { mesh, dispose() { shape.dispose(); paint.dispose() } }
}
