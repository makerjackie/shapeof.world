/** Drawn flat over the scene, in pixels: the first picture, and the driving mirror. */
import * as T from 'three'
import { clamp, mix, smooth, SUN_KM, BODIES } from './model'
import { Globe } from './globe'
import type { Pictures } from './stage'
import { Sun } from './sun'
import type { Frame } from './road'

const light = new T.Vector3()
export class Opening {
  readonly scene = new T.Scene()
  readonly camera = new T.OrthographicCamera(-1, 1, 1, -1, -4000, 4000)
  readonly sun: Sun
  private earth = new Globe('earth', 0)
  /** Where the Earth is, in pixels from the top left. */
  readonly spot = { x: 0, y: 0, r: 0 }
  constructor(files: { disc: string; limb: string }) {
    this.sun = new Sun(files); this.scene.add(this.sun.mesh, this.earth.group); this.earth.group.renderOrder = 4
  }
  /** `gone` runs from 0, the first picture, to 1, on the road. `aim` is where the road vanishes. */
  update(frame: Frame, pictures: Pictures, gone: number, aim: { x: number; y: number }, time: number, dt: number) {
    const { width: w, height: h, tall } = frame, c = this.camera
    c.left = -w / 2; c.right = w / 2; c.top = h / 2; c.bottom = -h / 2; c.updateProjectionMatrix()
    const R = tall ? Math.max(h * .74, w * 1.55) : Math.max(h * 1.02, w * .60), x = tall ? w * .16 : w * .615 - w / 2 + R, y = tall ? h / 2 - h * .565 - R : h * .02
    const away = smooth(0, .8, gone), turn = (tall ? -108 : -33) * Math.PI / 180, breathe = Math.sin(time * .11) * .006
    const m = this.sun.mesh, u = m.material.uniforms
    m.scale.setScalar(R * Sun.HALF * (1 + away * .8)); m.position.set(x + (tall ? 0 : away * w * 1.4), y - (tall ? away * h * 1.5 : 0), -10)
    u.uTurn.value.set(Math.cos(turn + breathe), Math.sin(turn + breathe)); u.uShow.value = 1 - smooth(.55, .95, gone); u.uGain.value = .72
    this.sun.update(pictures, time, true)
    // The Earth to the same scale, resting beside the Sun only to be compared with it.
    const er = R * BODIES.earth.mean / SUN_KM, k = smooth(.05, .85, gone), small = Math.pow(clamp(1 - k), 1.7)
    const ex = tall ? w * .28 : w * .545 - w / 2, ey = tall ? h / 2 - h * .515 : h * .235
    const g = this.earth.group; g.position.set(mix(ex, aim.x, k), mix(ey, aim.y, k), 20); g.scale.setScalar(Math.max(er * small, .01)); g.visible = gone < .93
    this.earth.near = false; this.earth.update(c, pictures, light.set(tall ? -.35 : .82, tall ? -.8 : -.2, tall ? .5 : .52).normalize(), dt, 1.15)
    this.spot.x = g.position.x + w / 2; this.spot.y = h / 2 - g.position.y; this.spot.r = er
    m.visible = gone < .97
  }
  dispose() { this.sun.dispose(); this.earth.dispose() }
}

/** The driving mirror. */
export class Mirror {
  readonly mesh: T.Mesh<T.PlaneGeometry, T.ShaderMaterial>
  constructor(picture: T.Texture) {
    this.mesh = new T.Mesh(new T.PlaneGeometry(1, 1), new T.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, uniforms: { uPicture: { value: picture }, uSize: { value: new T.Vector2(1, 1) }, uShow: { value: 1 } },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: /* glsl */`uniform sampler2D uPicture; uniform vec2 uSize; uniform float uShow; varying vec2 vUv;
float box(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
void main() {
  vec2 p = (vUv - .5) * uSize; float pad = 10.; vec2 b = uSize * .5 - pad;
  // A mirror is a little wider at the top.
  vec2 q = p; q.x *= 1. + .035 * (.5 - vUv.y) * 2.;
  float d = box(q, b, b.y * .52), rim = 5.5, glass = 1. - smoothstep(-rim - .8, -rim + .8, d), whole = 1. - smoothstep(-.8, .8, d);
  vec3 seen = texture2D(uPicture, vec2(1. - vUv.x, vUv.y)).rgb * .92;
  seen += vec3(.010, .013, .018) + vec3(.05, .06, .075) * smoothstep(.55, 1., vUv.y + (vUv.x - .5) * .3) * .35;
  float top = smoothstep(-.5, .5, p.y / b.y), lip = exp(-pow((d + 2.6) / 1.3, 2.));
  vec3 frame = vec3(.014, .015, .018) + vec3(.34, .36, .40) * lip * (.25 + .75 * top);
  float drop = exp(-max(d, 0.) / 7.) * .5;
  gl_FragColor = vec4(mix(frame, seen, glass), max(whole, drop * (1. - whole)) * uShow);
  if (whole < .5) gl_FragColor.rgb *= whole;
}` }))
    this.mesh.renderOrder = 10; this.mesh.frustumCulled = false
  }
  place(x: number, y: number, w: number, h: number, show: number) { this.mesh.position.set(x, y, 100); this.mesh.scale.set(w + 20, h + 20, 1); this.mesh.material.uniforms.uSize.value.set(w + 20, h + 20); this.mesh.material.uniforms.uShow.value = show; this.mesh.visible = show > .01 }
  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose() }
}
