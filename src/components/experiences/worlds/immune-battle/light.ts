/**
 * How the pictures are lit. An electron microscope sees every fold because edges
 * give back more signal than flat places; living tissue lit from behind glows
 * red, like a hand held over a torch. The scenes borrow from both: crisp folds,
 * and a warm glow behind that everything far away sinks into.
 *
 * Lengths are micrometres everywhere except among the molecules.
 */
import { BufferAttribute, BufferGeometry, Color, FrontSide, Mesh, ShaderMaterial, Vector2, Vector3, type IUniform, type Side } from 'three'

export type Light = ReturnType<typeof createLight>
export function createLight() {
  return {
    uViewport: { value: new Vector2(1, 1) },
    uSeconds: { value: 0 },
    /** Where the glow behind the picture sits, in parts of the screen, and how wide it is. */
    uGlow: { value: new Vector3(0.6, 0.55, 0.62) },
    uNear: { value: new Color('#ff8a5c') },
    uMiddle: { value: new Color('#8e2638') },
    uFar: { value: new Color('#1a0714') },
    /** Distance at which things start to fade, and how fast they do. */
    uHaze: { value: new Vector2(60, 0.012) },
    /** Main lamp, in the space of the camera. */
    uLamp: { value: new Vector3(-0.55, 0.72, 0.5).normalize() },
    uLampColor: { value: new Color('#fff0e0') },
    uShade: { value: new Color('#54364f') },
    uRim: { value: new Color('#ff9a78') },
  }
}

export const noise = /* glsl */ `
  float hash(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
  float cloud(vec3 p) {
    vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
    return mix(mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y),
               mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
  }
  // The slope of the noise, to bend a surface without moving it.
  vec3 bumps(vec3 p) { float e = .12, c = cloud(p); return vec3(cloud(p + vec3(e, 0, 0)) - c, cloud(p + vec3(0, e, 0)) - c, cloud(p + vec3(0, 0, e)) - c) / e; }
  vec3 spin(vec4 q, vec3 v) { return v + 2. * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
`
export const shading = /* glsl */ `
  uniform vec2 uViewport, uHaze; uniform vec3 uGlow, uNear, uMiddle, uFar, uLamp, uLampColor, uShade, uRim; uniform float uSeconds;
  vec3 backdrop(vec2 at) {
    vec2 off = (at - uGlow.xy) * vec2(uViewport.x / max(uViewport.x, uViewport.y), uViewport.y / max(uViewport.x, uViewport.y));
    float d = length(off) / uGlow.z;
    float core = exp(-d * d * 5.5), wide = exp(-d * d * 1.25);
    return uFar + uMiddle * wide * .82 + uNear * core * .55;
  }
  /* n and v in the space of the camera; open is 0 in a crease and 1 on a tip; thin lets the glow through. */
  vec3 lit(vec3 colour, vec3 n, vec3 v, float open, float thin) {
    float facing = clamp(dot(n, v), 0., 1.), edge = 1. - facing;
    float lamp = clamp(dot(n, uLamp) * .62 + .38, 0., 1.); lamp *= lamp;
    float shadow = mix(.16, 1., open);
    vec3 c = colour * (uShade * (.55 + .45 * n.y) * shadow * 1.25 + uLampColor * lamp * shadow * 1.18);
    c += colour * edge * edge * (.35 + .5 * open) * .75;                       // what makes folds stand out under the electron microscope
    c += uRim * colour * pow(edge, 3.) * clamp(.35 - n.z * .2 + n.x * .45 - n.y * .25, 0., 1.) * 1.7 * open;
    c += uNear * colour * thin * pow(clamp(-dot(n, uLamp) * .5 + .5, 0., 1.), 2.) * .5;
    return c;
  }
  vec3 haze(vec3 c, float depth, vec2 pixel) {
    float seen = exp(-max(0., depth - uHaze.x) * uHaze.y);
    return mix(backdrop(pixel / uViewport), c, clamp(seen, 0., 1.));
  }
`

export function surface(light: Light, options: { vertexShader: string; fragmentShader: string; uniforms?: Record<string, IUniform>; side?: Side; transparent?: boolean; depthWrite?: boolean; defines?: Record<string, string | number> }) {
  return new ShaderMaterial({
    vertexShader: `${noise}\nuniform float uSeconds;\n${options.vertexShader}`,
    fragmentShader: `${noise}\n${shading}\n${options.fragmentShader}`,
    uniforms: { ...options.uniforms, ...light },
    side: options.side ?? FrontSide,
    transparent: options.transparent ?? false,
    depthWrite: options.depthWrite ?? true,
    ...(options.defines ? { defines: options.defines } : {}),
  })
}

/** The glow behind everything, painted first. */
export function createBackdrop(light: Light) {
  const shape = new BufferGeometry(); shape.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3))
  const paint = surface(light, {
    depthWrite: false, vertexShader: 'void main() { gl_Position = vec4(position.xy, 1., 1.); }',
    fragmentShader: /* glsl */ `void main() { vec2 at = gl_FragCoord.xy / uViewport; vec3 c = backdrop(at); c *= .86 + .28 * cloud(vec3(at * vec2(5., 4.), uSeconds * .05)); gl_FragColor = vec4(c, 1.); }`,
  })
  const mesh = new Mesh(shape, paint); mesh.frustumCulled = false; mesh.renderOrder = -10
  return { mesh, dispose() { shape.dispose(); paint.dispose() } }
}
