/**
 * Blood in the opened rooms. A living heart is always full, so the rooms are drawn filled up to the cut with a red liquid that
 * lets light through (in the walls' own shader, `skin.ts`). What moves in it is drawn here like ink in water: a cloud of soft drops
 * goes into a small picture, and the surface of the liquid shows that picture, with the lamps mirrored on top.
 */
import * as T from 'three'
import { beat } from './beat'
import { LAMP_GLSL, opened } from './lamps'
import { CUT_VERTEX, EDGE_GLSL, junctionUniforms, NOISE, type Section } from './skin'

export class Ink {
  private readonly cloud = new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, format: T.RGBAFormat, minFilter: T.LinearFilter, magFilter: T.LinearFilter, depthBuffer: false })
  private readonly scene = new T.Scene(); private readonly paint: T.ShaderMaterial; private readonly shape = new T.InstancedBufferGeometry()
  /** Place and size of each drop, and whether it carries oxygen. */
  readonly drops: T.InstancedBufferAttribute; readonly fresh: T.InstancedBufferAttribute
  readonly flow: T.InstancedBufferAttribute
  /** The surface of the liquid, on the cut. Lies in the main scene. */
  readonly surface: T.ShaderMaterial
  constructor(readonly count: number, s: Section, across: { uX: { value: T.Vector3 }; uY: { value: T.Vector3 } }) {
    const quad = new T.PlaneGeometry(2, 2); this.shape.setIndex(quad.index); this.shape.setAttribute('position', quad.attributes.position); this.shape.instanceCount = count
    this.drops = new T.InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(T.DynamicDrawUsage); this.fresh = new T.InstancedBufferAttribute(new Float32Array(count), 1); this.shape.setAttribute('aDrop', this.drops); this.shape.setAttribute('aFresh', this.fresh)
    this.flow = new T.InstancedBufferAttribute(new Float32Array(count * 3), 3).setUsage(T.DynamicDrawUsage)
    this.shape.setAttribute('aFlow', this.flow)
    // Only what lies close behind the cut counts, or the bright blood of the room behind would show through a wall.
    this.paint = new T.ShaderMaterial({ uniforms: { uCut: beat.cut, uSqueeze: beat.squeeze }, blending: T.CustomBlending, blendEquation: T.AddEquation, blendSrc: T.OneFactor, blendDst: T.OneFactor, depthTest: false, depthWrite: false, transparent: true,
      vertexShader: `attribute vec4 aDrop; attribute float aFresh; varying vec2 vAt; varying float vFresh, vNear; ${EDGE_GLSL}
attribute vec3 aFlow;
varying float vSpeed;
void main() {
  vAt = position.xy;
  vFresh = aFresh;
  vNear = exp(-max(0., edgeAt(aDrop.y) - dot(aDrop.xyz, uCut.xyz)) / 4.5);
  // Elongate a cloud in its projected direction of travel. A cell moving
  // straight towards us, or against a closed valve, remains round.
  vec2 flow = (mat3(viewMatrix) * aFlow).xy;
  float speed = length(flow);
  vec2 along = speed > .0001 ? flow / speed : vec2(1., 0.);
  vSpeed = smoothstep(.015, .46, speed);
  vec2 axis = vec2(vAt.x * (1. + .68 * vSpeed) - .28 * vSpeed, vAt.y * (1. - .38 * vSpeed));
  vec2 blob = mat2(along, vec2(-along.y, along.x)) * axis * aDrop.w;
  vec3 point = (viewMatrix * vec4(aDrop.xyz, 1.)).xyz + vec3(blob, 0.);
  gl_Position = aDrop.w < .05 ? vec4(2., 2., 2., 1.) : projectionMatrix * vec4(point, 1.);
}`,
      fragmentShader: `
varying vec2 vAt;
varying float vFresh, vNear, vSpeed;
void main() {
  float d = dot(vAt, vAt);
  if (d > 1.) discard;
  float t = (1. - d) * (1. - d) * vNear * 1.9;
  float streak = exp(-39. * vAt.y * vAt.y);
  gl_FragColor = t * vec4(1., vFresh, streak * vSpeed, vSpeed);
}` })
    const mesh = new T.Mesh(this.shape, this.paint); mesh.frustumCulled = false; this.scene.add(mesh)
    this.surface = new T.ShaderMaterial({
      // Drawn among the solid things, before the cut face clears the count of walls.
      transparent: false, blending: T.CustomBlending, blendEquation: T.AddEquation, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, depthWrite: false, side: T.DoubleSide, stencilWrite: true, stencilRef: 0, stencilFunc: T.EqualStencilFunc,
      uniforms: { ...junctionUniforms, uSqueeze: beat.squeeze, uKick: beat.kick, uCut: beat.cut, uOpen: opened, uBlood: beat.blood, uTime: beat.time, tBody: { value: s.body }, tBack: { value: s.back }, tPush: { value: s.push }, uBodyAt: { value: s.bodyAt }, uBodySize: { value: s.bodySize }, uBackAt: { value: s.backAt }, uBackSize: { value: s.backSize }, tCloud: { value: this.cloud.texture }, uScreen: { value: new T.Vector2() }, ...across },
      vertexShader: CUT_VERTEX,
      fragmentShader: `
precision highp sampler3D; uniform sampler3D tBody; uniform sampler2D tCloud; uniform vec3 uBodyAt, uBodySize, uX, uY; uniform vec2 uScreen; uniform float uBlood, uTime; varying vec3 vHere, vWas, vOut;
${EDGE_GLSL}${LAMP_GLSL}${NOISE}
void main() {
  float outer = texture(tBody, (vWas - uBodyAt) / uBodySize).r * 14.; if (outer < .9 || uBlood < .01) discard;
  vec4 t = texture2D(tCloud, gl_FragCoord.xy / uScreen);
  float fresh = clamp(t.g / max(t.r, .001), 0., 1.), much = 1. - exp(-t.r * t.r * .05);
  // A narrow highlight and the darker water beside it travel with each
  // moving drop. Density alone cannot show a current in a full chamber.
  float running = t.a / (1. + t.r);
  float wake = (t.b - .28 * t.a) / (1. + t.a);
  float glint = smoothstep(.08, .47, wake);
  // The liquid is never still: long soft waves, and small ones where it runs.
  vec3 q = vHere * .17 + vec3(0., uTime * .22, uTime * .13), w = vHere * .55 + vec3(uTime * .5, 0., -uTime * .37); float e = .6;
  vec2 big = vec2(cloud(q + uX * e) - cloud(q - uX * e), cloud(q + uY * e) - cloud(q - uY * e)), small = vec2(cloud(w + uX * e) - cloud(w - uX * e), cloud(w + uY * e) - cloud(w - uY * e));
  vec2 slope = big * .14 + small * (.05 + .1 * much + .18 * running); vec3 n = normalize(vOut + uX * slope.x + uY * slope.y), V = normalize(cameraPosition - vHere), light = daylight(vHere, n);
  vec3 ink = mix(vec3(.031, .0018, .0075), vec3(.210, .0100, .0038), fresh) * light * (.55 + .7 * cloud(vHere * .33 + uTime * .3) * cloud(vHere * .13 - uTime * .2) * 1.6);
  ink *= 1. + 1.4 * wake;
  ink += mix(vec3(.056, .008, .025), vec3(.23, .032, .026), fresh) * glint * light;
  float a = much * .55 + .15 * running, f = .021 + .979 * pow(clamp(1. - dot(n, V), 0., 1.), 5.);
  gl_FragColor = vec4((ink * a + keys(vHere, reflect(-V, n), .010) * f * .9) * uBlood * (1. - dusk(vHere, vWas)), a * uBlood);
}` })
  }
  render(gl: T.WebGLRenderer, camera: T.PerspectiveCamera, width: number, height: number) {
    const w = Math.max(2, Math.round(width)), h = Math.max(2, Math.round(height)); if (this.cloud.width !== w || this.cloud.height !== h) this.cloud.setSize(w, h)
    const before = gl.getRenderTarget(), color = gl.getClearColor(new T.Color()), alpha = gl.getClearAlpha(); gl.setClearColor(0x000000, 0); gl.setRenderTarget(this.cloud); gl.render(this.scene, camera); gl.setRenderTarget(before); gl.setClearColor(color, alpha); gl.getDrawingBufferSize(this.surface.uniforms.uScreen.value)
  }
  dispose() { this.cloud.dispose(); this.shape.dispose(); this.paint.dispose(); this.surface.dispose() }
}
