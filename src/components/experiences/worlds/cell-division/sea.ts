/** As many dividing cells as your body starts in a hundredth of a second, each one at its own moment. */
import * as T from 'three'
import { lens, optics } from './glass'

/** Cells replaced in a person each day (Sender & Milo 2021). Numbers stay level, so about as many divisions finish. */
export const PER_DAY = 0.33e12
export const PER_SECOND = PER_DAY / 86400
export class Sea {
  readonly mesh: T.Mesh; readonly count: number; private geometry = new T.InstancedBufferGeometry(); private look: T.ShaderMaterial
  readonly own = { uShow: { value: 0 }, uUp: { value: new T.Vector3(0, 1, 0) } }
  constructor(count: number) {
    this.count = count; const g = this.geometry, pitch = 25, ring = Math.ceil(Math.sqrt(count / Math.PI)) + 3, list: number[][] = []; let s = 91; const rand = () => (s = (s * 16807) % 2147483647) / 2147483647
    for (let i = -ring; i <= ring; i++) for (let j = -ring; j <= ring; j++) { const x = (i + (j & 1) * 0.5) * pitch + (rand() - 0.5) * 9, z = j * pitch * 0.866 + (rand() - 0.5) * 9, d = Math.hypot(x, z); if (d > 17) list.push([x, (rand() - 0.5) * 12 + 22 * Math.sin(x * 0.006 + 1) * Math.sin(z * 0.0043) * Math.min(1, d / 300), z, d]) }
    const kept = list.sort((a, b) => a[3] - b[3]).slice(0, count - 1).sort((a, b) => a[2] - b[2]), place = new Float32Array(kept.length * 4), seed = new Float32Array(kept.length * 4)
    kept.forEach((p, i) => { place.set([p[0], p[1], p[2], rand()], i * 4); seed.set([rand(), rand(), rand(), rand()], i * 4) })
    g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = kept.length; g.setAttribute('aPlace', new T.InstancedBufferAttribute(place, 4)); g.setAttribute('aSeed', new T.InstancedBufferAttribute(seed, 4))
    this.look = new T.ShaderMaterial({ glslVersion: T.GLSL3, transparent: true, depthTest: false, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.OneFactor, blendDstAlpha: T.OneMinusSrcAlphaFactor, uniforms: { ...lens, ...this.own }, vertexShader: /* glsl */`in vec4 aPlace, aSeed; uniform float uTime, uScale; out vec2 vOn; out vec4 vSeed; out float vPhase, vSmall, vFar, vDepth, vTide;
void main() { vec4 at = modelViewMatrix * vec4(aPlace.xyz, 1.); float z = -at.z, turn = aSeed.x * 6.28318, px = uScale * 11. / max(z, 1.), grow = max(1., 1.6 / px); vPhase = fract(aPlace.w + uTime * (.045 + aSeed.y * .02)); vec2 p = position.xy * vec2(20., 13.) * grow; at.xy += mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * p; vOn = position.xy * vec2(20., 13.); vSeed = aSeed; vSmall = clamp(px / 26., 0., 1.); vFar = 1. - exp(-z / 2600.); vDepth = z; vec2 w = aPlace.xz * .0021 + aPlace.zx * vec2(.0008, -.0006); vTide = .62 + .5 * smoothstep(-1.1, 1.5, sin(w.x + 1.3 * sin(w.y * 1.4 + .7)) + sin(w.y * 1.7 - w.x * .6) * .7); gl_Position = z < 6. ? vec4(2., 2., 2., 1.) : projectionMatrix * at; }`, fragmentShader: /* glsl */`${optics} uniform float uShow; in vec2 vOn; in vec4 vSeed; in float vPhase, vSmall, vFar, vDepth, vTide; out vec4 oColour;
void main() {
  float d = eye(texelFetch(uSolid, ivec2(gl_FragCoord.xy), 0).r); if (vDepth > d) discard;
  // Round, then long, then pinched, then two.
  float go = smoothstep(.42, .80, vPhase), part = 7.6 * go, lobe = mix(9.4, 7.5, go); vec2 p = vec2(abs(vOn.x), vOn.y); float one = length(p - vec2(part, 0.)) - lobe, waist = max(abs(vOn.y) - mix(9.4, .5, smoothstep(.5, .82, vPhase)), abs(vOn.x) - part), cell = min(one, waist);
  float soft = mix(2.6, .5, vSmall), inside = smoothstep(soft, -soft, cell); if (inside < .01) discard; float rim = smoothstep(-3.2, 0., cell) * inside;
  vec3 dye = mix(vec3(1., .42, .26), vec3(.95, .30, .62), vSeed.z); float line = smoothstep(.05, .30, vPhase), apart = mix(0., 6.2, smoothstep(.38, .72, vPhase)), wide = mix(4.6, 1.05, line) * mix(1., 1.9, smoothstep(.78, .95, vPhase)), high = mix(4.6, 5.2, line) * mix(1., .62, smoothstep(.62, .9, vPhase));
  float speck = .7 + .5 * noise(vec3(vOn * 1.3, vSeed.w * 50.)); vec2 q = vec2(abs(vOn.x) - apart, vOn.y) / vec2(wide, high); float dna = smoothstep(1. + soft * .25, 1. - soft * .25, length(q)) * speck;
  float poles = mix(3., 6., line) + 3. * go, u = vOn.x / poles, spindle = smoothstep(.0, .2, line) * (1. - smoothstep(.75, .9, vPhase)) * smoothstep(1., .55, abs(vOn.y) / max(.2, 4.6 * sqrt(max(0., 1. - u * u)))) * step(abs(u), 1.);
  spindle *= .6 + .6 * noise(vec3(vOn.x * .25, vOn.y * 2.6 / max(.25, sqrt(max(0., 1. - u * u))), vSeed.w * 30.));
  vec3 c = mix(vec3(.040, .075, .24), vec3(.075, .07, .27), vSeed.w) + rim * vec3(.13, .30, .47) * (.7 + .5 * vSeed.y) + spindle * vec3(.95, .52, .20) * .75; c = mix(c, dye * 1.05, dna * .92); c = mix(c, vec3(.10, .09, .26), vFar * .75);
  // Each one that has just parted flares up.
  float flare = smoothstep(.68, .73, vPhase) * smoothstep(.86, .75, vPhase); c *= mix(vec3(.60, .66, .84) * vTide, vec3(1.), vSmall); vec2 l = p - vec2(part, 0.); c += vec3(1.35, .56, .13) * flare * mix(.12 + 2. * exp(-dot(l, l) / 22.), .10, vSmall) * inside;
  float a = inside * uShow * (1. - smoothstep(3000., 4300., vDepth)) * mix(.62, .95, max(max(rim * .6, dna), spindle * .6)); oColour = vec4(c * a, a);
}` })
    this.mesh = new T.Mesh(g, this.look); this.mesh.frustumCulled = false; this.mesh.renderOrder = -1
  }
  dispose() { this.geometry.dispose(); this.look.dispose() }
}
